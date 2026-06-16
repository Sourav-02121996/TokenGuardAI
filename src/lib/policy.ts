import "server-only";
import { prisma } from "./db";
import { periodRange, type Period } from "./periods";
import { estimateCost } from "./pricing";

/**
 * Policy enforcement engine — the heart of TokenGuard's Control Mode.
 *
 * Given a proposed AI request, it:
 *   1. Reads provider + gateway health (availability).
 *   2. Aggregates current usage for every matching limit scope/period.
 *   3. Compares projected usage against configured limits (fast policy check).
 *   4. Decides ALLOWED / BLOCKED / FAILED and which alerts to raise.
 *
 * It is intentionally pure-ish: `evaluate()` computes a decision and the list
 * of alerts to create, then `recordUsageEvent()` persists everything in one
 * transaction (append-only usage event + alerts + agent status updates + audit).
 */

export type ProposedRequest = {
  userId: string;
  providerAccountId: string;
  agentId?: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  latencyMs?: number;
  estimatedCostUsd?: number | null;
};

export type PolicyDecision = {
  status: "ALLOWED" | "BLOCKED" | "FAILED";
  blockReason: string | null;
  totalTokens: number;
  estimatedCostUsd: number;
  policyCheckMs: number;
  // Limits that tripped a hard action.
  enforcedLimitId: string | null;
  pauseAgent: boolean;
  blockAgent: boolean;
  // Alerts to create (threshold crossings or hard limit hits).
  alerts: PlannedAlert[];
  // Human-readable trace of each limit checked.
  checks: PolicyCheckTrace[];
};

export type PlannedAlert = {
  usageLimitId: string;
  providerAccountId: string | null;
  agentId: string | null;
  title: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  thresholdPercent: number;
  currentUsage: number;
  limitValue: number;
};

export type PolicyCheckTrace = {
  limitId: string;
  limitName: string;
  scopeType: string;
  period: Period;
  limitType: string;
  priorUsage: number;
  projectedUsage: number;
  limitValue: number;
  percent: number;
  action: string;
  outcome: "OK" | "WARN" | "EXCEEDED";
};

type LimitRow = {
  id: string;
  scopeType: string;
  scopeId: string | null;
  name: string;
  limitType: string;
  limitValue: number;
  period: string;
  actionOnExceed: string;
  warningThreshold1: number;
  warningThreshold2: number;
  warningThreshold3: number;
  enabled: boolean;
};

// Does this request fall within the limit's scope?
function limitApplies(limit: LimitRow, req: ProposedRequest): boolean {
  switch (limit.scopeType) {
    case "USER":
      return true;
    case "PROVIDER":
      return limit.scopeId === req.providerAccountId;
    case "AGENT":
      return !!req.agentId && limit.scopeId === req.agentId;
    case "MODEL":
      return limit.scopeId === req.model;
    case "PROJECT":
      // Project scope is matched by agent in this MVP (agents == projects).
      return !!req.agentId && limit.scopeId === req.agentId;
    default:
      return false;
  }
}

// How much does this request contribute toward a given limit type?
function requestContribution(limit: LimitRow, totalTokens: number, cost: number): number {
  switch (limit.limitType) {
    case "TOKEN":
      return totalTokens;
    case "COST":
      return cost;
    case "REQUEST":
      return 1;
    default:
      return 0;
  }
}

// Aggregate prior usage for a limit's scope + period (the "fast policy check").
async function priorUsageForLimit(limit: LimitRow, req: ProposedRequest): Promise<number> {
  const { start, end } = periodRange(limit.period as Period);

  const where: Record<string, unknown> = {
    userId: req.userId,
    createdAt: { gte: start, lte: end },
    requestStatus: "ALLOWED", // only successful, allowed usage counts toward limits
  };

  switch (limit.scopeType) {
    case "PROVIDER":
      where.providerAccountId = limit.scopeId;
      break;
    case "AGENT":
    case "PROJECT":
      where.agentId = limit.scopeId;
      break;
    case "MODEL":
      where.model = limit.scopeId;
      break;
    case "USER":
      break;
  }

  if (limit.limitType === "REQUEST") {
    return prisma.usageEvent.count({ where: where as never });
  }

  const agg = await prisma.usageEvent.aggregate({
    where: where as never,
    _sum: { totalTokens: true, estimatedCostUsd: true },
  });
  return (limit.limitType === "TOKEN" ? agg._sum.totalTokens : agg._sum.estimatedCostUsd) ?? 0;
}

