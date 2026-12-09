"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import type { SearchResult } from "@/lib/domain/record-search";
import { PILLAR_PARAM, parsePillar, type Pillar } from "@/lib/pillars";

export const ScopeContext = createContext<readonly Pillar[]>([]);

export function useScopeOptions() {
  return useContext(ScopeContext);
}

/** Current pillar scope from the URL; null means the enterprise view. */
export function useScope() {
  const searchParams = useSearchParams();
  const options = useScopeOptions();
  const value = searchParams.get(PILLAR_PARAM);
  try {
    return parsePillar(
      searchParams.getAll(PILLAR_PARAM).length > 1
        ? searchParams.getAll(PILLAR_PARAM)
        : value,
      options,
    );
  } catch {
    // Retain the requested filter so an invalid URL cannot broaden to Enterprise.
    return {
      id: value!,
      name: "Unknown pillar: choose a saved scope",
      short: "Unknown pillar",
    };
  }
}

export const CapturedRecordsContext = createContext<
  readonly SearchResult[] | null
>(null);

type Navigation = { options: Pillar[]; records: SearchResult[] };
export function useCycleNavigation() {
  const cycle = useSearchParams().get("cycle");
  const [loaded, setLoaded] = useState<{
    cycle: string;
    value: Navigation | null;
  } | null>(null);
  useEffect(() => {
    if (!cycle) return;
    const controller = new AbortController();
    fetch(`/api/cycles/${encodeURIComponent(cycle)}?view=navigation`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Historical navigation unavailable");
        return (await response.json()).data as Navigation;
      })
      .then((value) => {
        if (!controller.signal.aborted) setLoaded({ cycle, value });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ cycle, value: null });
      });
    return () => controller.abort();
  }, [cycle]);
  const selected = cycle && loaded?.cycle === cycle ? loaded : null;
  return {
    cycle,
    navigation: selected?.value,
    failed: selected?.value === null,
  };
}
