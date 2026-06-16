"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useCallback } from "react";

type Option = { value: string; label: string };
export type FilterDef = {
  key: string;
  label: string;
  options: Option[];
  allLabel?: string;
};

export function FilterBar({ filters }: { filters: FilterDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const update = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router],
  );

  const hasActive = filters.some((f) => params.get(f.key));

  return (
    <div className="card mb-5 flex flex-wrap items-end gap-3 p-4">
      {filters.map((f) => (
        <div key={f.key} className="min-w-[150px] flex-1">
          <label className="label">{f.label}</label>
          <select
            className="input"
            value={params.get(f.key) ?? ""}
            onChange={(e) => update(f.key, e.target.value)}
          >
            <option value="">{f.allLabel ?? "All"}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      ))}
      {hasActive && (
        <button onClick={() => router.push(pathname)} className="btn-secondary">
          Clear filters
        </button>
      )}
    </div>
  );
}
