"use client";

import { useState, useMemo } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { simulateRequest, type SimulateResult } from "@/app/(app)/actions";
import { StatusBadge } from "./ui";

type Provider = { id: string; accountLabel: string; mode: string };
type Agent = { id: string; name: string; providerAccountId: string; defaultModel: string };

function RunButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "Running policy checks…" : "▶ Simulate Request"}
    </button>
  );
}

export function SimulateModal({
  providers,
  agents,
  models,
}: {
  providers: Provider[];
  agents: Agent[];
  models: string[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useFormState<SimulateResult, FormData>(simulateRequest, {});
  const [providerId, setProviderId] = useState(providers[0]?.id ?? "");

  const filteredAgents = useMemo(
    () => agents.filter((a) => a.providerAccountId === providerId),
    [agents, providerId],
  );

  return (
    <>
      <button className="btn-primary" onClick={() => setOpen(true)}>
        ▶ Simulate AI Request
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
          <div className="card w-full max-w-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Simulate AI Request</h2>
                <p className="text-xs text-slate-500">
                  Runs the gateway policy engine, records an append-only usage event, and applies enforcement.
                </p>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form action={formAction} className="space-y-4 px-5 py-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Provider</label>
                  <select
                    name="providerAccountId"
                    className="input"
                    value={providerId}
                    onChange={(e) => setProviderId(e.target.value)}
                    required
                  >
                    {providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.accountLabel} ({p.mode === "CONTROL" ? "Control" : "Monitor"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Agent</label>
                  <select name="agentId" className="input" defaultValue="">
                    <option value="">— None —</option>
                    {filteredAgents.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Model</label>
                  <select name="model" className="input" defaultValue={models[0]}>
                    {models.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Latency (ms)</label>
                  <input name="latencyMs" type="number" min={0} defaultValue={1200} className="input" />
                </div>
                <div>
                  <label className="label">Input tokens</label>
                  <input name="inputTokens" type="number" min={0} defaultValue={12000} className="input" required />
                </div>
                <div>
                  <label className="label">Output tokens</label>
                  <input name="outputTokens" type="number" min={0} defaultValue={4000} className="input" required />
                </div>
                <div>
                  <label className="label">Cached tokens</label>
                  <input name="cachedTokens" type="number" min={0} defaultValue={0} className="input" />
                </div>
                <div>
                  <label className="label">Reasoning tokens</label>
                  <input name="reasoningTokens" type="number" min={0} defaultValue={0} className="input" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Estimated cost (USD) — optional, auto-computed if blank</label>
                  <input name="estimatedCostUsd" type="number" min={0} step="0.0001" placeholder="auto" className="input" />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Close</button>
                <RunButton />
              </div>
            </form>

            {state?.error && (
              <div className="mx-5 mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</div>
            )}

            {state?.decision && (
              <div className="mx-5 mb-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <StatusBadge status={state.decision.status} />
                  <span className="text-sm text-slate-600">
                    {state.decision.totalTokens.toLocaleString()} tokens · ${state.decision.estimatedCostUsd.toFixed(4)} · policy check {state.decision.policyCheckMs}ms · {state.decision.alertsCreated} alert(s)
                  </span>
                </div>
                {state.decision.blockReason && (
                  <p className="mb-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{state.decision.blockReason}</p>
                )}
                {state.decision.checks.length > 0 ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full">
                      <thead className="bg-white">
                        <tr>
                          <th className="th">Limit</th>
                          <th className="th">Scope / Period</th>
                          <th className="th">Projected</th>
                          <th className="th">Outcome</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {state.decision.checks.map((c, i) => (
                          <tr key={i}>
                            <td className="td font-medium">{c.limitName}</td>
                            <td className="td text-xs text-slate-500">{c.scopeType} · {c.period} · {c.limitType}</td>
                            <td className="td">{c.projectedUsage.toLocaleString()} / {c.limitValue.toLocaleString()} ({c.percent}%)</td>
                            <td className="td">
                              <StatusBadge
                                status={c.outcome === "EXCEEDED" ? "BLOCKED" : c.outcome === "WARN" ? "WARNING" : "ALLOWED"}
                                label={`${c.outcome} → ${c.action}`}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No usage limits matched this request&apos;s scope.</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
