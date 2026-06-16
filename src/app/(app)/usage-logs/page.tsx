import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtNumber, fmtUsd, fmtDateTime } from "@/lib/format";
import { KNOWN_MODELS, REQUEST_STATUS } from "@/lib/constants";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import { FilterBar } from "@/components/FilterBar";
import { SimulateModal } from "@/components/SimulateModal";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function UsageLogsPage({
  searchParams,
}: {
  searchParams: { [k: string]: string | undefined };
}) {
  const user = await requireUser();

  const [providers, agents] = await Promise.all([
    prisma.providerAccount.findMany({ where: { userId: user.id }, select: { id: true, accountLabel: true, mode: true }, orderBy: { accountLabel: "asc" } }),
    prisma.agent.findMany({ where: { userId: user.id }, select: { id: true, name: true, providerAccountId: true, defaultModel: true }, orderBy: { name: "asc" } }),
  ]);
  const providerName = new Map(providers.map((p) => [p.id, p.accountLabel]));
  const agentName = new Map(agents.map((a) => [a.id, a.name]));

  const page = Math.max(1, parseInt(searchParams.page ?? "1", 10) || 1);
  const search = searchParams.q?.trim();

  const where: Record<string, unknown> = { userId: user.id };
  if (searchParams.provider) where.providerAccountId = searchParams.provider;
  if (searchParams.agent) where.agentId = searchParams.agent;
  if (searchParams.model) where.model = searchParams.model;
  if (searchParams.status) where.requestStatus = searchParams.status;
  if (search) {
    where.OR = [
      { model: { contains: search } },
      { blockReason: { contains: search } },
    ];
  }

  const [total, events] = await Promise.all([
    prisma.usageEvent.count({ where: where as never }),
    prisma.usageEvent.findMany({
      where: where as never,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const qs = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams)) if (v && k !== "page") sp.set(k, v);
    sp.set("page", String(p));
    return `?${sp.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Usage Logs"
        description="Append-only record of every AI request. Usage logs are never deleted by default (durability)."
        action={<SimulateModal providers={providers} agents={agents} models={[...KNOWN_MODELS]} />}
      />

      {/* Search */}
      <form className="card mb-4 flex items-end gap-3 p-4" action="/usage-logs">
        {Object.entries(searchParams).map(([k, v]) =>
          v && k !== "q" && k !== "page" ? <input key={k} type="hidden" name={k} value={v} /> : null,
        )}
        <div className="flex-1">
          <label className="label">Search (model or block reason)</label>
          <input name="q" className="input" placeholder="e.g. gpt-4o, limit exceeded" defaultValue={search ?? ""} />
        </div>
        <button className="btn-primary" type="submit">Search</button>
      </form>

      <FilterBar
        filters={[
          { key: "provider", label: "Provider", options: providers.map((p) => ({ value: p.id, label: p.accountLabel })) },
          { key: "agent", label: "Agent", options: agents.map((a) => ({ value: a.id, label: a.name })) },
          { key: "model", label: "Model", options: [...KNOWN_MODELS].map((m) => ({ value: m, label: m })) },
          { key: "status", label: "Status", options: REQUEST_STATUS.map((s) => ({ value: s.value, label: s.label })) },
        ]}
      />

      {events.length === 0 ? (
        <EmptyState title="No usage events match your filters" hint="Try clearing filters or simulate a request." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className="th">Time</th>
                <th className="th">Provider</th>
                <th className="th">Agent</th>
                <th className="th">Model</th>
                <th className="th text-right">In</th>
                <th className="th text-right">Out</th>
                <th className="th text-right">Cached</th>
                <th className="th text-right">Reason</th>
                <th className="th text-right">Total</th>
                <th className="th text-right">Cost</th>
                <th className="th text-right">Latency</th>
                <th className="th">Status</th>
                <th className="th">Block reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/60">
                  <td className="td whitespace-nowrap">{fmtDateTime(e.createdAt)}</td>
                  <td className="td whitespace-nowrap">{providerName.get(e.providerAccountId) ?? "—"}</td>
                  <td className="td whitespace-nowrap">{e.agentId ? agentName.get(e.agentId) ?? "—" : "—"}</td>
                  <td className="td font-mono text-xs">{e.model}</td>
                  <td className="td text-right">{fmtNumber(e.inputTokens)}</td>
                  <td className="td text-right">{fmtNumber(e.outputTokens)}</td>
                  <td className="td text-right">{fmtNumber(e.cachedTokens)}</td>
                  <td className="td text-right">{fmtNumber(e.reasoningTokens)}</td>
                  <td className="td text-right font-medium">{fmtNumber(e.totalTokens)}</td>
                  <td className="td text-right">{fmtUsd(e.estimatedCostUsd)}</td>
                  <td className="td text-right">{e.latencyMs}ms</td>
                  <td className="td"><StatusBadge status={e.requestStatus} /></td>
                  <td className="td max-w-[200px] truncate text-xs text-slate-500">{e.blockReason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
        <span>{total.toLocaleString()} events · page {page} of {totalPages}</span>
        <div className="flex gap-2">
          {page > 1 && <Link href={qs(page - 1)} className="btn-secondary px-3 py-1.5">← Prev</Link>}
          {page < totalPages && <Link href={qs(page + 1)} className="btn-secondary px-3 py-1.5">Next →</Link>}
        </div>
      </div>
    </>
  );
}
