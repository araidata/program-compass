"use client";

import { useEffect, useMemo, useState } from "react";
import { useHistorical } from "@/components/planning/historical-provider";
import { objectiveCapabilities, type ContextData } from "@/lib/domain/context";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";

export type DomainLinks = {
  loaded: boolean;
  error: boolean;
  initiatives: (capabilityId: string) => PlanningRow[];
  deficiencies: (capabilityId: string) => PlanningRow[];
  technologies: (capabilityId: string) => PlanningRow[];
  objectives: (capabilityId: string) => { id: string; title: string }[];
  positionName: (id: unknown) => string | null;
  /** Active initiatives serving an objective, and how many of them name a domain. */
  objectiveInitiatives: { total: number; withDomains: number };
  /** Active objectives with the domains each relies on. */
  objectiveDomains: { id: string; title: string; capabilityIds: string[] }[];
};

const ids = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);

async function load<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error(url);
  return (await response.json()).data as T;
}

/**
 * Initiatives, deficiencies, technologies and objectives linked to each domain. Links only:
 * nothing here changes or projects maturity. A captured cycle reads its own
 * dataset instead of live records.
 */
const changed = "program-compass:planning-changed";
/** Tells Domains views that planning or link records were saved elsewhere on the page. */
export function announcePlanningChange() {
  window.dispatchEvent(new Event(changed));
}

export function useDomainLinks(): DomainLinks {
  const historical = useHistorical();
  // Reload after the edit panel saves, so the row detail never shows stale values.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const reload = () => setVersion((v) => v + 1);
    window.addEventListener(changed, reload);
    return () => window.removeEventListener(changed, reload);
  }, []);
  const [live, setLive] = useState<{
    planning: PlanningData | null;
    context: ContextData | null;
    error: boolean;
  } | null>(null);
  useEffect(() => {
    if (historical) return;
    const controller = new AbortController();
    Promise.all([
      load<PlanningData>("/api/planning", controller.signal),
      load<ContextData>("/api/context", controller.signal),
    ])
      .then(([planning, context]) =>
        setLive({ planning, context, error: false }),
      )
      .catch(() => {
        if (!controller.signal.aborted)
          setLive({ planning: null, context: null, error: true });
      });
    return () => controller.abort();
  }, [historical, version]);

  return useMemo(() => {
    const planning = historical
      ? (historical.dataset?.planning ?? null)
      : (live?.planning ?? null);
    const context = historical
      ? (historical.dataset?.context ?? null)
      : (live?.context ?? null);
    const rows = planning?.rows ?? [];
    const objectiveDomains = (context?.objectives ?? [])
      .filter((o) => o.active)
      .map((o) => ({
        id: o.id,
        title: o.title,
        capabilityIds: historical
          ? objectiveCapabilities(o, planning)
          : ids(o.capabilityIds),
      }));
    const linked = (kind: string, capabilityId: string) =>
      rows.filter(
        (r) =>
          r.kind === kind && ids(r.values.capabilityIds).includes(capabilityId),
      );
    return {
      loaded: historical ? true : live != null,
      error: live?.error ?? false,
      initiatives: (id) =>
        linked("initiative", id).filter((r) => r.values.status !== "cancelled"),
      deficiencies: (id) =>
        linked("issue", id).filter((r) => r.values.status !== "resolved"),
      technologies: (id) => linked("technology", id),
      objectives: (id) =>
        objectiveDomains.filter((o) => o.capabilityIds.includes(id)),
      objectiveDomains,
      objectiveInitiatives: (() => {
        const serving = rows.filter(
          (r) =>
            r.kind === "initiative" &&
            !["cancelled", "deferred"].includes(String(r.values.status)) &&
            ids(r.values.objectiveIds).length > 0,
        );
        return {
          total: serving.length,
          withDomains: serving.filter(
            (r) => ids(r.values.capabilityIds).length > 0,
          ).length,
        };
      })(),
      positionName: (id) =>
        planning?.options.positions.find((p) => p.id === id)?.label ?? null,
    };
  }, [historical, live]);
}