const SEVERITY_RANK = { INFO: 0, WARNING: 1, CRITICAL: 2 } as const;

export async function evaluate(req: ProposedRequest): Promise<PolicyDecision> {
  const t0 = Date.now();

  const totalTokens =
    req.inputTokens + req.outputTokens + (req.reasoningTokens ?? 0);
  const cost =
    req.estimatedCostUsd != null && req.estimatedCostUsd > 0
      ? req.estimatedCostUsd
      : estimateCost({
          model: req.model,
          inputTokens: req.inputTokens,
          outputTokens: req.outputTokens,
          cachedTokens: req.cachedTokens,
        });

  // ---- Availability checks (provider + gateway) ----
  const [provider, settings] = await Promise.all([
    prisma.providerAccount.findFirst({
      where: { id: req.providerAccountId, userId: req.userId },
      include: { health: true },
    }),
    prisma.userSettings.findUnique({ where: { userId: req.userId } }),
  ]);

  const failOpen = settings?.failPolicy === "FAIL_OPEN";
  const gatewayStatus = settings?.gatewayStatus ?? "OPERATIONAL";

  const base = {
    totalTokens,
    estimatedCostUsd: cost,
    enforcedLimitId: null,
    pauseAgent: false,
    blockAgent: false,
    alerts: [] as PlannedAlert[],
    checks: [] as PolicyCheckTrace[],
  };

  if (!provider) {
    return { ...base, status: "FAILED", blockReason: "Provider account not found", policyCheckMs: Date.now() - t0 };
  }
  if (provider.status === "DISABLED") {
    return { ...base, status: "FAILED", blockReason: "Provider account is disabled", policyCheckMs: Date.now() - t0 };
  }
  if (provider.status === "ERROR" || provider.health?.status === "DOWN") {
    return { ...base, status: "FAILED", blockReason: "Provider is down / unhealthy", policyCheckMs: Date.now() - t0 };
  }
  // Gateway outage → fail-open vs fail-closed.
  if (gatewayStatus === "DOWN") {
    if (failOpen) {
      return {
        ...base,
        status: "ALLOWED",
        blockReason: null,
        policyCheckMs: Date.now() - t0,
      };
    }
    return {
      ...base,
      status: "BLOCKED",
      blockReason: "Gateway unavailable (fail-closed policy)",
      policyCheckMs: Date.now() - t0,
    };
  }

  // ---- Limit evaluation ----
  const limits = (await prisma.usageLimit.findMany({
    where: { userId: req.userId, enabled: true },
  })) as LimitRow[];

  const applicable = limits.filter((l) => limitApplies(l, req));

  let status: "ALLOWED" | "BLOCKED" | "FAILED" = "ALLOWED";
  let blockReason: string | null = null;
  let enforcedLimitId: string | null = null;
  let pauseAgent = false;
  let blockAgent = false;
  const alerts: PlannedAlert[] = [];
  const checks: PolicyCheckTrace[] = [];

  // Provider is in Monitor Mode → never enforce, only record + alert.
  const enforce = provider.mode === "CONTROL";

  for (const limit of applicable) {
    const prior = await priorUsageForLimit(limit, req);
    const contribution = requestContribution(limit, totalTokens, cost);
    const projected = prior + contribution;
    const percent = limit.limitValue > 0 ? (projected / limit.limitValue) * 100 : 0;

    let outcome: "OK" | "WARN" | "EXCEEDED" = "OK";

    // Threshold alerts (50 / 80 / 90 / 100).
    const thresholds = [
      { pct: limit.warningThreshold1, sev: "INFO" as const },
      { pct: limit.warningThreshold2, sev: "WARNING" as const },
      { pct: limit.warningThreshold3, sev: "WARNING" as const },
      { pct: 100, sev: "CRITICAL" as const },
    ];
    // Pick the highest crossed threshold for a single, meaningful alert.
    const priorPercent = limit.limitValue > 0 ? (prior / limit.limitValue) * 100 : 0;
    let crossed: { pct: number; sev: "INFO" | "WARNING" | "CRITICAL" } | null = null;
    for (const t of thresholds) {
      if (projected >= t.pct && priorPercent < t.pct) crossed = t; // newly crossed this request
    }

    if (crossed) {
      outcome = crossed.pct >= 100 ? "EXCEEDED" : "WARN";
      alerts.push({
        usageLimitId: limit.id,
        providerAccountId: req.providerAccountId,
        agentId: req.agentId ?? null,
        title: `${limit.name}: ${crossed.pct}% threshold reached`,
        message: `Scope ${limit.scopeType} / ${limit.limitType} ${limit.period} usage reached ${percent.toFixed(0)}% of limit (${projected.toLocaleString()} of ${limit.limitValue.toLocaleString()}).`,
        severity: crossed.sev,
        thresholdPercent: crossed.pct,
        currentUsage: projected,
        limitValue: limit.limitValue,
      });
    } else if (percent >= 100) {
      outcome = "EXCEEDED";
    } else if (percent >= limit.warningThreshold1) {
      outcome = "WARN";
    }

    // Hard enforcement when projected usage exceeds the limit.
    if (projected > limit.limitValue && limit.limitValue > 0) {
      outcome = "EXCEEDED";
      if (enforce) {
        switch (limit.actionOnExceed) {
          case "BLOCK":
            status = "BLOCKED";
            blockReason = `Limit "${limit.name}" exceeded (${limit.limitType} ${limit.period})`;
            enforcedLimitId = limit.id;
            if (limit.scopeType === "AGENT" || limit.scopeType === "PROJECT") blockAgent = true;
            break;
          case "PAUSE_AGENT":
            status = "BLOCKED";
            blockReason = `Agent paused: limit "${limit.name}" exceeded`;
            enforcedLimitId = limit.id;
            pauseAgent = true;
            break;
          case "MANUAL_APPROVAL":
            status = "BLOCKED";
            blockReason = `Manual approval required: limit "${limit.name}" exceeded`;
            enforcedLimitId = limit.id;
            break;
          case "WARN":
          default:
            // warn-only: alert already queued, request still allowed
            break;
        }
      }
    }

    checks.push({
      limitId: limit.id,
      limitName: limit.name,
      scopeType: limit.scopeType,
      period: limit.period as Period,
      limitType: limit.limitType,
      priorUsage: prior,
      projectedUsage: projected,
      limitValue: limit.limitValue,
      percent: Math.round(percent * 10) / 10,
      action: limit.actionOnExceed,
      outcome,
    });
  }

  // Sort alerts so the most severe is most prominent.
  alerts.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);

  return {
    status,
    blockReason,
    totalTokens,
    estimatedCostUsd: cost,
    policyCheckMs: Date.now() - t0,
    enforcedLimitId,
    pauseAgent,
    blockAgent,
    alerts,
    checks,
  };
}

