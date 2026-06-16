"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveProvider, type ActionState } from "@/app/(app)/actions";
import { PROVIDER_TYPES, PROVIDER_STATUS, PROVIDER_MODES } from "@/lib/constants";

export type ProviderRow = {
  id: string;
  providerName: string;
  providerType: string;
  accountLabel: string;
  apiKeyLast4: string | null;
  status: string;
  mode: string;
  monthlyBudget: number;
  notes: string | null;
};

function SaveButton() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save provider"}</button>;
}

export function ProviderForm({ trigger, provider }: { trigger: React.ReactNode; provider?: ProviderRow }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useFormState<ActionState, FormData>(async (prev, fd) => {
    const res = await saveProvider(prev, fd);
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
              <h2 className="text-lg font-semibold text-slate-900">{provider ? "Edit provider account" : "Add provider account"}</h2>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form action={formAction} className="space-y-4 px-5 py-4">
              {provider && <input type="hidden" name="id" value={provider.id} />}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Provider name</label>
                  <input name="providerName" className="input" defaultValue={provider?.providerName ?? ""} placeholder="OpenAI" required />
                </div>
                <div>
                  <label className="label">Provider type</label>
                  <select name="providerType" className="input" defaultValue={provider?.providerType ?? "OPENAI"}>
                    {PROVIDER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Account label</label>
                  <input name="accountLabel" className="input" defaultValue={provider?.accountLabel ?? ""} placeholder="Personal OpenAI" required />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">API key / token</label>
                  <input
                    name="apiKey"
                    type="password"
                    className="input"
                    placeholder={provider?.apiKeyLast4 ? `•••• ${provider.apiKeyLast4} (leave blank to keep)` : "sk-..."}
                    autoComplete="off"
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    Encrypted at rest. Only the last 4 characters are ever displayed.
                  </p>
                </div>
                <div>
                  <label className="label">Status</label>
                  <select name="status" className="input" defaultValue={provider?.status ?? "ACTIVE"}>
                    {PROVIDER_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Mode</label>
                  <select name="mode" className="input" defaultValue={provider?.mode ?? "MONITOR"}>
                    {PROVIDER_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Monthly budget (USD)</label>
                  <input name="monthlyBudget" type="number" min={0} step="0.01" className="input" defaultValue={provider?.monthlyBudget ?? 0} />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Notes</label>
                  <textarea name="notes" className="input" rows={2} defaultValue={provider?.notes ?? ""} />
                </div>
              </div>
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
