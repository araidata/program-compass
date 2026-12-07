import { readScenarioAssumptions } from "./scenario-assumptions";
import { planningAccountability } from "./planning";
import { humanize } from "../presentation/labels";
import { improvementTiming } from "./improvement-plan";
import {
  closedStatuses,
  improvementFromRow,
  improvementLabor,
} from "./improvements";
import { Prisma } from "../../generated/prisma/browser";
import { buildReport } from "./reports";
import { byGroup, summarize } from "./capabilities";
import { capacityReport } from "./capacity";
import type { SnapshotDataset } from "../server/snapshots";

export type ReportOptions = Parameters<typeof buildReport>[1];
export type InvestmentYear = {
  year: number;
  baseline: string;
  incremental: string;
  total: string;
  budget: string | null;
  incomplete: boolean;
  categories: { name: string; amount: string }[];
};
export function formatMoney(value: string | null, currency: string) {
  if (value === null) return "Not available";
  const negative = value.startsWith("-");
  const [whole, cents = "00"] = value.replace(/^-/, "").split(".");
  return `${negative ? "−" : ""}${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents.padEnd(2, "0")}`;
}
export function readableDate(value: string | null | undefined) {
  if (!value) return "Not scheduled";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: value.includes("T") ? "America/Chicago" : "UTC",
      }).format(date);
}

export function investmentYears(
  finance: ReturnType<typeof buildReport>["financial"],
): InvestmentYear[] {
  return (
    finance?.annual.map((a) => {
      const categories = new Map<string, InstanceType<typeof Prisma.Decimal>>();
      for (const line of a.details) {
        const name =
          finance.lines.find((l) => l.identity === line.identity)?.category ??
          "other";
        categories.set(
          name,
          (categories.get(name) ?? new Prisma.Decimal(0)).plus(line.total ?? 0),
        );
      }
      return {
        year: a.year,
        baseline: a.baseline,
        incremental: a.incremental,
        total: a.total,
        budget: a.budget,
        incomplete: !finance.lines.length || a.missing.length > 0,
        categories: [...categories].map(([name, amount]) => ({
          name,
          amount: amount.toFixed(2),
        })),
      };
    }) ?? []
  );
}

