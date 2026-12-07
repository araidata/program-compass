import "server-only";
import { HttpError } from "./errors";
import { assistantRequestOrigins } from "./assistant-http";

export const assistantModel = () =>
  process.env.AI_GATEWAY_MODEL || "openai/gpt-6.2-astra";
export function assistantConfiguration() {
  const configured = Boolean(
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN,
  );
  return {
    configured,
    model: assistantModel(),
    configurationError: configured
      ? null
      : "AI Gateway credentials are required. Refresh this linked project's Vercel OIDC credentials or configure AI_GATEWAY_API_KEY server-side.",
  };
}
export function requireAssistantConfiguration() {
  const config = assistantConfiguration();
  if (!config.configured) throw new HttpError(503, config.configurationError!);
  return config;
}
/** Charged operations require same-origin requests even while login enforcement is suspended. */
export function assistantOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !assistantRequestOrigins(request.url).includes(origin))
    throw new HttpError(
      403,
      "Use the application to request assistant changes.",
    );
}
export function assistantError(error: unknown): string {
  const code = (error as { statusCode?: number })?.statusCode;
  if (
    code === 401 ||
    code === 403 ||
    /AuthenticationError/.test((error as Error)?.name)
  )
    return "AI Gateway authentication failed. Refresh linked Vercel OIDC credentials or check the server's Gateway key.";
  if (code === 402)
    return "AI Gateway rejected the request because credits, billing verification or a spend limit requires attention in Vercel.";
  if (code === 429)
    return "AI Gateway is rate limited. Saved work is retained; retry when capacity is available.";
  if (
    (error as Error)?.name === "AbortError" ||
    (error as Error)?.name === "TimeoutError"
  )
    return "The run was interrupted. Completed steps and drafts are saved; continue when ready.";
  return "The assistant could not finish this run. Completed steps and drafts are saved. Check configuration or continue to retry the unfinished work.";
}
