import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { currentUsageForLimit } from "@/lib/stats";
import { fmtNumber, fmtUsd } from "@/lib/format";
import { labelFor, LIMIT_SCOPES, LIMIT_TYPES, LIMIT_PERIODS, LIMIT_ACTIONS } from "@/lib/constants";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { LimitForm } from "@/components/LimitForm";
import { ConfirmForm } from "@/components/ConfirmForm";
import { deleteLimit } from "@/app/(app)/actions";

export const dynamic = "force-dynamic";

function fmtValue(type: string, v: number) {
  if (type === "COST") return fmtUsd(v);
  if (type === "REQUEST") return `${fmtNumber(v)} req`;
  return `${fmtNumber(v)} tok`;
}

export default async function LimitsPage() {
  const user = await requireUser();
  const [limits, providers, agents] = await Promise.all([
    prisma.usageLimit.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    prisma.providerAccount.findMany({ where: { userId: user.id }, select: { id: true, accountLabel: true }, orderBy: { accountLabel: "asc" } }),
    prisma.agent.findMany({ where: { userId: user.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const usage = await Promise.all(
    limits.map((l) => currentUsageForLimit({ userId: user.id, scopeType: l.scopeType, scopeId: l.scopeId, limitType: l.limitType, period: l.period })),
  );

  return (
    <>
      <PageHeader
        title="Usage Limits"
        description="Fast policy checks evaluated on every request. Set token, cost, or request-count caps at any scope."
        action={<LimitForm providers={providers} agents={agents} trigger={<button className="btn-primary">+ Create limit</button>} />}
      />

      {limits.length === 0 ? (
        <EmptyState title="No usage limits configured" hint="Create a provider, agent, model, user, or project-level limit." />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {limits.map((l, i) => {
            const used = usage[i];
            const pct = l.limitValue > 0 ? Math.min(100, (used / l.limitValue) * 100) : 0;
            const barTone = pct >= 100 ? "bg-red-500" : pct >= l.warningThreshold2 ? "bg-amber-500" : "bg-emerald-500";
            return (
              <div key={l.id} className="card card-pad">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">{l.name}</h3>
                    <p className="text-xs text-slate-400">
                      {labelFor(LIMIT_SCOPES, l.scopeType)}
                      {l.scopeLabel ? ` · ${l.scopeLabel}` : ""} · {labelFor(LIMIT_PERIODS, l.period)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {!l.enabled && <StatusBadge status="DISABLED" label="Disabled" />}
                    <StatusBadge
                      status={l.actionOnExceed === "BLOCK" || l.actionOnExceed === "PAUSE_AGENT" ? "BLOCKED" : l.actionOnExceed === "MANUAL_APPROVAL" ? "WARNING" : "NEW"}
                      label={labelFor(LIMIT_ACTIONS, l.actionOnExceed)}
                    />
                  </div>
                </div>

                <div className="mb-1 flex justify-between text-sm">
                  <span className="text-slate-500">{labelFor(LIMIT_TYPES, l.limitType)}</span>
                  <span className="font-medium text-slate-700">
                    {fmtValue(l.limitType, used)} / {fmtValue(l.limitType, l.limitValue)} ({pct.toFixed(0)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full ${barTone}`} style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1 flex gap-3 text-xs text-slate-400">
                  <span>Thresholds: {l.warningThreshold1}% · {l.warningThreshold2}% · {l.warningThreshold3}% · 100%</span>
                </div>

                <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <LimitForm
                    limit={{ ...l }}
                    providers={providers}
                    agents={agents}
                    trigger={<button className="btn-secondary px-3 py-1.5 text-xs">Edit</button>}
                  />
                  <ConfirmForm action={deleteLimit} fields={{ id: l.id }} label="Delete" className="btn-danger px-3 py-1.5 text-xs" confirm={`Delete limit "${l.name}"?`} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
