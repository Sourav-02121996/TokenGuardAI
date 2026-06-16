"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { encryptApiKey, lastFour } from "@/lib/crypto";
import { evaluate, recordUsageEvent } from "@/lib/policy";

export type ActionState = { ok?: boolean; error?: string; message?: string };

const REVALIDATE = ["/dashboard", "/providers", "/agents", "/usage-logs", "/limits", "/alerts", "/settings"];
function revalidateAll() {
  for (const p of REVALIDATE) revalidatePath(p);
}

// ============================ PROVIDER ACCOUNTS ============================

const providerSchema = z.object({
  providerName: z.string().min(1),
  providerType: z.enum(["OPENAI", "ANTHROPIC", "PERPLEXITY", "OTHER"]),
  accountLabel: z.string().min(1),
  apiKey: z.string().optional(),
  status: z.enum(["ACTIVE", "DISABLED", "ERROR"]),
  mode: z.enum(["MONITOR", "CONTROL"]),
  monthlyBudget: z.coerce.number().min(0).default(0),
  notes: z.string().optional(),
});

export async function saveProvider(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = formData.get("id") as string | null;
  const parsed = providerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const d = parsed.data;

  // Only set the encrypted key when a new key was actually provided.
  const keyFields =
    d.apiKey && d.apiKey.trim().length > 0
      ? { encryptedApiKey: encryptApiKey(d.apiKey.trim()), apiKeyLast4: lastFour(d.apiKey) }
      : {};

  if (id) {
    const before = await prisma.providerAccount.findFirst({ where: { id, userId: user.id } });
    if (!before) return { error: "Provider not found" };
    const updated = await prisma.providerAccount.update({
      where: { id },
      data: {
        providerName: d.providerName,
        providerType: d.providerType,
        accountLabel: d.accountLabel,
        status: d.status,
        mode: d.mode,
        monthlyBudget: d.monthlyBudget,
        notes: d.notes ?? null,
        ...keyFields,
      },
    });
    await audit({
      userId: user.id, action: "UPDATE", entityType: "PROVIDER", entityId: id,
      oldValue: { status: before.status, mode: before.mode, monthlyBudget: before.monthlyBudget },
      newValue: { status: updated.status, mode: updated.mode, monthlyBudget: updated.monthlyBudget },
    });
  } else {
    const created = await prisma.providerAccount.create({
      data: {
        userId: user.id,
        providerName: d.providerName,
        providerType: d.providerType,
        accountLabel: d.accountLabel,
        status: d.status,
        mode: d.mode,
        monthlyBudget: d.monthlyBudget,
        notes: d.notes ?? null,
        ...keyFields,
        health: { create: { status: "OPERATIONAL", message: "Newly added" } },
      },
    });
    await audit({ userId: user.id, action: "CREATE", entityType: "PROVIDER", entityId: created.id, newValue: { label: created.accountLabel } });
  }
  revalidateAll();
  return { ok: true, message: "Provider account saved." };
}

export async function deleteProvider(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = formData.get("id") as string;
  const provider = await prisma.providerAccount.findFirst({ where: { id, userId: user.id } });
  if (!provider) return;
  await prisma.providerAccount.delete({ where: { id } });
  await audit({ userId: user.id, action: "DELETE", entityType: "PROVIDER", entityId: id, oldValue: { label: provider.accountLabel } });
  revalidateAll();
}

// Simulate a provider health refresh (availability requirement).
export async function refreshProviderHealth(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = formData.get("id") as string;
  const provider = await prisma.providerAccount.findFirst({ where: { id, userId: user.id } });
  if (!provider) return;
  const roll = Math.random();
  const status = roll < 0.8 ? "OPERATIONAL" : roll < 0.95 ? "DEGRADED" : "DOWN";
  const message =
    status === "OPERATIONAL" ? "All systems normal" : status === "DEGRADED" ? "Elevated latency" : "Provider unreachable";
  await prisma.providerHealth.upsert({
    where: { providerAccountId: id },
    create: { providerAccountId: id, status, message },
    update: { status, message, lastCheckedAt: new Date() },
  });
  revalidatePath("/providers");
  revalidatePath("/dashboard");
}

// ============================ AGENTS ============================

const agentSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["CLAUDE_CODE", "CODEX", "CHATGPT_API", "PERPLEXITY_AGENT", "CURSOR_AGENT", "CUSTOM"]),
  providerAccountId: z.string().min(1),
  defaultModel: z.string().min(1),
  status: z.enum(["ACTIVE", "PAUSED", "BLOCKED"]),
  description: z.string().optional(),
  dailyTokenLimit: z.coerce.number().int().min(0).default(0),
  monthlyTokenLimit: z.coerce.number().int().min(0).default(0),
  dailyCostLimit: z.coerce.number().min(0).default(0),
  monthlyCostLimit: z.coerce.number().min(0).default(0),
});

