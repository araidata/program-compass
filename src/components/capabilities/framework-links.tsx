"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useHistorical } from "@/components/planning/historical-provider";
import { useScope } from "@/components/use-scope";
import { withCycle, withScope } from "@/lib/pillars";
import type { AlignmentData } from "@/lib/domain/alignment";
export function FrameworkLinks({ capabilityId }: { capabilityId: string }) {
  const historical = useHistorical();
  const scope = useScope();
  const [live, setLive] = useState<AlignmentData | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (historical) return;
    const controller = new AbortController();
    fetch("/api/alignment", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((p) => setLive(p.data))
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [historical]);
  const data = historical ? historical.dataset?.alignment : live;
  const requirements =
    data?.requirements.filter((r) =>
      r.values.capabilityIds.includes(capabilityId),
    ) ?? [];
  return (
    <section className="space-y-2 border-t px-5 py-4">
      <h3 className="text-xs font-semibold text-muted-foreground">
        Framework mappings
      </h3>
      {error ? (
        <p className="text-xs">Framework links unavailable. Reopen to retry.</p>
      ) : !data ? (
        <p className="text-xs">
          {historical
            ? "Framework mappings were not captured in this cycle."
            : "Loading framework mappings…"}
        </p>
      ) : requirements.length === 0 ? (
        <p className="text-xs">No requirement mappings recorded.</p>
      ) : (
        <ul className="space-y-1 text-xs">
          {requirements.map((r) => (
            <li key={r.id}>
              <Link
                className="text-link underline"
                href={withCycle(
                  withScope(
                    `/compliance?framework=${encodeURIComponent(r.frameworkId)}&search=${encodeURIComponent(r.identifier)}`,
                    scope,
                  ),
                  historical?.cycleId ?? null,
                )}
              >
                {r.identifier} · {r.title}
              </Link>
              {r.values.reviewed ? " · Reviewed" : " · Mapping review needed"}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
