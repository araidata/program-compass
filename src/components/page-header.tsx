"use client";

import { Suspense } from "react";
import { PillarTag } from "@/components/pillar-tag";
import { useScope } from "@/components/use-scope";
import { PageGuidance } from "@/components/planning/page-guidance";
import { cn } from "@/lib/utils";

function ScopeChip() {
  return (
    <PillarTag
      pillar={useScope()}
      label="name"
      className="text-muted-foreground"
    />
  );
}

/**
 * Standard page header: one title row (title, scope, help) with actions on the
 * right, an optional one-line description or meta line, and an optional
 * toolbar/tabs row beneath.
 */
export function PageHeader({
  title,
  description,
  meta,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("page-header mb-6", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1>{title}</h1>
            <span className="flex h-5 items-center rounded-sm border px-1.5">
              <Suspense
                fallback={
                  <PillarTag
                    pillar={null}
                    label="name"
                    className="text-muted-foreground"
                  />
                }
              >
                <ScopeChip />
              </Suspense>
            </span>
            <Suspense>
              <PageGuidance />
            </Suspense>
          </div>
          {meta || description ? (
            <p className="mt-1 max-w-[80ch] text-body text-muted-foreground">
              {meta ?? description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children ? <div className="mt-5">{children}</div> : null}
    </header>
  );
}