export async function saveAgent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = formData.get("id") as string | null;
  const parsed = agentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const d = parsed.data;

  // Ownership check on the provider.
  const provider = await prisma.providerAccount.findFirst({ where: { id: d.providerAccountId, userId: user.id } });
  if (!provider) return { error: "Linked provider not found." };

  if (id) {
    const before = await prisma.agent.findFirst({ where: { id, userId: user.id } });
    if (!before) return { error: "Agent not found" };
    await prisma.agent.update({ where: { id }, data: d });
    await audit({ userId: user.id, action: "UPDATE", entityType: "AGENT", entityId: id, oldValue: { status: before.status }, newValue: { status: d.status } });
  } else {
    const created = await prisma.agent.create({ data: { ...d, userId: user.id } });
    await audit({ userId: user.id, action: "CREATE", entityType: "AGENT", entityId: created.id, newValue: { name: created.name } });
  }
  revalidateAll();
  return { ok: true, message: "Agent saved." };
}

export async function deleteAgent(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = formData.get("id") as string;
  const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
  if (!agent) return;
  await prisma.agent.delete({ where: { id } });
  await audit({ userId: user.id, action: "DELETE", entityType: "AGENT", entityId: id, oldValue: { name: agent.name } });
  revalidateAll();
}

// Unblock / reactivate an agent that was paused or blocked by enforcement.
export async function setAgentStatus(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = formData.get("id") as string;
  const status = formData.get("status") as string;
  const agent = await prisma.agent.findFirst({ where: { id, userId: user.id } });
  if (!agent || !["ACTIVE", "PAUSED", "BLOCKED"].includes(status)) return;
  await prisma.agent.update({ where: { id }, data: { status } });
  await audit({ userId: user.id, action: "UPDATE", entityType: "AGENT", entityId: id, oldValue: { status: agent.status }, newValue: { status } });
  revalidateAll();
}

// ============================ USAGE LIMITS ============================

const limitSchema = z.object({
  name: z.string().min(1),
  scopeType: z.enum(["PROVIDER", "AGENT", "MODEL", "USER", "PROJECT"]),
  scopeId: z.string().optional(),
  scopeLabel: z.string().optional(),
  limitType: z.enum(["TOKEN", "COST", "REQUEST"]),
  limitValue: z.coerce.number().min(0),
  period: z.enum(["DAILY", "WEEKLY", "MONTHLY"]),
  actionOnExceed: z.enum(["WARN", "PAUSE_AGENT", "BLOCK", "MANUAL_APPROVAL"]),
  warningThreshold1: z.coerce.number().int().min(0).max(100).default(50),
  warningThreshold2: z.coerce.number().int().min(0).max(100).default(80),
  warningThreshold3: z.coerce.number().int().min(0).max(100).default(90),
  enabled: z.coerce.boolean().default(true),
});

export async function saveLimit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const id = formData.get("id") as string | null;
  const raw = Object.fromEntries(formData);
  // checkbox → boolean
  (raw as Record<string, unknown>).enabled = formData.get("enabled") === "on" || formData.get("enabled") === "true";
  const parsed = limitSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const d = parsed.data;
  const scopeId = d.scopeType === "USER" ? null : d.scopeId || null;

  if (id) {
    const before = await prisma.usageLimit.findFirst({ where: { id, userId: user.id } });
    if (!before) return { error: "Limit not found" };
    await prisma.usageLimit.update({ where: { id }, data: { ...d, scopeId } });
    await audit({
      userId: user.id, action: "UPDATE", entityType: "LIMIT", entityId: id,
      oldValue: { limitValue: before.limitValue, action: before.actionOnExceed, enabled: before.enabled },
      newValue: { limitValue: d.limitValue, action: d.actionOnExceed, enabled: d.enabled },
    });
  } else {
    const created = await prisma.usageLimit.create({ data: { ...d, scopeId, userId: user.id } });
    await audit({ userId: user.id, action: "CREATE", entityType: "LIMIT", entityId: created.id, newValue: { name: created.name, limitValue: created.limitValue } });
  }
  revalidateAll();
  return { ok: true, message: "Usage limit saved." };
}

export async function deleteLimit(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = formData.get("id") as string;
  const limit = await prisma.usageLimit.findFirst({ where: { id, userId: user.id } });
  if (!limit) return;
  await prisma.usageLimit.delete({ where: { id } });
  await audit({ userId: user.id, action: "DELETE", entityType: "LIMIT", entityId: id, oldValue: { name: limit.name } });
  revalidateAll();
}

// ============================ ALERTS ============================

export async function updateAlertStatus(formData: FormData): Promise<void> {
  const user = await requireUser();
  const id = formData.get("id") as string;
  const status = formData.get("status") as string;
  if (!["NEW", "ACKNOWLEDGED", "RESOLVED"].includes(status)) return;
  const alert = await prisma.alert.findFirst({ where: { id, userId: user.id } });
  if (!alert) return;
  await prisma.alert.update({ where: { id }, data: { status } });
  revalidatePath("/alerts");
  revalidatePath("/dashboard");
}

// ============================ SETTINGS ============================

