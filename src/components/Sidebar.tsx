"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { useState } from "react";
import { logoutAction } from "@/app/(auth)/actions";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "▦" },
  { href: "/providers", label: "Provider Accounts", icon: "🔌" },
  { href: "/agents", label: "Agents", icon: "🤖" },
  { href: "/usage-logs", label: "Usage Logs", icon: "📜" },
  { href: "/limits", label: "Usage Limits", icon: "🚦" },
  { href: "/alerts", label: "Alerts", icon: "🔔" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

export function Sidebar({
  user,
  alertCount,
}: {
  user: { name: string; email: string };
  alertCount: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const links = (
    <nav className="flex-1 space-y-1 px-3">
      {NAV.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={clsx(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100",
            )}
          >
            <span className="flex items-center gap-3">
              <span className="text-base">{item.icon}</span>
              {item.label}
            </span>
            {item.href === "/alerts" && alertCount > 0 && (
              <span
                className={clsx(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  active ? "bg-white/20 text-white" : "bg-red-100 text-red-600",
                )}
              >
                {alertCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">TG</div>
          <span className="font-semibold text-slate-900">TokenGuard AI</span>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="btn-secondary px-3 py-1.5">☰</button>
      </div>

      {/* Sidebar */}
      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">TG</div>
          <div>
            <p className="font-semibold leading-tight text-slate-900">TokenGuard AI</p>
            <p className="text-xs text-slate-400">Usage governance</p>
          </div>
        </div>

        {links}

        <div className="border-t border-slate-200 p-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-medium text-slate-700">{user.name}</p>
            <p className="truncate text-xs text-slate-400">{user.email}</p>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="btn-secondary w-full">Sign out</button>
          </form>
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
    </>
  );
}
