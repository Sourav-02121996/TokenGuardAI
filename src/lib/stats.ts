import "server-only";
import { prisma } from "./db";
import { periodRange, type Period } from "./periods";
import { startOfDay, subDays, format } from "date-fns";

// Current usage for a single limit's scope + period — used to render progress
// bars on the Usage Limits page. Mirrors the policy engine's aggregation.
export async function currentUsageForLimit(limit: {
  userId: string;
  scopeType: string;
  scopeId: string | null;
  limitType: string;
  period: string;
}): Promise<number> {
  const { start, end } = periodRange(limit.period as Period);
  const where: Record<string, unknown> = {
    userId: limit.userId,
    createdAt: { gte: start, lte: end },
    requestStatus: "ALLOWED",
  };
  switch (limit.scopeType) {
    case "PROVIDER": where.providerAccountId = limit.scopeId; break;
    case "AGENT":
    case "PROJECT": where.agentId = limit.scopeId; break;
    case "MODEL": where.model = limit.scopeId; break;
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

export type DashboardFilters = {
  days?: number; // date range in days (default 14)
  providerAccountId?: string;
  agentId?: string;
  model?: string;
  status?: string;
};

export async function getDashboardData(userId: string, filters: DashboardFilters) {
  const days = filters.days ?? 14;
  const rangeStart = startOfDay(subDays(new Date(), days - 1));

  // Base filter applied to chart/table queries.
  const baseWhere: Record<string, unknown> = {
    userId,
    createdAt: { gte: rangeStart },
  };
  if (filters.providerAccountId) baseWhere.providerAccountId = filters.providerAccountId;
  if (filters.agentId) baseWhere.agentId = filters.agentId;
  if (filters.model) baseWhere.model = filters.model;
  if (filters.status) baseWhere.requestStatus = filters.status;

  const today = periodRange("DAILY");
  const month = periodRange("MONTHLY");

  const [
    todayAgg,
    monthAgg,
    activeProviders,
    activeAgents,
    blockedAgents,
    alertsCount,
    rangeEvents,
    providers,
    agents,
  ] = await Promise.all([
    prisma.usageEvent.aggregate({
      where: { userId, requestStatus: "ALLOWED", createdAt: { gte: today.start, lte: today.end } },
      _sum: { totalTokens: true, estimatedCostUsd: true },
    }),
    prisma.usageEvent.aggregate({
      where: { userId, requestStatus: "ALLOWED", createdAt: { gte: month.start, lte: month.end } },
      _sum: { totalTokens: true, estimatedCostUsd: true },
    }),
    prisma.providerAccount.count({ where: { userId, status: "ACTIVE" } }),
    prisma.agent.count({ where: { userId, status: "ACTIVE" } }),
    prisma.agent.count({ where: { userId, status: "BLOCKED" } }),
    prisma.alert.count({ where: { userId, status: "NEW" } }),
    prisma.usageEvent.findMany({
      where: baseWhere as never,
      select: {
        createdAt: true, totalTokens: true, inputTokens: true, outputTokens: true,
        estimatedCostUsd: true, model: true, providerAccountId: true, agentId: true, requestStatus: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.providerAccount.findMany({ where: { userId }, select: { id: true, accountLabel: true } }),
    prisma.agent.findMany({ where: { userId }, select: { id: true, name: true } }),
  ]);

  const providerName = new Map(providers.map((p) => [p.id, p.accountLabel]));
  const agentName = new Map(agents.map((a) => [a.id, a.name]));

  // ---- Daily series ----
  const dayKeys: string[] = [];
  for (let i = days - 1; i >= 0; i--) dayKeys.push(format(subDays(new Date(), i), "MMM d"));
  const dailyTokens = new Map<string, number>(dayKeys.map((k) => [k, 0]));
  const dailyCost = new Map<string, number>(dayKeys.map((k) => [k, 0]));
  const dailyInput = new Map<string, number>(dayKeys.map((k) => [k, 0]));
  const dailyOutput = new Map<string, number>(dayKeys.map((k) => [k, 0]));

  const byProvider = new Map<string, number>();
  const byModel = new Map<string, number>();
  const byAgent = new Map<string, number>();

  for (const e of rangeEvents) {
    const k = format(e.createdAt, "MMM d");
    if (dailyTokens.has(k)) {
      dailyTokens.set(k, (dailyTokens.get(k) ?? 0) + e.totalTokens);
      dailyCost.set(k, (dailyCost.get(k) ?? 0) + e.estimatedCostUsd);
      dailyInput.set(k, (dailyInput.get(k) ?? 0) + e.inputTokens);
      dailyOutput.set(k, (dailyOutput.get(k) ?? 0) + e.outputTokens);
    }
    const pName = providerName.get(e.providerAccountId) ?? "Unknown";
    byProvider.set(pName, (byProvider.get(pName) ?? 0) + e.totalTokens);
    byModel.set(e.model, (byModel.get(e.model) ?? 0) + e.totalTokens);
    if (e.agentId) {
      const aName = agentName.get(e.agentId) ?? "Unknown";
      byAgent.set(aName, (byAgent.get(aName) ?? 0) + e.totalTokens);
    }
  }

  const toSortedArray = (m: Map<string, number>) =>
    [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

  return {
    counters: {
      tokensToday: todayAgg._sum.totalTokens ?? 0,
      tokensMonth: monthAgg._sum.totalTokens ?? 0,
      costToday: todayAgg._sum.estimatedCostUsd ?? 0,
      costMonth: monthAgg._sum.estimatedCostUsd ?? 0,
      activeProviders,
      activeAgents,
      blockedAgents,
      alertsCount,
    },
    charts: {
      dailyTokens: dayKeys.map((d) => ({ date: d, tokens: Math.round(dailyTokens.get(d) ?? 0) })),
      dailyCost: dayKeys.map((d) => ({ date: d, cost: Math.round((dailyCost.get(d) ?? 0) * 100) / 100 })),
      inputOutput: dayKeys.map((d) => ({ date: d, input: dailyInput.get(d) ?? 0, output: dailyOutput.get(d) ?? 0 })),
      byProvider: toSortedArray(byProvider),
      byModel: toSortedArray(byModel),
      byAgent: toSortedArray(byAgent),
    },
    eventCount: rangeEvents.length,
  };
}
