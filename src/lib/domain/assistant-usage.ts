/** Allowlist provider billing evidence; never retain arbitrary provider metadata. */
export function completeGatewayCost(
  evidence: {
    gatewayGenerationId?: string;
    chargedCost?: { amount: number; currency: "USD" };
  }[],
  completedSteps: number,
) {
  if (
    completedSteps < 1 ||
    evidence.length !== completedSteps ||
    new Set(evidence.map((e) => e.gatewayGenerationId)).size !==
      completedSteps ||
    evidence.some((e) => !e.gatewayGenerationId || !e.chargedCost)
  )
    return undefined;
  return {
    amount: evidence.reduce((sum, e) => sum + e.chargedCost!.amount, 0),
    currency: "USD" as const,
  };
}
export function gatewayBilling(metadata: unknown) {
  const root =
    metadata && typeof metadata === "object"
      ? (metadata as Record<string, unknown>)
      : {};
  const raw =
    root.gateway && typeof root.gateway === "object"
      ? (root.gateway as Record<string, unknown>)
      : {};
  const gatewayGenerationId =
    typeof raw.generationId === "string" && raw.generationId.length <= 250
      ? raw.generationId
      : undefined;
  const amount = raw.gatewayCost ?? raw.totalCost ?? raw.cost;
  const value =
    typeof amount === "number"
      ? amount
      : typeof amount === "string" && /^\d+(\.\d+)?$/.test(amount)
        ? Number(amount)
        : undefined;
  return {
    ...(gatewayGenerationId ? { gatewayGenerationId } : {}),
    ...(value !== undefined && Number.isFinite(value) && value >= 0
      ? { chargedCost: { amount: value, currency: "USD" as const } }
      : {}),
  };
}
