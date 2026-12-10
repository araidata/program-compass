import type { WorkColumn, WorkKey } from "@/lib/domain/strategy-work";

export type Hours = Partial<Record<WorkKey, number>>;
export const hue = (key: WorkKey) =>
  ({ "--c": `var(--work-${key})` }) as React.CSSProperties;
export const hoursText = (n: number) => Math.round(n).toLocaleString("en-US");
export const ranked = (hours: Hours, columns: WorkColumn[]) =>
  columns
    .filter((c) => hours[c.key])
    .sort((a, b) => hours[b.key]! - hours[a.key]!);

/** Share of work by team, largest first. */
export function WorkBar({
  hours,
  columns,
}: {
  hours: Hours;
  columns: WorkColumn[];
}) {
  const teams = ranked(hours, columns);
  const text = teams.map((c) => `${c.name} ${hoursText(hours[c.key]!)} h`);
  return (
    <span
      className="stack"
      role="img"
      aria-label={text.join(", ") || "No hours estimated"}
      title={text.join("\n")}
    >
      {teams.map((c) => (
        <i key={c.key} style={{ ...hue(c.key), flex: hours[c.key] }} />
      ))}
    </span>
  );
}

export function TeamChip({
  column,
  lead = false,
}: {
  column: WorkColumn;
  lead?: boolean;
}) {
  return (
    <span className={lead ? "chip lead" : "chip"} style={hue(column.key)}>
      {column.label}
      {lead && " leads"}
    </span>
  );
}
