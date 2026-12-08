"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { PILLAR_PARAM } from "@/lib/pillars";
import { useScope, useScopeOptions } from "@/components/use-scope";

function Switcher() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const current = useScope();
  const options = useScopeOptions();
  return (
    <label className="relative flex h-8 items-center gap-1.5 rounded-md border border-input pl-2.5 text-dense">
      <span className="text-muted-foreground">Scope:</span>
      <select
        aria-label="Scope"
        className="h-full max-w-48 min-w-0 appearance-none rounded-md bg-transparent pr-7 font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring 2xl:max-w-64"
        value={current?.id ?? ""}
        title={current?.name ?? "Enterprise — all pillars"}
        onChange={(event) => {
          const next = new URLSearchParams(params);
          if (event.target.value) next.set(PILLAR_PARAM, event.target.value);
          else next.delete(PILLAR_PARAM);
          router.replace(`${pathname}${next.size ? `?${next}` : ""}`);
        }}
      >
        {current && !options.some((p) => p.id === current.id) && (
          <option value={current.id} disabled>
            Unknown pillar � choose a saved scope
          </option>
        )}
        <option value="">Enterprise</option>
        {options.map((pillar) => (
          <option key={pillar.id} value={pillar.id}>
            {pillar.name}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground"
      />
    </label>
  );
}

/** Global scope uses configured pillar names and keeps existing URL filters. */
export function ScopeSwitcher() {
  return (
    <Suspense>
      <Switcher />
    </Suspense>
  );
}
