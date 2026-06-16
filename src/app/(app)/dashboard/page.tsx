import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getDashboardData } from "@/lib/stats";
import { fmtTokens, fmtUsd } from "@/lib/format";
import { KNOWN_MODELS, REQUEST_STATUS } from "@/lib/constants";
import { PageHeader, StatTile, SectionTitle } from "@/components/ui";
import { FilterBar } from "@/components/FilterBar";
import { SimulateModal } from "@/components/SimulateModal";
import {
  DailyTokenChart,
  DailyCostChart,
  BreakdownPie,
  HorizontalBar,
  InputOutputChart,
} from "@/components/Charts";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { [k: string]: string | undefined };
}) {
  const user = await requireUser();

  const [providers, agents] = await Promise.all([
    prisma.providerAccount.findMany({
      where: { userId: user.id },
      select: { id: true, accountLabel: true, mode: true },
      orderBy: { accountLabel: "asc" },
    }),
    prisma.agent.findMany({
      where: { userId: user.id },
      select: { id: true, name: true, providerAccountId: true, defaultModel: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const days = searchParams.days ? parseInt(searchParams.days, 10) : 14;
  const data = await getDashboardData(user.id, {
    days,
    providerAccountId: searchParams.provider,
    agentId: searchParams.agent,
    model: searchParams.model,
    status: searchParams.status,
  });
  const c = data.counters;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="AI usage governance & budget control across all your providers and agents."
        action={<SimulateModal providers={providers} agents={agents} models={[...KNOWN_MODELS]} />}
      />

      {/* Counters */}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Tokens today" value={fmtTokens(c.tokensToday)} sub="Allowed usage" tone="blue" icon="◆" />
        <StatTile label="Tokens this month" value={fmtTokens(c.tokensMonth)} sub="Allowed usage" tone="blue" icon="◆" />
        <StatTile label="Cost today" value={fmtUsd(c.costToday)} tone="green" icon="$" />
        <StatTile label="Cost this month" value={fmtUsd(c.costMonth)} tone="green" icon="$" />
        <StatTile label="Active providers" value={c.activeProviders} tone="blue" icon="🔌" />
        <StatTile label="Active agents" value={c.activeAgents} tone="green" icon="🤖" />
        <StatTile label="Blocked agents" value={c.blockedAgents} tone={c.blockedAgents > 0 ? "red" : "gray"} icon="⛔" />
        <StatTile label="Open alerts" value={c.alertsCount} tone={c.alertsCount > 0 ? "yellow" : "gray"} icon="🔔" />
      </div>

      {/* Filters */}
      <FilterBar
        filters={[
          {
            key: "days",
            label: "Date range",
            allLabel: "Last 14 days",
            options: [
              { value: "7", label: "Last 7 days" },
              { value: "14", label: "Last 14 days" },
              { value: "30", label: "Last 30 days" },
            ],
          },
          { key: "provider", label: "Provider", options: providers.map((p) => ({ value: p.id, label: p.accountLabel })) },
          { key: "agent", label: "Agent", options: agents.map((a) => ({ value: a.id, label: a.name })) },
          { key: "model", label: "Model", options: [...KNOWN_MODELS].map((m) => ({ value: m, label: m })) },
          { key: "status", label: "Status", options: REQUEST_STATUS.map((s) => ({ value: s.value, label: s.label })) },
        ]}
      />

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card card-pad">
          <SectionTitle title="Daily token usage" />
          <DailyTokenChart data={data.charts.dailyTokens} />
        </div>
        <div className="card card-pad">
          <SectionTitle title="Daily cost (USD)" />
          <DailyCostChart data={data.charts.dailyCost} />
        </div>
        <div className="card card-pad">
          <SectionTitle title="Input vs output tokens" />
          <InputOutputChart data={data.charts.inputOutput} />
        </div>
        <div className="card card-pad">
          <SectionTitle title="Usage by provider" />
          <BreakdownPie data={data.charts.byProvider} />
        </div>
        <div className="card card-pad">
          <SectionTitle title="Usage by model" />
          <BreakdownPie data={data.charts.byModel} />
        </div>
        <div className="card card-pad">
          <SectionTitle title="Usage by agent" />
          <HorizontalBar data={data.charts.byAgent} />
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        Showing {data.eventCount.toLocaleString()} usage events in the selected range.
      </p>
    </>
  );
}