/** Presentation only: source domain arithmetic and snapshot boundaries remain authoritative. */
export function buildPresentation(
  data: SnapshotDataset,
  options: ReportOptions & { enterpriseMaturity?: boolean },
) {
  const report = buildReport(data, options);
  if (options.enterpriseMaturity) report.maturity = data.plannedMaturity;
  const capabilities = data.capabilities.filter(
    (c) => !options.scope || c.pillarKeys.includes(options.scope),
  );
  const ids = new Set(capabilities.map((c) => c.id));
  const finance = report.financial;
  const hasCosts = !!finance?.lines.length;
  const annual = investmentYears(finance);
  const priorities = (finance?.planningRows ?? data.planning?.rows ?? [])
    .filter(
      (r) =>
        r.kind === "initiative" &&
        (!options.scope ||
          (r.values.capabilityIds as string[]).some((id) => ids.has(id))) &&
        (!finance ||
          finance.members.some((m) => m.initiativeId === r.id && m.included)),
    )
    .sort(
      (a, b) =>
        Number(b.values.priority ?? 0) - Number(a.values.priority ?? 0) ||
        String(a.values.startDate ?? "9999").localeCompare(
          String(b.values.startDate ?? "9999"),
        ) ||
        String(a.values.title).localeCompare(String(b.values.title)),
    )
    .map((r) => ({
      id: r.id,
      title: String(r.values.title),
      priority:
        r.values.priority === null || r.values.priority === undefined
          ? null
          : Number(r.values.priority),
      owner:
        planningAccountability(
          r.values,
          data.planning?.options.positions ?? [],
        ) ?? "Unassigned",
      ...(() => {
        const timing = improvementTiming(
          improvementFromRow(r),
          report.improvementPlan?.forecasts[r.id],
          data.methods.values.fiscalStartMonth,
          r.values,
        );
        return {
          start: timing.start,
          end: timing.end,
          timingBasis: timing.basis,
        };
      })(),
      state: String(r.values.status),
      approval: humanize(r.values.investmentState),
      outcome: String(r.values.outcomes ?? ""),
      justification: String(r.values.justification ?? ""),
      deferral: String(r.values.deferral ?? ""),
      href: `/roadmap?search=${encodeURIComponent(String(r.values.title))}`,
    }));
  const scopedAnnual =
    finance?.annual.map((a) => ({
      ...a,
      gaps: a.gaps.filter((g) => ids.has(g.id)),
    })) ?? [];
  const cohort = capabilities.filter(
    (c) => c.applicable && c.currentLevel !== null,
  );
  const cohortIds = new Set(cohort.map((c) => c.id));
  const trajectory =
    report.maturity?.program.map((a, index) => {
      const projected = report
        .maturity!.capabilities.filter((c) => cohortIds.has(c.id))
        .map((c) => c.years[index].projected)
        .filter((v): v is number => v !== null);
      return {
        year: a.year,
        projected:
          projected.length === cohort.length && projected.length
            ? projected.reduce((sum, value) => sum + value, 0) /
              projected.length
            : null,
        count: projected.length,
      };
    }) ??
    (options.enterpriseMaturity
      ? []
      : scopedAnnual.map((a) => {
          const projected = a.gaps
            .filter((g) => cohortIds.has(g.id))
            .map((g) => g.projected)
            .filter((v): v is number => v !== null);
          return {
            year: a.year,
            projected:
              projected.length === cohort.length && projected.length
                ? projected.reduce((sum, v) => sum + v, 0) / projected.length
                : null,
            count: projected.length,
          };
        }));
  const total =
    hasCosts && annual.length
      ? annual
          .slice(0, 3)
          .reduce((sum, a) => sum.plus(a.total), new Prisma.Decimal(0))
          .toFixed(2)
      : null;
  const capabilitySummary = summarize(capabilities, new Date(data.capturedAt));
  const responsibilityIds =
    data.planning?.rows
      .filter(
        (r) =>
          r.kind === "responsibility" &&
          r.values.active &&
          (!options.scope ||
            (r.values.capabilityIds as string[]).some((id) => ids.has(id))),
      )
      .map((r) => r.id) ?? [];
  const capacity =
    data.capacity && data.workforce
      ? capacityReport(
          data.capacity,
          data.workforce,
          options.year,
          responsibilityIds,
          options.scenarioId
            ? (readScenarioAssumptions(finance?.scenario.assumptions)
                .planningBoundary ?? { kind: "enterprise" })
            : undefined,
        )
      : null;
  return {
    report,
    maturityLabel:
      options.scenarioId && !options.enterpriseMaturity
        ? "Scenario Maturity"
        : "Planned Maturity",
    excludedImprovements: finance
      ? (data.planning?.rows ?? [])
          .filter(
            (r) =>
              r.kind === "initiative" &&
              !closedStatuses.has(String(r.values.status)) &&
              (!options.scope ||
                (r.values.capabilityIds as string[]).some((id) =>
                  ids.has(id),
                )) &&
              !finance.members.some(
                (m) => m.initiativeId === r.id && m.included,
              ),
          )
          .map((r) => ({
            id: r.id,
            title: String(r.values.title),
            hours: improvementLabor(improvementFromRow(r)).totalHours,
          }))
      : [],
    annual,
    priorities,
    trajectory,
    threeYearGaps:
      scopedAnnual[2]?.gaps.filter(
        (g) =>
          g.target !== null && (g.projected === null || g.projected < g.target),
      ) ?? [],
    total,
    hasCosts,
    currency: finance?.scenario.currency ?? data.methods.values.currency,
    title: finance?.scenario.title ?? "Program development plan",
    startYear: finance?.scenario.startYear ?? options.year,
    summary: capabilitySummary,
    capacity,
    groups: byGroup(capabilities),
    cohortCount: cohort.length,
    complete: hasCosts && annual.slice(0, 3).every((a) => !a.incomplete),
    constraints: finance?.constraints ?? [],
    missingModules: Object.entries(report.completeModules)
      .filter(([, present]) => !present)
      .map(([name]) => name),
    method: finance?.methods ?? data.methods,
  };
}
export type ReportPresentation = ReturnType<typeof buildPresentation>;
