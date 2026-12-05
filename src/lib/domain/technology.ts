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
