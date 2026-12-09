/** On Vercel, the Gateway SDK reads fresh OIDC from request context rather than process.env. */
export function gatewayAuthenticationAvailable(
  environment: Record<string, string | undefined> = process.env,
) {
  return Boolean(
    environment.AI_GATEWAY_API_KEY ||
    environment.VERCEL_OIDC_TOKEN ||
    environment.VERCEL === "1",
  );
}
/** Platform-generated origins allow preview/staged validation without changing login configuration. */
export function assistantRequestOrigins(
  requestUrl: string,
  environment: Record<string, string | undefined> = process.env,
) {
  const origins = [new URL(environment.BETTER_AUTH_URL || requestUrl).origin];
  if (environment.VERCEL === "1") {
    for (const hostname of [
      environment.VERCEL_URL,
      environment.VERCEL_BRANCH_URL,
    ]) {
      if (hostname && /^[a-z0-9-]+\.vercel\.app$/i.test(hostname))
        origins.push(`https://${hostname}`);
    }
  }
  return [...new Set(origins)];
}
/** Streaming prevents large saved conversations/evaluations exceeding hosted response payload caps. */
export function assistantJson(data: unknown, status = 200) {
  const bytes = new TextEncoder().encode(JSON.stringify({ data }));
  let offset = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (offset >= bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(bytes.subarray(offset, offset + 65536));
        offset += 65536;
      },
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
export function knowledgeUploadLimit(
  environment: Record<string, string | undefined> = process.env,
) {
  return environment.VERCEL &&
    environment.VERCEL_SUPPORT_LARGE_REQUEST_BODY !== "1"
    ? 4 * 1024 * 1024
    : 10 * 1024 * 1024;
}
/** Keep audit/context in storage; browser views need only model identity and usage from model steps. */
export function clientConversation<
  T extends { runs: { checkpoints: { kind: string; payload: unknown }[] }[] },
>(conversation: T) {
  return {
    ...conversation,
    runs: conversation.runs.map((run) => ({
      ...run,
      checkpoints: run.checkpoints.map((checkpoint) => {
        if (
          checkpoint.kind !== "model-step" ||
          !checkpoint.payload ||
          typeof checkpoint.payload !== "object"
        )
          return checkpoint;
        const payload = { ...checkpoint.payload } as Record<string, unknown>;
        const retrievedPages: string[] = [];
        for (const message of Array.isArray(payload.messages)
          ? payload.messages
          : []) {
          if (message?.role !== "tool" || !Array.isArray(message.content))
            continue;
          for (const tool of message.content) {
            const coverage =
              tool?.toolName === "read_records"
                ? tool.output?.value?.coverage
                : undefined;
            if (typeof coverage === "string" && retrievedPages.length < 500)
              retrievedPages.push(coverage.slice(0, 1000));
          }
        }
        payload.retrievedPages = retrievedPages;
        delete payload.messages;
        return { ...checkpoint, payload };
      }),
    })),
  };
}
