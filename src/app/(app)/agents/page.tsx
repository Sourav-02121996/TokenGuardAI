import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtTokens, fmtUsd } from "@/lib/format";
import { labelFor, AGENT_TYPES } from "@/lib/constants";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { AgentForm } from "@/components/AgentForm";
import { ConfirmForm } from "@/components/ConfirmForm";
import { deleteAgent, setAgentStatus } from "@/app/(app)/actions";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const user = await requireUser();
  const [agents, providers] = await Promise.all([
    prisma.agent.findMany({
      where: { userId: user.id },
      include: { providerAccount: { select: { accountLabel: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.providerAccount.findMany({
      where: { userId: user.id },
      select: { id: true, accountLabel: true },
      orderBy: { accountLabel: "asc" },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Agents"
        description="Coding agents and AI clients connected to your provider accounts."
        action={
          providers.length > 0 ? (
            <AgentForm providers={providers} trigger={<button className="btn-primary">+ Create agent</button>} />
          ) : undefined
        }
      />

      {providers.length === 0 ? (
        <EmptyState title="Add a provider account first" hint="Agents must be linked to a provider account." />
      ) : agents.length === 0 ? (
        <EmptyState title="No agents yet" hint="Create your first agent (Claude Code, Codex, ChatGPT API, …)." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((a) => (
            <div key={a.id} className="card card-pad flex flex-col">
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-slate-900">{a.name}</h3>
                  <p className="text-xs text-slate-400">{labelFor(AGENT_TYPES, a.type)}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>

              <dl className="mb-3 space-y-1 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Provider</dt><dd className="font-medium text-slate-700">{a.providerAccount.accountLabel}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Default model</dt><dd className="font-mono text-xs text-slate-700">{a.defaultModel}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Daily tokens</dt><dd className="text-slate-700">{a.dailyTokenLimit ? fmtTokens(a.dailyTokenLimit) : "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Monthly tokens</dt><dd className="text-slate-700">{a.monthlyTokenLimit ? fmtTokens(a.monthlyTokenLimit) : "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Daily cost</dt><dd className="text-slate-700">{a.dailyCostLimit ? fmtUsd(a.dailyCostLimit) : "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Monthly cost</dt><dd className="text-slate-700">{a.monthlyCostLimit ? fmtUsd(a.monthlyCostLimit) : "—"}</dd></div>
              </dl>

              {a.description && <p className="mb-3 text-xs text-slate-500">{a.description}</p>}

              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                {a.status !== "ACTIVE" && (
                  <ConfirmForm action={setAgentStatus} fields={{ id: a.id, status: "ACTIVE" }} label="Reactivate" className="btn-secondary px-3 py-1.5 text-xs" />
                )}
                {a.status === "ACTIVE" && (
                  <ConfirmForm action={setAgentStatus} fields={{ id: a.id, status: "PAUSED" }} label="Pause" className="btn-secondary px-3 py-1.5 text-xs" />
                )}
                <AgentForm agent={{ ...a, description: a.description }} providers={providers} trigger={<button className="btn-secondary px-3 py-1.5 text-xs">Edit</button>} />
                <ConfirmForm action={deleteAgent} fields={{ id: a.id }} label="Delete" className="btn-danger px-3 py-1.5 text-xs" confirm={`Delete agent "${a.name}"?`} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
