"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MaturityTrack } from "@/components/analytics/maturity";
import type { CapabilityView } from "@/lib/domain/capabilities";
export function CardsView({
  items,
  onOpen,
}: {
  items: CapabilityView[];
  onOpen: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <section className="space-y-3">
      <Button variant="outline" onClick={() => setAll(!all)}>
        {all ? "Collapse descriptions" : "Expand descriptions"}
      </Button>
      <div className="grid grid-cols-2 gap-4">
        {items.map((c) => (
          <article
            className="space-y-3 rounded-md border bg-card p-4"
            key={c.id}
          >
            <button
              className="text-left font-medium text-link hover:underline"
              onClick={() => onOpen(c.id)}
            >
              {c.code} · {c.name}
            </button>
            <MaturityTrack current={c.currentLevel} target={c.targetLevel} />
            <details open={all || undefined}>
              <summary className="cursor-pointer text-sm">
                Description and subject areas
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-sm">
                {c.description ||
                  "No local description recorded. Open details to add organization-authored scope and subject areas."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Editable organizational scope. Internal Program Compass
                identifiers.
              </p>
            </details>
            <p className="text-xs text-muted-foreground">
              Owner:{" "}
              {c.ownerPersonName ?? c.accountableFunctionName ?? "Unassigned"}
            </p>
          </article>
        ))}
      </div>
      {!items.length && <p>No matching capabilities.</p>}
    </section>
  );
}
