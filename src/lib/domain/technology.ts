import { Prisma } from "../../generated/prisma/browser";
import { readProductOptions } from "./improvements";
import type { FieldValue } from "./planning";

export function technologyInUse(values: Record<string, FieldValue>) {
  return (
    values.state === "existing" &&
    ["partial", "deployed"].includes(String(values.deploymentState))
  );
}

export function technologyPriceSubtotal(
  prices: ReturnType<typeof technologyAnnualPrice>[],
) {
  const currencies = [...new Set(prices.map((p) => p.currency))];
  return {
    amount:
      currencies.length === 1 &&
      currencies[0] &&
      prices.some((p) => p.amount !== null)
        ? prices
            .reduce((sum, p) => sum.plus(p.amount ?? 0), new Prisma.Decimal(0))
            .toFixed(2)
        : null,
    currency: currencies.length === 1 ? currencies[0] : null,
    mixed: currencies.length > 1,
    incomplete: prices.filter(
      (p) => p.amount === null || p.incomplete || !p.currency,
    ).length,
  };
}

/** Annual portfolio price: selected candidate replaces proposed estimates; baseline stays authoritative. */
export function technologyAnnualPrice(values: Record<string, FieldValue>) {
  const chosen =
    values.state !== "existing"
      ? readProductOptions(values.productOptions).find(
          (o) => o.name === values.selectedOption,
        )
      : undefined;
  const amounts = chosen
    ? [chosen.annualCost]
    : [values.annualLicenseCost, values.annualOperatingCost];
  const known = amounts.filter(
    (v) => v !== null && v !== undefined && v !== "",
  );
  return {
    amount: known.length
      ? known
          .reduce<InstanceType<typeof Prisma.Decimal>>(
            (sum, v) => sum.plus(String(v)),
            new Prisma.Decimal(0),
          )
          .toFixed(2)
      : null,
    incomplete: known.length !== amounts.length,
    basis: chosen
      ? `Selected: ${chosen.name}`
      : values.state === "existing"
        ? "Baseline"
        : "Estimate",
    currency:
      typeof values.currency === "string" && values.currency
        ? values.currency
        : null,
  };
}

export const technologyLifecycles = [
  {
    key: "cataloged",
    label: "Cataloged",
    phase: "Explore",
    description: "Included in the portfolio for informational purposes",
  },
  {
    key: "candidate",
    label: "Candidate",
    phase: "Explore",
    description: "Potential solution for future evaluation",
  },
  {
    key: "evaluating",
    label: "Evaluating",
    phase: "Explore",
    description: "Actively assessing the technology",
  },
  {
    key: "not-selected",
    label: "Not Selected",
    phase: "Explore",
    description: "Evaluated but another solution was preferred",
  },
  {
    key: "planned",
    label: "Planned",
    phase: "Commit",
    description: "Selected for future implementation",
  },
  {
    key: "implementing",
    label: "Implementing",
    phase: "Commit",
    description: "Deployment underway",
  },
  {
    key: "operational",
    label: "Operational",
    phase: "Run",
    description: "Currently in use",
  },
  {
    key: "retiring",
    label: "Retiring",
    phase: "Exit",
    description: "Being phased out",
  },
  {
    key: "retired",
    label: "Retired",
    phase: "Exit",
    description: "No longer in use",
  },
] as const;
export type TechnologyLifecycle = (typeof technologyLifecycles)[number]["key"];
export const lifecycleKeys = technologyLifecycles.map((l) => l.key) as [
  TechnologyLifecycle,
  ...TechnologyLifecycle[],
];
export const lifecycleLabel = (key: string) =>
  technologyLifecycles.find((l) => l.key === key)?.label ?? key;
/** Lifecycles whose deployment and usage are measured. */
export const measuredLifecycles: TechnologyLifecycle[] = [
  "implementing",
  "operational",
  "retiring",
];

/** Stored lifecycle, or the one implied by the older fields (historical captures). */
export function technologyLifecycle(
  values: Record<string, FieldValue>,
): TechnologyLifecycle {
  if (lifecycleKeys.includes(values.lifecycle as TechnologyLifecycle))
    return values.lifecycle as TechnologyLifecycle;
  const { state, decision, deploymentState, procurementStatus } = values;
  if (state === "retired") return "retired";
  if (state === "existing")
    return decision === "retirement" || decision === "replacement"
      ? "retiring"
      : deploymentState === "planned" || deploymentState === "pilot"
        ? "implementing"
        : "operational";
  if (procurementStatus === "selected" || procurementStatus === "purchased")
    return "planned";
  if (procurementStatus === "evaluating" || deploymentState === "pilot")
    return "evaluating";
  return "candidate";
}

/** Older fields other pages still read, kept consistent with the lifecycle. */
export function legacyTechnologyFields(
  lifecycle: TechnologyLifecycle,
  values: Record<string, FieldValue>,
) {
  const inUse = lifecycle === "operational" || lifecycle === "retiring";
  const deployment = String(values.deploymentState ?? "unknown");
  return {
    state: inUse
      ? "existing"
      : lifecycle === "retired"
        ? "retired"
        : "proposed",
    deploymentState: inUse
      ? ["partial", "deployed"].includes(deployment)
        ? deployment
        : "deployed"
      : lifecycle === "implementing"
        ? "pilot"
        : lifecycle === "planned"
          ? "planned"
          : lifecycle === "retired"
            ? "offline"
            : "unknown",
    decision:
      lifecycle === "retiring" &&
      !["retirement", "replacement"].includes(String(values.decision))
        ? "retirement"
        : String(values.decision ?? "inventory"),
  };
}

export type AdoptionBand = "high" | "medium" | "low";
export const adoptionBand = (
  v: number | null | undefined,
): AdoptionBand | null =>
  v == null ? null : v >= 80 ? "high" : v >= 50 ? "medium" : "low";
export const adoptionQuadrants = [
  {
    key: "adopted",
    label: "Well adopted",
    advice: "Deployed widely and used. Keep.",
  },
  {
    key: "underused",
    label: "Deployed but underused",
    advice: "Drive adoption, train, or right-size licences.",
  },
  {
    key: "partial",
    label: "Valued but partly deployed",
    advice: "People use it where it exists. Finish the rollout.",
  },
  {
    key: "low",
    label: "Low adoption",
    advice: "Little deployed or used. Review its value, or retire it.",
  },
] as const;
export function adoptionQuadrant(deployed: number, used: number) {
  return deployed >= 70
    ? used >= 70
      ? "adopted"
      : "underused"
    : used >= 70
      ? "partial"
      : "low";
}

/** Per function: products by lifecycle group and an overlap / gap signal. */
export function functionCoverage(
  functions: { id: string; label: string }[],
  rows: { id: string; values: Record<string, FieldValue> }[],
) {
  return functions.map((f) => {
    const products = rows.filter((r) =>
      ((r.values.functionIds as string[] | undefined) ?? []).includes(f.id),
    );
    const at = (keys: TechnologyLifecycle[]) =>
      products.filter((r) => keys.includes(technologyLifecycle(r.values)));
    const exploring = at(["cataloged", "candidate", "evaluating"]);
    const inFlight = at(["planned", "implementing"]);
    const operational = at(["operational"]);
    const exiting = at(["retiring"]);
    return {
      function: f,
      exploring,
      inFlight,
      operational,
      exiting,
      signal:
        operational.length >= 2
          ? ("overlap" as const)
          : !operational.length && !inFlight.length
            ? ("gap" as const)
            : ("covered" as const),
    };
  });
}
