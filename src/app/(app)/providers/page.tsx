import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { maskApiKey } from "@/lib/crypto";
import { fmtUsd } from "@/lib/format";
import { labelFor, PROVIDER_TYPES, PROVIDER_MODES } from "@/lib/constants";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { ProviderForm } from "@/components/ProviderForm";
import { ConfirmForm } from "@/components/ConfirmForm";
import { deleteProvider, refreshProviderHealth } from "@/app/(app)/actions";

export const dynamic = "force-dynamic";

export default async function ProvidersPage() {
  const user = await requireUser();
  const providers = await prisma.providerAccount.findMany({
    where: { userId: user.id },
    include: { health: true, _count: { select: { agents: true, usageEvents: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      <PageHeader
        title="Provider Accounts"
        description="Connect AI providers via API keys. Keys are encrypted at rest and masked in the UI."
        action={<ProviderForm trigger={<button className="btn-primary">+ Add provider</button>} />}
      />

      {providers.length === 0 ? (
        <EmptyState title="No provider accounts yet" hint="Add OpenAI, Anthropic, Perplexity, or a custom provider to get started." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="th">Account</th>
                <th className="th">Type</th>
                <th className="th">API key</th>
                <th className="th">Mode</th>
                <th className="th">Status</th>
                <th className="th">Health</th>
                <th className="th">Monthly budget</th>
                <th className="th">Agents</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {providers.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <td className="td">
                    <div className="font-medium text-slate-900">{p.accountLabel}</div>
                    <div className="text-xs text-slate-400">{p.providerName}</div>
                  </td>
                  <td className="td">{labelFor(PROVIDER_TYPES, p.providerType)}</td>
                  <td className="td font-mono text-xs">{maskApiKey(p.apiKeyLast4)}</td>
                  <td className="td">
                    <StatusBadge status={p.mode === "CONTROL" ? "ACTIVE" : "NEW"} label={labelFor(PROVIDER_MODES, p.mode)} />
                  </td>
                  <td className="td"><StatusBadge status={p.status} /></td>
                  <td className="td"><StatusBadge status={p.health?.status ?? "OPERATIONAL"} /></td>
                  <td className="td">{fmtUsd(p.monthlyBudget)}</td>
                  <td className="td">{p._count.agents}</td>
                  <td className="td">
                    <div className="flex items-center justify-end gap-2">
                      <ConfirmForm action={refreshProviderHealth} fields={{ id: p.id }} label="↻ Health" className="btn-secondary px-3 py-1.5 text-xs" />
                      <ProviderForm
                        provider={{
                          id: p.id, providerName: p.providerName, providerType: p.providerType,
                          accountLabel: p.accountLabel, apiKeyLast4: p.apiKeyLast4, status: p.status,
                          mode: p.mode, monthlyBudget: p.monthlyBudget, notes: p.notes,
                        }}
                        trigger={<button className="btn-secondary px-3 py-1.5 text-xs">Edit</button>}
                      />
                      <ConfirmForm
                        action={deleteProvider}
                        fields={{ id: p.id }}
                        label="Delete"
                        className="btn-danger px-3 py-1.5 text-xs"
                        confirm={`Delete "${p.accountLabel}"? This removes its agents and (per durability policy) keeps usage logs only if not cascaded. Continue?`}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 text-xs text-slate-400">
        🔒 Security: API keys are encrypted with AES-256-GCM and never returned to the browser. The table shows only the last 4 characters.
      </p>
    </>
  );
}
