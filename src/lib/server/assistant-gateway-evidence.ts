import "server-only";
import { gateway } from "ai";
import { gatewayBilling } from "@/lib/domain/assistant-usage";

export async function gatewayEvidence(metadata: unknown) {
  const evidence = gatewayBilling(metadata);
  if (!evidence.gatewayGenerationId || evidence.chargedCost) return evidence;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const info = await Promise.race([
      gateway.getGenerationInfo({ id: evidence.gatewayGenerationId }),
      new Promise<null>((resolve) => {
        timeout = setTimeout(() => resolve(null), 1500);
      }),
    ]);
    const amount = info?.gatewayCost ?? info?.totalCost;
    return {
      ...evidence,
      ...(typeof amount === "number" && Number.isFinite(amount) && amount >= 0
        ? { chargedCost: { amount, currency: "USD" as const } }
        : {}),
    };
  } catch {
    return evidence;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
