import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { SettingsForm } from "@/components/SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [full, settings, recentAudits] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { name: true, email: true } }),
    prisma.userSettings.findUnique({ where: { userId: user.id } }),
    prisma.auditLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  return (
    <>
      <PageHeader title="Settings" description="Manage your profile, preferences, and gateway enforcement policy." />

      <SettingsForm
        settings={{
          name: full?.name ?? "",
          email: full?.email ?? "",
          defaultCurrency: settings?.defaultCurrency ?? "USD",
          defaultPeriod: settings?.defaultPeriod ?? "MONTHLY",
          notifyEmail: settings?.notifyEmail ?? true,
          notifyInApp: settings?.notifyInApp ?? true,
          notifyCritical: settings?.notifyCritical ?? true,
          dataRetentionDays: settings?.dataRetentionDays ?? 365,
          failPolicy: settings?.failPolicy ?? "FAIL_CLOSED",
          gatewayStatus: settings?.gatewayStatus ?? "OPERATIONAL",
        }}
      />

      <div className="mt-6 card card-pad">
        <h2 className="mb-3 text-base font-semibold text-slate-800">Recent audit log</h2>
        <p className="mb-3 text-xs text-slate-400">
          Audit-style records are written whenever providers, agents, limits, or settings change, and when enforcement runs.
        </p>
        {recentAudits.length === 0 ? (
          <p className="text-sm text-slate-500">No audit records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="th">Time</th>
                  <th className="th">Action</th>
                  <th className="th">Entity</th>
                  <th className="th">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAudits.map((a) => (
                  <tr key={a.id}>
                    <td className="td whitespace-nowrap">{fmtDateTime(a.createdAt)}</td>
                    <td className="td font-medium">{a.action}</td>
                    <td className="td">{a.entityType}</td>
                    <td className="td max-w-[360px] truncate font-mono text-xs text-slate-500">{a.newValue ?? a.oldValue ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
