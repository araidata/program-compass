import { laborResourceId } from "@/lib/domain/labor";
import { improvementTiming } from "@/lib/domain/improvement-plan";
import {
  forecastLabels,
  improvementFromRow,
  improvementLabor,
  quarterLabel,
  statusLabels,
  type Forecast,
  type ImprovementPlan,
} from "@/lib/domain/improvements";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import {
  improvementPillar,
  roadmapFill,
  shortTitle,
  type RoadmapFill,
} from "@/lib/domain/roadmap-layout";
import type { PillarId } from "@/lib/pillars";

/** One improvement as every roadmap view presents it. */
export type RoadmapItem = {
  row: PlanningRow;
  title: string;
  short: string;
  start: string | null;
  end: string | null;
  basis: string;
  fill: RoadmapFill;
  status: string;
  statusLabel: string;
  pillar: PillarId | null;
  dependencyIds: string[];
  priority: number | null;
  hours: number | null;
  teams: string[];
  capabilities: { id: string; label: string; uplift: number }[];
  forecast: Forecast | undefined;
  forecastText: string;
  flags: string[];
  late: boolean;
  oneTimeCost: number | null;
  recurringCost: number | null;
  currency: string;
};

export const pillarColor = (id: PillarId | null) =>
  id ? `var(--pillar-${id})` : "var(--neutral)";

const teamLabel = (label: string) => label.split(" · ").pop() ?? label;
const num = (v: unknown) =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v))
    ? null
    : Number(v);

export function buildRoadmapItems(
  rows: PlanningRow[],
  plan: ImprovementPlan,
  data: PlanningData,
  flagList: (row: PlanningRow) => string[],
): RoadmapItem[] {
  const teams = new Map(
    [
      ...(data.options.teams ?? data.options.functions),
      ...(data.options.pillars ?? []).map((p) => ({
        id: `pillar:${p.id}`,
        label: `${p.label} (pillar positions)`,
      })),
    ].map((t) => [t.id, teamLabel(t.label)]),
  );
  const caps = new Map(data.options.capabilities.map((c) => [c.id, c.label]));
  return rows
    .filter((r) => r.kind === "initiative")
    .map((row) => {
      const improvement = improvementFromRow(row);
      const forecast = plan.forecasts[row.id];
      const { start, end, basis } = improvementTiming(
        improvement,
        forecast,
        plan.fiscalStartMonth,
      );
      const status = String(row.values.status ?? "proposed");
      const capabilityIds = (row.values.capabilityIds as string[]) ?? [];
      const dependencyIds = (row.values.dependencyIds as string[]) ?? [];
      const flags = flagList(row);
      const teamIds = row.teamEfforts?.length
        ? [...row.teamEfforts]
            .sort((a, b) => (b.hours ?? 0) - (a.hours ?? 0))
            .flatMap((e) => (laborResourceId(e) ? [laborResourceId(e)!] : []))
        : row.values.teamId
          ? [String(row.values.teamId)]
          : [];
      return {
        row,
        title: String(row.values.title ?? "Untitled improvement"),
        short: shortTitle(String(row.values.title ?? "Untitled improvement")),
        start,
        end,
        basis,
        fill: roadmapFill(status, row.values.investmentState, basis),
        status,
        statusLabel: statusLabels[status] ?? status,
        dependencyIds,
        pillar: improvementPillar(
          teamIds,
          [
            ...(data.options.teams ?? []),
            ...(data.options.pillars ?? []).map((p) => ({
              id: `pillar:${p.id}`,
              label: p.label,
              pillar: p.key,
            })),
          ],
          capabilityIds,
          data.options.capabilities,
        ),
        priority:
          row.values.priority === null || row.values.priority === undefined
            ? null
            : Number(row.values.priority),
        hours: row.teamEfforts?.length
          ? improvementLabor(improvement).totalHours
          : num(row.values.effortHours),
        teams: [...new Set(teamIds.map((id) => teams.get(id) ?? "Team"))],
        capabilities: capabilityIds.map((id) => ({
          id,
          label: caps.get(id) ?? "Unknown capability",
          uplift: row.uplifts?.find((u) => u.capabilityId === id)?.uplift ?? 0,
        })),
        forecast,
        forecastText:
          forecast?.endQ != null
            ? quarterLabel(forecast.endQ)
            : forecast
              ? forecastLabels[forecast.state]
              : "Unavailable",
        flags,
        late:
          flags.some((f) => f.startsWith("Past")) || forecast?.state === "late",
        oneTimeCost: num(row.values.oneTimeCost),
        recurringCost: num(row.values.recurringCost),
        currency: String(row.values.currency ?? "USD"),
      };
    });
}

export const monthYear = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const dateRange = (item: Pick<RoadmapItem, "start" | "end">) =>
  item.start && item.end
    ? `${monthYear(item.start)} – ${monthYear(item.end)}`
    : "Not scheduled";

export const currencyFormat = (value: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: value >= 100_000 ? "compact" : "standard",
    maximumFractionDigits: value >= 100_000 ? 1 : 0,
  }).format(value);
