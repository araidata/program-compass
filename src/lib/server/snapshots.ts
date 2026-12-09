import "server-only";
import { notFound } from "next/navigation";
import { db } from "./db";
import { HttpError } from "./errors";
import { defaultMethods } from "@/lib/domain/methods";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { SnapshotDataset } from "./capture";
export type { SnapshotDataset } from "./capture";
export { captureDataset } from "./capture";
export async function readCycle(id: string) {
  const cycle = await db().planningCycle.findUnique({
    where: { id },
    include: { snapshots: true },
  });
  if (!cycle) throw new HttpError(404, "Cycle not found");
  const dataset = cycle.dataset as unknown as SnapshotDataset | null;
  if (dataset && dataset.version !== 2)
    throw new HttpError(409, "Unsupported snapshot version");
  return {
    ...cycle,
    dataset: dataset ? { ...dataset, historical: true as const } : null,
    capabilities:
      dataset?.capabilities ??
      cycle.snapshots.map((s) => s.assessment as unknown as CapabilityView),
    methods: dataset?.methods ?? defaultMethods,
  };
}

export async function readPageCycle(id?: string) {
  if (!id) return null;
  try {
    return await readCycle(id);
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) notFound();
    throw error;
  }
}
