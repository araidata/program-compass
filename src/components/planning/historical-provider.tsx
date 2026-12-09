"use client";
import { ScopeContext } from "@/components/use-scope";
import { capturedScopeOptions } from "@/lib/pillars";
import { createContext, useContext } from "react";
import type { SnapshotDataset } from "@/lib/server/snapshots";
const Historical = createContext<{
  cycleId: string;
  dataset: SnapshotDataset | null;
} | null>(null);
export function HistoricalProvider({
  cycleId,
  dataset,
  children,
}: {
  cycleId: string;
  dataset: SnapshotDataset | null;
  children: React.ReactNode;
}) {
  return (
    <Historical.Provider value={{ cycleId, dataset }}>
      <ScopeContext value={capturedScopeOptions(dataset)}>
        {children}
      </ScopeContext>
    </Historical.Provider>
  );
}
export const useHistorical = () => useContext(Historical);
