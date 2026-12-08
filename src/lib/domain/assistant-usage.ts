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

type UsageCounts = {
  inputTokens?: number;
  outputTokens?: number;
  inputTokenDetails?: {
    cacheReadTokens?: number;
    cacheWriteTokens?: number;
    noCacheTokens?: number;
  };
  outputTokenDetails?: { reasoningTokens?: number };
};
export function combinedUsage(
  usages: UsageCounts[],
  evidence: {
    gatewayGenerationId?: string;
    chargedCost?: { amount: number; currency: "USD" };
  }[],
) {
  const sum = (read: (u: UsageCounts) => number | undefined) =>
    usages.reduce((n, u) => n + (read(u) ?? 0), 0);
  const inputTokens = sum((u) => u.inputTokens),
    outputTokens = sum((u) => u.outputTokens);
  const cost = completeGatewayCost(evidence, usages.length);
  const reportedSum = (read: (u: UsageCounts) => number | undefined) =>
    usages.some((u) => typeof read(u) === "number") ? sum(read) : undefined;
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    inputTokenDetails: {
      cacheReadTokens: reportedSum((u) => u.inputTokenDetails?.cacheReadTokens),
      cacheWriteTokens: reportedSum(
        (u) => u.inputTokenDetails?.cacheWriteTokens,
      ),
      noCacheTokens: reportedSum((u) => u.inputTokenDetails?.noCacheTokens),
    },
    outputTokenDetails: {
      reasoningTokens: reportedSum(
        (u) => u.outputTokenDetails?.reasoningTokens,
      ),
    },
    modelCalls: usages.length,
    tokenUsageComplete:
      usages.length > 0 &&
      usages.every(
        (u) =>
          typeof u.inputTokens === "number" &&
          typeof u.outputTokens === "number",
      ),
    knownCost: {
      amount: evidence.reduce((n, e) => n + (e.chargedCost?.amount ?? 0), 0),
      currency: "USD" as const,
    },
    costComplete: !!cost,
    ...(cost ? { chargedCost: cost } : {}),
  };
}
