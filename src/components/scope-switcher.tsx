"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Tooltip } from "@/components/ui/tooltip";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { pillars, withScope, type Pillar } from "@/lib/pillars";
import { useScope } from "@/components/use-scope";

const options: ReadonlyArray<{
  id: string;
  short: string;
  name: string;
  pillar: Pillar | null;
}> = [
  { id: "enterprise", short: "Enterprise", name: "Enterprise", pillar: null },
  ...pillars.map((pillar) => ({
    id: pillar.id,
    short: pillar.short,
    name: pillar.name,
    pillar,
  })),
];

function Switcher({ current }: { current: Pillar | null }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const href = params.size ? `${pathname}?${params}` : pathname;
  const currentId = current?.id ?? "enterprise";
  return (
    <nav
      aria-label="Scope"
      className="flex h-8 items-center gap-0.5 rounded-md bg-muted p-0.5"
    >
      {options.map((option) => {
        const active = option.id === currentId;
        return (
          <Tooltip key={option.id} content={option.name} side="bottom">
            <Link
              href={withScope(href, option.pillar)}
              aria-current={active ? "true" : undefined}
              className={cn(
                "flex h-full items-center rounded-[5px] px-2.5 text-dense font-medium text-muted-foreground transition-colors hover:text-foreground",
                active &&
                  "bg-card text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)]",
              )}
            >
              {option.short}
            </Link>
          </Tooltip>
        );
      })}
    </nav>
  );
}

function ScopedSwitcher() {
  return <Switcher current={useScope()} />;
}

/** Global pillar scope control, held in the URL (?pillar=…). */
export function ScopeSwitcher() {
  return (
    <Suspense fallback={<Switcher current={null} />}>
      <ScopedSwitcher />
    </Suspense>
  );
}
