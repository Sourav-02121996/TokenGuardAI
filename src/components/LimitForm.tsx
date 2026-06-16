"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { saveLimit, type ActionState } from "@/app/(app)/actions";
import { LIMIT_SCOPES, LIMIT_TYPES, LIMIT_PERIODS, LIMIT_ACTIONS, KNOWN_MODELS } from "@/lib/constants";

export type LimitRow = {
  id: string;
  name: string;
  scopeType: string;
  scopeId: string | null;
  scopeLabel: string | null;
  limitType: string;
  limitValue: number;
  period: string;
  actionOnExceed: string;
  warningThreshold1: number;
  warningThreshold2: number;
  warningThreshold3: number;
  enabled: boolean;
};

function SaveButton() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save limit"}</button>;
}

export function LimitForm({
  trigger,
  limit,
  providers,
  agents,
}: {
  trigger: React.ReactNode;
  limit?: LimitRow;
  providers: { id: string; accountLabel: string }[];
  agents: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [scopeType, setScopeType] = useState(limit?.scopeType ?? "USER");
  const [state, formAction] = useFormState<ActionState, FormData>(async (prev, fd) => {
    // Attach a human-readable scope label based on current selection.
    const res = await saveLimit(prev, fd);
    if (res.ok) setOpen(false);
    return res;
  }, {});

  const scopeOptions = (() => {
    switch (scopeType) {
      case "PROVIDER":
        return providers.map((p) => ({ value: p.id, label: p.accountLabel }));
      case "AGENT":
      case "PROJECT":
        return agents.map((a) => ({ value: a.id, label: a.name }));
      case "MODEL":
        return [...KNOWN_MODELS].map((m) => ({ value: m, label: m }));
      default:
        return [];
    }
  })();

  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
          <div className="card w-full max-w-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">{limit ? "Edit usage limit" : "Create usage limit"}</h2>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <form action={formAction} className="space-y-4 px-5 py-4">
              {limit && <input type="hidden" name="id" value={limit.id} />}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="label">Limit name</label>
                  <input name="name" className="input" defaultValue={limit?.name ?? ""} placeholder="OpenAI daily cost" required />
                </div>
                <div>
                  <label className="label">Scope</label>
                  <select name="scopeType" className="input" value={scopeType} onChange={(e) => setScopeType(e.target.value)}>
                    {LIMIT_SCOPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Scope target</label>
                  {scopeType === "USER" ? (
                    <input className="input bg-slate-50" value="All usage (user-level)" disabled />
                  ) : (
                    <select name="scopeId" className="input" defaultValue={limit?.scopeId ?? scopeOptions[0]?.value}>
                      {scopeOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <label className="label">Limit type</label>
                  <select name="limitType" className="input" defaultValue={limit?.limitType ?? "TOKEN"}>
                    {LIMIT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Limit value</label>
                  <input name="limitValue" type="number" min={0} step="0.01" className="input" defaultValue={limit?.limitValue ?? 0} required />
                </div>
                <div>
                  <label className="label">Period</label>
                  <select name="period" className="input" defaultValue={limit?.period ?? "DAILY"}>
                    {LIMIT_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Action when exceeded</label>
                  <select name="actionOnExceed" className="input" defaultValue={limit?.actionOnExceed ?? "BLOCK"}>
                    {LIMIT_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <div>
                    <label className="label">Warn % #1</label>
                    <input name="warningThreshold1" type="number" min={0} max={100} className="input" defaultValue={limit?.warningThreshold1 ?? 50} />
                  </div>
                  <div>
                    <label className="label">Warn % #2</label>
                    <input name="warningThreshold2" type="number" min={0} max={100} className="input" defaultValue={limit?.warningThreshold2 ?? 80} />
                  </div>
                  <div>
                    <label className="label">Warn % #3</label>
                    <input name="warningThreshold3" type="number" min={0} max={100} className="input" defaultValue={limit?.warningThreshold3 ?? 90} />
                  </div>
                </div>
                <label className="flex items-center gap-2 sm:col-span-2">
                  <input name="enabled" type="checkbox" defaultChecked={limit ? limit.enabled : true} className="h-4 w-4 rounded border-slate-300" />
                  <span className="text-sm text-slate-700">Enabled (policy engine evaluates this limit)</span>
                </label>
              </div>
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                A 100% threshold alert is always raised when exceeded. Enforcement (block/pause) only applies when the matching provider is in <strong>Control Mode</strong>.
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
