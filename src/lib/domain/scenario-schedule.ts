import {
  scenarioReport,
  type FinanceData,
  type FinanceRow,
  type Scenario,
  type ScenarioItem,
} from "./finance";
import { scenarioInputs } from "./scenario-workspace";
import { resourceSchedule, type FundingGate } from "./resource-schedule";
import { projectedLevel, type PlanningData } from "./planning";
import type { WorkforceData } from "./workforce";
import type { CapabilityView } from "./capabilities";
import { isAuthorized } from "./position-status";

/** Consume the Phase 6 resolved annual ledger; never sum raw prices or infer approval.
 * Conservative gate: an acquisition is eligible only when the selected portfolio's
 * acquisition-period costs and subsequent service periods have known funding.
 * Requested investment timing is preserved; an underfunded acquisition is blocked,
 * and the user can move its timing to evaluate another funded window.
 */
export function scenarioSchedule(
  data: FinanceData,
  planning: PlanningData,
  workforce: WorkforceData,
  capabilities: CapabilityView[],
  row: FinanceRow,
  financial = scenarioReport(data, planning, workforce, capabilities, row),
) {
  const input = scenarioInputs(data, row),
    scenario = row.values as Scenario;
  const members = input.items as ScenarioItem[];
  const start = `${scenario.startYear}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01`;
  const funding: Record<string, FundingGate> = {};
  const resourceFunding: Record<string, FundingGate> = {};
  for (const p of workforce.positions.filter(
    (p) => p.status !== "filled" && p.status !== "eliminated",
  )) {
    const member = members.find(
      (m) => m.positionId === p.id && m.included && m.startDate,
    );
    if (!member) continue;
    const invalid = financial.annual.find(
      (a) =>
        a.end >= member.startDate! &&
        (!member.endDate ||
          `${a.year}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01` <=
            member.endDate) &&
        (a.budget === null || a.overBudget || a.missing.length),
    );
    resourceFunding[p.id] = invalid
      ? {
          from: null,
          message: `${invalid.year}: scenario hiring funding/costs are unknown or the selected portfolio exceeds its annual limit. Known salary costs remain separate in the financial ledger.`,
        }
      : { from: member.startDate! };
  }
  const selectedIds = members
    .filter((m) => m.initiativeId && m.included)
    .map((m) => m.initiativeId!);
  for (const improvement of planning.rows.filter(
    (r) => r.kind === "initiative" && selectedIds.includes(r.id),
  )) {
    const gates: FundingGate[] = [];
    for (const technologyId of (improvement.values.technologyIds as string[]) ??
      []) {
      const technology = planning.rows.find(
        (r) => r.kind === "technology" && r.id === technologyId,
      );
      const member = members.find((m) => m.technologyId === technologyId);
      if (
        !technology ||
        member?.included === false ||
        (technology.values.state !== "existing" && member?.included !== true)
      ) {
        gates.push({
          from: null,
          message: `Required technology ${technology?.values.title ?? technologyId} is missing or excluded.`,
        });
        continue;
      }
      if (technology.values.state === "retired") {
        gates.push({
          from: null,
          message: `Required technology ${technology.values.title} is retired.`,
        });
        continue;
      }
      const available =
        member?.startDate ??
        (technology.values.startDate as string | null) ??
        (technology.values.state === "existing" ? start : null);
      const until =
        member?.endDate ?? (technology.values.retirementDate as string | null);
      if (!available) {
        gates.push({
          from: null,
          message: `${technology.values.title}: acquisition availability date is unknown.`,
        });
        continue;
      }
      const relevant = financial.annual.filter(
        (a) =>
          a.end >= available &&
          (!until ||
            `${a.year}-${String(scenario.fiscalStartMonth).padStart(2, "0")}-01` <=
              until),
      );
      // Already deployed services have no new acquisition gate, but unverified future
      // operations still disclose an assumption without inventing actual approval.
      if (technology.values.state === "existing" && !member?.startDate) {
        gates.push({
          from: available,
          until,
          message: relevant.some(
            (a) => a.budget === null || a.missing.length || a.overBudget,
          )
            ? `${technology.values.title}: deployed service assumed available; future operating funding is unverified.`
            : undefined,
        });
      } else {
        const invalid = relevant.find(
          (a) => a.budget === null || a.missing.length || a.overBudget,
        );
        gates.push(
          invalid
            ? {
                from: null,
                message: `${technology.values.title}: ${invalid.year} selected portfolio ${invalid.budget === null ? "funding limit is unknown" : invalid.missing.length ? "costs are incomplete" : `known costs ${invalid.total} exceed funding ${invalid.budget} ${scenario.currency}`}; adjust investment timing or funding. Scenario funding is hypothetical.`,
              }
            : {
                from: available,
                until,
                message: `${technology.values.title}: scenario-assumed acquisition from ${available}; no organizational approval is inferred.`,
              },
        );
      }
    }
    // Improvement-specific services/costs also need funding when a nonzero or
    // unknown expense is actually recorded. Labor-only improvements remain eligible.
    const ownLines = financial.lines.filter(
      (l) => l.initiativeId === improvement.id,
    );
    const hasPurchase =
      Number(improvement.values.oneTimeCost) > 0 ||
      Number(improvement.values.recurringCost) > 0 ||
      ownLines.some(
        (l) => !l.derived && (l.amount === null || Number(l.amount) > 0),
      );
    if (hasPurchase) {
      const invalid = financial.annual.find(
        (a) => a.budget === null || a.overBudget || a.missing.length,
      );
      if (invalid)
        gates.push({
          from: null,
          message: `Implementation expense requires verified scenario funding; ${invalid.year} portfolio funding or costs are incomplete/exceeded.`,
        });
    }
    if (gates.length)
      funding[improvement.id] = gates.some((g) => !g.from)
        ? {
            from: null,
            message: gates
              .filter((g) => !g.from)
              .map((g) => g.message)
              .join(" "),
          }
        : {
            from: gates
              .map((g) => g.from!)
              .sort()
              .at(-1)!,
            until: gates
              .map((g) => g.until)
              .filter((s): s is string => !!s)
              .sort()[0],
            message: gates
              .map((g) => g.message)
              .filter(Boolean)
              .join(" "),
          };
  }
  const schedule = resourceSchedule({
    startYear: scenario.startYear,
    fiscalStartMonth: scenario.fiscalStartMonth,
    workforce,
    rows: planning.rows,
    selectedIds,
    members,
    assumptions: input.assumptions.scheduling,
    funding,
    resourceFunding,
  });
  const projectedRows = planning.rows
    .filter(
      (r) =>
        r.kind === "initiative" &&
        schedule.improvements.some((i) => i.id === r.id && i.feasible && i.end),
    )
    .map((r) => ({
      ...r,
      values: {
        ...r.values,
        endDate: schedule.improvements.find((i) => i.id === r.id)!.end,
      },
    }));
  const annual = financial.annual.map((a, yearIndex) => {
    const buckets = schedule.resources.flatMap((p) =>
      p.months.slice(yearIndex * 12, yearIndex * 12 + 12),
    );
    const sum = (
      key: "fte" | "productive" | "operational" | "allocated" | "remaining",
    ) => buckets.reduce((s, b) => s + b[key], 0);
    return {
      year: a.year,
      end: a.end,
      fte: sum("fte") / 12,
      productive: sum("productive"),
      operational: sum("operational"),
      strategic: sum("productive") - sum("operational"),
      allocated: sum("allocated"),
      remaining: sum("remaining"),
      completed: schedule.improvements.filter(
        (i) => i.feasible && i.end && i.end <= a.end,
      ).length,
      gaps: capabilities
        .filter((c) => c.applicable)
        .map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          actual: c.currentLevel,
          target: a.gaps.find((g) => g.id === c.id)?.target ?? c.targetLevel,
          projected: projectedLevel(
            c.currentLevel,
            projectedRows,
            c.id,
            a.end,
            financial.methods.values,
          ),
        })),
    };
  });
  const objectives = planning.options.objectives
    .map((o) => {
      const linked = planning.rows.filter(
        (r) =>
          r.kind === "initiative" &&
          ((r.values.objectiveIds as string[]) ?? []).includes(o.id),
      );
      const work = linked.map((r) =>
        schedule.improvements.find((i) => i.id === r.id),
      );
      return {
        id: o.id,
        title: o.label,
        total: linked.length,
        completed: work.filter((i) => i?.feasible && i.end).length,
        outstanding: linked
          .filter((_, n) => !work[n]?.feasible || !work[n]?.end)
          .map((r) => String(r.values.title)),
        constraints: [
          ...new Set(
            work.flatMap(
              (i) => i?.constraints.map((c) => c.type) ?? ["dependency"],
            ),
          ),
        ],
      };
    })
    .filter((o) => o.total > 0);
  return {
    ...schedule,
    annual,
    objectives,
    staffing: {
      authorized: workforce.positions.filter((p) => isAuthorized(p, start))
        .length,
      filled: workforce.positions.filter((p) => p.status === "filled").length,
      vacant: workforce.positions.filter((p) => p.status === "vacant").length,
      proposed: workforce.positions.filter(
        (p) =>
          p.status === "proposed" &&
          members.some((m) => m.positionId === p.id && m.included),
      ).length,
    },
  };
}
export type ScenarioSchedule = ReturnType<typeof scenarioSchedule>;
