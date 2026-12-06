"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext } from "react";
import { PILLAR_PARAM, parsePillar, type Pillar } from "@/lib/pillars";

export const ScopeContext = createContext<readonly Pillar[]>([]);

export function useScopeOptions() {
  return useContext(ScopeContext);
}

/** Current pillar scope from the URL; null means the enterprise view. */
export function useScope() {
  const searchParams = useSearchParams();
  return parsePillar(searchParams.get(PILLAR_PARAM), useScopeOptions());
}
