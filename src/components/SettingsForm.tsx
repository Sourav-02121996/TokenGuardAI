"use client";

import { useFormState, useFormStatus } from "react-dom";
import { saveSettings, type ActionState } from "@/app/(app)/actions";
import { LIMIT_PERIODS, FAIL_POLICIES, HEALTH_STATUS } from "@/lib/constants";

type Settings = {
  name: string;
  email: string;
  defaultCurrency: string;
  defaultPeriod: string;
  notifyEmail: boolean;
  notifyInApp: boolean;
  notifyCritical: boolean;
  dataRetentionDays: number;
  failPolicy: string;
  gatewayStatus: string;
};

function SaveButton() {
  const { pending } = useFormStatus();
  return <button type="submit" className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>;
}

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, formAction] = useFormState<ActionState, FormData>(saveSettings, {});

  return (
    <form action={formAction} className="space-y-6">
      {state?.ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.message}</p>}
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{state.error}</p>}

      <div className="card card-pad">
        <h2 className="mb-4 text-base font-semibold text-slate-800">User profile</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Name</label>
            <input name="name" className="input" defaultValue={settings.name} required />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input bg-slate-50" defaultValue={settings.email} disabled />
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="mb-4 text-base font-semibold text-slate-800">Preferences</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="label">Default currency</label>
            <select name="defaultCurrency" className="input" defaultValue={settings.defaultCurrency}>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="INR">INR</option>
            </select>
          </div>
          <div>
            <label className="label">Default usage period</label>
            <select name="defaultPeriod" className="input" defaultValue={settings.defaultPeriod}>
              {LIMIT_PERIODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Data retention (days)</label>
            <input name="dataRetentionDays" type="number" min={1} className="input" defaultValue={settings.dataRetentionDays} />
            <p className="mt-1 text-xs text-slate-400">Usage logs are append-only and retained at least this long.</p>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="mb-4 text-base font-semibold text-slate-800">Notification preferences</h2>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="notifyEmail" defaultChecked={settings.notifyEmail} className="h-4 w-4 rounded border-slate-300" />
            Email notifications
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="notifyInApp" defaultChecked={settings.notifyInApp} className="h-4 w-4 rounded border-slate-300" />
            In-app notifications
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="notifyCritical" defaultChecked={settings.notifyCritical} className="h-4 w-4 rounded border-slate-300" />
            Always notify on critical alerts
          </label>
        </div>
      </div>

      <div className="card card-pad">
        <h2 className="mb-1 text-base font-semibold text-slate-800">Availability &amp; enforcement</h2>
        <p className="mb-4 text-sm text-slate-500">
          Controls what happens when the limit/gateway system itself is unavailable.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Fail policy</label>
            <select name="failPolicy" className="input" defaultValue={settings.failPolicy}>
              {FAIL_POLICIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Gateway status (simulated)</label>
            <select name="gatewayStatus" className="input" defaultValue={settings.gatewayStatus}>
              {HEALTH_STATUS.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            <strong>Fail-open:</strong> if the limit system is unavailable, requests are <em>allowed</em>. Favors availability over control.
          </div>
          <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            <strong>Fail-closed:</strong> if the limit system is unavailable, requests are <em>blocked</em>. Favors control over availability.
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <SaveButton />
      </div>
    </form>
  );
}
