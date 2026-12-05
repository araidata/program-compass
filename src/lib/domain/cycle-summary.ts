import type { SnapshotDataset } from "../server/snapshots";
import { summarize } from "./capabilities";
export function cycleSummary(data: SnapshotDataset) {
  const summary = summarize(data.capabilities, new Date(data.capturedAt));
  return {
    version: 2,
    method: data.methods.id,
    assessed: summary.assessed,
    applicable: summary.applicable,
    unassessed: summary.unassessed,
  };
}
