"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export interface FilterField {
  name: string;
  type: "search" | "select" | "date";
  placeholder?: string;
  options?: { value: string; label: string }[];
}

function Filters({ fields }: { fields: FilterField[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, searchParams.get(f.name) ?? ""]))
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function push(next: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    fields.forEach((f) => {
      const v = next[f.name];
      if (v) params.set(f.name, v);
      else params.delete(f.name);
    });
    params.delete("page");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }

  function change(field: FilterField, value: string) {
    const next = { ...values, [field.name]: value };
    setValues(next);
    if (timer.current) clearTimeout(timer.current);
    if (field.type === "search") {
      timer.current = setTimeout(() => push(next), 400);
    } else {
      push(next);
    }
  }

  function clearAll() {
    setValues(Object.fromEntries(fields.map((f) => [f.name, ""])));
    router.replace(pathname);
  }

  const hasActive = fields.some((f) => values[f.name]);
  const base = "border border-border bg-background text-foreground rounded-md p-1.5 text-xs";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {fields.map((f) => {
        if (f.type === "search") {
          return (
            <input
              key={f.name}
              value={values[f.name]}
              onChange={(e) => change(f, e.target.value)}
              placeholder={f.placeholder ?? "Search..."}
              className={`${base} flex-1 min-w-[140px]`}
            />
          );
        }
        if (f.type === "date") {
          return (
            <input
              key={f.name}
              type="date"
              value={values[f.name]}
              onChange={(e) => change(f, e.target.value)}
              title={f.placeholder}
              className={base}
            />
          );
        }
        return (
          <select key={f.name} value={values[f.name]} onChange={(e) => change(f, e.target.value)} className={`${base} max-w-[11rem]`}>
            <option value="">{f.placeholder ?? "All"}</option>
            {(f.options ?? []).map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        );
      })}
      {hasActive && (
        <button type="button" onClick={clearAll} className="text-xs text-muted-foreground underline">
          Clear
        </button>
      )}
    </div>
  );
}

export default function AutoFilters({ fields }: { fields: FilterField[] }) {
  return (
    <Suspense fallback={null}>
      <Filters fields={fields} />
    </Suspense>
  );
}