const settingsSchema = z.object({
  name: z.string().min(1),
  defaultCurrency: z.string().min(1),
  defaultPeriod: z.enum(["DAILY", "WEEKLY", "MONTHLY"]),
  notifyEmail: z.coerce.boolean().default(false),
  notifyInApp: z.coerce.boolean().default(false),
  notifyCritical: z.coerce.boolean().default(false),
  dataRetentionDays: z.coerce.number().int().min(1).default(365),
  failPolicy: z.enum(["FAIL_OPEN", "FAIL_CLOSED"]),
  gatewayStatus: z.enum(["OPERATIONAL", "DEGRADED", "DOWN"]),
});

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const raw: Record<string, unknown> = Object.fromEntries(formData);
  raw.notifyEmail = formData.get("notifyEmail") === "on";
  raw.notifyInApp = formData.get("notifyInApp") === "on";
  raw.notifyCritical = formData.get("notifyCritical") === "on";
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const d = parsed.data;

  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { name: d.name } }),
    prisma.userSettings.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        defaultCurrency: d.defaultCurrency,
        defaultPeriod: d.defaultPeriod,
        notifyEmail: d.notifyEmail,
        notifyInApp: d.notifyInApp,
        notifyCritical: d.notifyCritical,
        dataRetentionDays: d.dataRetentionDays,
        failPolicy: d.failPolicy,
        gatewayStatus: d.gatewayStatus,
      },
      update: {
        defaultCurrency: d.defaultCurrency,
        defaultPeriod: d.defaultPeriod,
        notifyEmail: d.notifyEmail,
        notifyInApp: d.notifyInApp,
        notifyCritical: d.notifyCritical,
        dataRetentionDays: d.dataRetentionDays,
        failPolicy: d.failPolicy,
        gatewayStatus: d.gatewayStatus,
      },
    }),
  ]);
  await audit({ userId: user.id, action: "UPDATE", entityType: "SETTINGS", entityId: user.id, newValue: { failPolicy: d.failPolicy, gatewayStatus: d.gatewayStatus } });
  revalidateAll();
  return { ok: true, message: "Settings saved." };
}

// ============================ SIMULATE AI REQUEST ============================

const simulateSchema = z.object({
  providerAccountId: z.string().min(1),
  agentId: z.string().optional(),
  model: z.string().min(1),
  inputTokens: z.coerce.number().int().min(0),
  outputTokens: z.coerce.number().int().min(0),
  cachedTokens: z.coerce.number().int().min(0).default(0),
  reasoningTokens: z.coerce.number().int().min(0).default(0),
  latencyMs: z.coerce.number().int().min(0).default(0),
  estimatedCostUsd: z.coerce.number().min(0).optional(),
});

export type SimulateResult = ActionState & {
  decision?: {
    status: string;
    blockReason: string | null;
    totalTokens: number;
    estimatedCostUsd: number;
    policyCheckMs: number;
    alertsCreated: number;
    checks: {
      limitName: string;
      scopeType: string;
      period: string;
      limitType: string;
      projectedUsage: number;
      limitValue: number;
      percent: number;
      outcome: string;
      action: string;
    }[];
  };
};

export async function simulateRequest(_prev: SimulateResult, formData: FormData): Promise<SimulateResult> {
  const user = await requireUser();
  const parsed = simulateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const d = parsed.data;

  // Ownership checks.
  const provider = await prisma.providerAccount.findFirst({ where: { id: d.providerAccountId, userId: user.id } });
  if (!provider) return { error: "Provider not found." };
  if (d.agentId) {
    const agent = await prisma.agent.findFirst({ where: { id: d.agentId, userId: user.id } });
    if (!agent) return { error: "Agent not found." };
  }

  const req = {
    userId: user.id,
    providerAccountId: d.providerAccountId,
    agentId: d.agentId || null,
    model: d.model,
    inputTokens: d.inputTokens,
    outputTokens: d.outputTokens,
    cachedTokens: d.cachedTokens,
    reasoningTokens: d.reasoningTokens,
    latencyMs: d.latencyMs,
    estimatedCostUsd: d.estimatedCostUsd ?? null,
  };

  const decision = await evaluate(req);
  await recordUsageEvent(req, decision);

  revalidateAll();

  return {
    ok: true,
    message:
      decision.status === "ALLOWED"
        ? "Request allowed."
        : decision.status === "BLOCKED"
          ? `Request blocked: ${decision.blockReason}`
          : `Request failed: ${decision.blockReason}`,
    decision: {
      status: decision.status,
      blockReason: decision.blockReason,
      totalTokens: decision.totalTokens,
      estimatedCostUsd: decision.estimatedCostUsd,
      policyCheckMs: decision.policyCheckMs,
      alertsCreated: decision.alerts.length,
      checks: decision.checks.map((c) => ({
        limitName: c.limitName,
        scopeType: c.scopeType,
        period: c.period,
        limitType: c.limitType,
        projectedUsage: c.projectedUsage,
        limitValue: c.limitValue,
        percent: c.percent,
        outcome: c.outcome,
        action: c.action,
      })),
    },
  };
}
