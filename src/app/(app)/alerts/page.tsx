import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { ALERT_STATUS } from "@/lib/constants";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { FilterBar } from "@/components/FilterBar";
import { ConfirmForm } from "@/components/ConfirmForm";
import { updateAlertStatus } from "@/app/(app)/actions";

export const dynamic = "force-dynamic";

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: { [k: string]: string | undefined };
}) {
  const user = await requireUser();

  const where: Record<string, unknown> = { userId: user.id };
  if (searchParams.status) where.status = searchParams.status;
  if (searchParams.severity) where.severity = searchParams.severity;

  const [alerts, providers, agents] = await Promise.all([
    prisma.alert.findMany({ where: where as never, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.providerAccount.findMany({ where: { userId: user.id }, select: { id: true, accountLabel: true } }),
    prisma.agent.findMany({ where: { userId: user.id }, select: { id: true, name: true } }),
  ]);
  const providerName = new Map(providers.map((p) => [p.id, p.accountLabel]));
  const agentName = new Map(agents.map((a) => [a.id, a.name]));

  const newCount = await prisma.alert.count({ where: { userId: user.id, status: "NEW" } });

  return (
    <>
      <PageHeader
        title="Alerts"
        description={`${newCount} open alert(s). Alerts are raised when usage crosses configured thresholds.`}
      />

      <FilterBar
        filters={[
          { key: "status", label: "Status", options: ALERT_STATUS.map((s) => ({ value: s.value, label: s.label })) },
          { key: "severity", label: "Severity", options: [
            { value: "INFO", label: "Info" },
            { value: "WARNING", label: "Warning" },
            { value: "CRITICAL", label: "Critical" },
          ] },
        ]}
      />

      {alerts.length === 0 ? (
        <EmptyState title="No alerts" hint="Alerts appear here when usage crosses a threshold. Try simulating a large request." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {alerts.map((a) => (
            <div key={a.id} className="card card-pad">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-900">{a.title}</h3>
                  <p className="text-xs text-slate-400">{fmtDateTime(a.createdAt)}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge status={a.severity} />
                  <StatusBadge status={a.status} />
                </div>
              </div>

              <p className="mb-3 text-sm text-slate-600">{a.message}</p>

              <div className="mb-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                <div>Provider: <span className="text-slate-700">{a.providerAccountId ? providerName.get(a.providerAccountId) ?? "—" : "—"}</span></div>
                <div>Agent: <span className="text-slate-700">{a.agentId ? agentName.get(a.agentId) ?? "—" : "—"}</span></div>
                <div>Threshold: <span className="text-slate-700">{a.thresholdPercent}%</span></div>
                <div>Usage: <span className="text-slate-700">{a.currentUsage.toLocaleString()} / {a.limitValue.toLocaleString()}</span></div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                {a.status === "NEW" && (
                  <ConfirmForm action={updateAlertStatus} fields={{ id: a.id, status: "ACKNOWLEDGED" }} label="Acknowledge" className="btn-secondary px-3 py-1.5 text-xs" />
                )}
                {a.status !== "RESOLVED" && (
                  <ConfirmForm action={updateAlertStatus} fields={{ id: a.id, status: "RESOLVED" }} label="Resolve" className="btn-primary px-3 py-1.5 text-xs" />
                )}
                {a.status === "RESOLVED" && (
                  <ConfirmForm action={updateAlertStatus} fields={{ id: a.id, status: "NEW" }} label="Reopen" className="btn-secondary px-3 py-1.5 text-xs" />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
