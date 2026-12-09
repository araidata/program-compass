import type { SnapshotDataset } from "./server/capture";
/** Saved keys remain URL/serialization identifiers; record IDs carry ancestry. */
export type PillarId = string;
export type Pillar = {
  id: PillarId;
  name: string;
  short: string;
  recordId?: string;
  departmentId?: string | null;
};

export function configuredPillars(
  records: {
    id?: string;
    key: string;
    name: string;
    departmentId?: string | null;
  }[],
): Pillar[] {
  return records.map((record) => ({
    id: record.key,
    name: record.name,
    short: record.name,
    ...(record.id ? { recordId: record.id } : {}),
    ...(record.departmentId !== undefined
      ? { departmentId: record.departmentId }
      : {}),
  }));
}

/** URL search parameter that holds the global pillar scope. */
export const PILLAR_PARAM = "pillar";

export function parsePillar(
  value: string | string[] | null | undefined,
  options: readonly Pillar[],
): Pillar | null {
  if (Array.isArray(value))
    throw new Error("Ambiguous pillar scope. Choose one saved scope.");
  if (!value) return null;
  const pillar = options.find((pillar) => pillar.id === value);
  if (!pillar)
    throw new Error(`Unknown pillar scope: ${value}. Choose a saved scope.`);
  return pillar;
}

/** Appends the current pillar scope to an internal href. */
export function withScope(href: string, pillar: Pillar | null): string {
  const url = new URL(href, "https://program-compass.invalid");
  if (pillar) url.searchParams.set(PILLAR_PARAM, pillar.id);
  else url.searchParams.delete(PILLAR_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Carry a selected immutable cycle across business routes; Settings always edits live configuration. */
export function withCycle(href: string, cycle: string | null) {
  if (
    !cycle ||
    href.startsWith("/assistant") ||
    href.startsWith("/settings") ||
    href.startsWith("/reports/data")
  )
    return href;
  const url = new URL(href, "http://local.invalid");
  url.searchParams.set("cycle", cycle);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Older cycles may retain only the recorded keys and labels. */
export function capturedScopeOptions(
  data: Pick<SnapshotDataset, "workforce" | "functionOptions"> | null,
) {
  return configuredPillars(
    data?.workforce?.pillars ?? data?.functionOptions ?? [],
  );
}
