"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveAgent, type ActionState } from "@/app/(app)/actions";
import { AGENT_TYPES, AGENT_STATUS, KNOWN_MODELS } from "@/lib/constants";

export type AgentRow = {
  id: string;
  name: string;
  type: string;
  providerAccountId: string;
  defaultModel: string;
  status: string;
  description: string | null;
  dailyTokenLimit: number;
  monthlyTokenLimit: number;
  dailyCostLimit: number;
  monthlyCostLimit: number;
};

function SaveButton() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save agent"}</button>;
}

export function AgentForm({
  trigger,
  agent,
  providers,
}: {
  trigger: React.ReactNode;
  agent?: AgentRow;
  providers: { id: string; accountLabel: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useFormState<ActionState, FormData>(async (prev, fd) => {
    const res = await saveAgent(prev, fd);
    if (res.ok) setOpen(false);
    return res;
  }, {});

  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
          <div className="card w-full max-w-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">{agent ? "Edit agent" : "Create agent"}</h2>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form action={formAction} className="space-y-4 px-5 py-4">
              {agent && <input type="hidden" name="id" value={agent.id} />}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label">Agent name</label>
                  <input name="name" className="input" defaultValue={agent?.name ?? ""} placeholder="Claude Code - Personal" required />
                </div>
                <div>
                  <label className="label">Agent type</label>
                  <select name="type" className="input" defaultValue={agent?.type ?? "CLAUDE_CODE"}>
                    {AGENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Linked provider</label>
                  <select name="providerAccountId" className="input" defaultValue={agent?.providerAccountId ?? providers[0]?.id} required>
                    {providers.map((p) => <option key={p.id} value={p.id}>{p.accountLabel}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Default model</label>
                  <input name="defaultModel" className="input" list="known-models" defaultValue={agent?.defaultModel ?? "claude-sonnet-4"} required />
                  <datalist id="known-models">
                    {KNOWN_MODELS.map((m) => <option key={m} value={m} />)}
                  </datalist>
                </div>
                <div>
                  <label className="label">Status</label>
                  <select name="status" className="input" defaultValue={agent?.status ?? "ACTIVE"}>
                    {AGENT_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Description</label>
                  <textarea name="description" className="input" rows={2} defaultValue={agent?.description ?? ""} />
                </div>
                <div>
                  <label className="label">Daily token limit</label>
                  <input name="dailyTokenLimit" type="number" min={0} className="input" defaultValue={agent?.dailyTokenLimit ?? 0} />
                </div>
                <div>
                  <label className="label">Monthly token limit</label>
                  <input name="monthlyTokenLimit" type="number" min={0} className="input" defaultValue={agent?.monthlyTokenLimit ?? 0} />
                </div>
                <div>
                  <label className="label">Daily cost limit (USD)</label>
                  <input name="dailyCostLimit" type="number" min={0} step="0.01" className="input" defaultValue={agent?.dailyCostLimit ?? 0} />
                </div>
                <div>
                  <label className="label">Monthly cost limit (USD)</label>
                  <input name="monthlyCostLimit" type="number" min={0} step="0.01" className="input" defaultValue={agent?.monthlyCostLimit ?? 0} />
                </div>
              </div>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Tip: agent limits are convenience fields. For enforcement, create matching entries on the <strong>Usage Limits</strong> page (agent-scoped) so the policy engine can act on them.
              </p>
              {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Cancel</button>
                <SaveButton />
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