/**
 * Persist a simulated (or real) request: append-only usage event + any alerts
 * + agent status changes + audit log, atomically.
 */
export async function recordUsageEvent(req: ProposedRequest, decision: PolicyDecision) {
  return prisma.$transaction(async (tx) => {
    const event = await tx.usageEvent.create({
      data: {
        userId: req.userId,
        providerAccountId: req.providerAccountId,
        agentId: req.agentId ?? null,
        model: req.model,
        inputTokens: req.inputTokens,
        outputTokens: req.outputTokens,
        cachedTokens: req.cachedTokens ?? 0,
        reasoningTokens: req.reasoningTokens ?? 0,
        totalTokens: decision.totalTokens,
        estimatedCostUsd: decision.estimatedCostUsd,
        latencyMs: req.latencyMs ?? 0,
        policyCheckMs: decision.policyCheckMs,
        requestStatus: decision.status,
        blockReason: decision.blockReason,
      },
    });

    for (const a of decision.alerts) {
      await tx.alert.create({
        data: {
          userId: req.userId,
          providerAccountId: a.providerAccountId,
          agentId: a.agentId,
          usageLimitId: a.usageLimitId,
          title: a.title,
          message: a.message,
          severity: a.severity,
          thresholdPercent: a.thresholdPercent,
          currentUsage: a.currentUsage,
          limitValue: a.limitValue,
        },
      });
    }

    // Update agent status on enforcement.
    if (req.agentId && (decision.blockAgent || decision.pauseAgent)) {
      const newStatus = decision.blockAgent ? "BLOCKED" : "PAUSED";
      await tx.agent.updateMany({
        where: { id: req.agentId, userId: req.userId },
        data: { status: newStatus },
      });
      await tx.auditLog.create({
        data: {
          userId: req.userId,
          action: "ENFORCE",
          entityType: "AGENT",
          entityId: req.agentId,
          newValue: JSON.stringify({ status: newStatus, reason: decision.blockReason }),
        },
      });
    }

    return event;
  });
}
