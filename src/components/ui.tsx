import clsx from "clsx";
import type { ReactNode } from "react";

// ---- Status badge with semantic colors ----
type BadgeTone = "green" | "yellow" | "red" | "gray" | "blue";

const TONE_CLASSES: Record<BadgeTone, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  yellow: "bg-amber-50 text-amber-700 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  gray: "bg-slate-100 text-slate-600 ring-slate-200",
  blue: "bg-brand-50 text-brand-700 ring-brand-200",
};

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONE_CLASSES[tone],
      )}
    >
      <span className={clsx("h-1.5 w-1.5 rounded-full", {
        "bg-emerald-500": tone === "green",
        "bg-amber-500": tone === "yellow",
        "bg-red-500": tone === "red",
        "bg-slate-400": tone === "gray",
        "bg-brand-500": tone === "blue",
      })} />
      {children}
    </span>
  );
}

// Map common status strings → badge tone.
export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "ACTIVE":
    case "ALLOWED":
    case "OPERATIONAL":
    case "RESOLVED":
      return "green";
    case "PAUSED":
    case "WARNING":
    case "DEGRADED":
    case "ACKNOWLEDGED":
    case "ERROR":
      return "yellow";
    case "BLOCKED":
    case "FAILED":
    case "DOWN":
    case "CRITICAL":
      return "red";
    case "DISABLED":
      return "gray";
    case "NEW":
    case "INFO":
      return "blue";
    default:
      return "gray";
  }
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={statusTone(status)}>{label ?? status}</Badge>;
}

// ---- Stat tile for dashboard counters ----
export function StatTile({
  label,
  value,
  sub,
  tone = "blue",
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: BadgeTone;
  icon?: ReactNode;
}) {
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
        </div>
        {icon && (
          <div
            className={clsx("flex h-9 w-9 items-center justify-center rounded-lg text-sm", {
              "bg-brand-50 text-brand-600": tone === "blue",
              "bg-emerald-50 text-emerald-600": tone === "green",
              "bg-amber-50 text-amber-600": tone === "yellow",
              "bg-red-50 text-red-600": tone === "red",
              "bg-slate-100 text-slate-500": tone === "gray",
            })}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-base font-semibold text-slate-800">{title}</h2>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-1 px-6 py-12 text-center">
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
