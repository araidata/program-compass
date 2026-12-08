import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";
import {
  researchRequest,
  researchSources,
  type ResearchSource,
} from "@/lib/domain/assistant-policy";

type SearchResponse = {
  id?: string;
  model?: string;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
    output_tokens_details?: { reasoning_tokens?: number };
  };
  output?: {
    type?: string;
    action?: { sources?: { url: string; title?: string }[] };
    content?: {
      text?: string;
      annotations?: { type?: string; url?: string; title?: string }[];
    }[];
  }[];
  provider_metadata?: unknown;
};
/** Same Gateway credentials/model; native API owns a one-tool-call bound. No SDK provider-tool schema assumptions. */
export async function boundedResearch(
  model: string,
  query: string,
  signal: AbortSignal,
  services = {
    fetcher: fetch,
    token: async () =>
      process.env.AI_GATEWAY_API_KEY || (await getVercelOidcToken()),
  },
) {
  const response = await services.fetcher(
    "https://ai-gateway.vercel.sh/v1/responses",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await services.token()),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(researchRequest(model, query)),
      signal,
    },
  );
  if (!response.ok)
    throw Object.assign(new Error("Gateway research request failed"), {
      statusCode: response.status,
    });
  if (!response.body) throw new Error("Gateway research response was empty");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > 128000)
        throw new Error("Research response exceeded its retrieval limit");
      body += decoder.decode(part.value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const data = JSON.parse(body) as SearchResponse;
  const candidates: ResearchSource[] = [];
  let searchRequests = 0;
  for (const item of data.output ?? []) {
    if (item.type === "web_search_call") {
      searchRequests++;
      for (const source of item.action?.sources ?? [])
        candidates.push({ url: source.url, title: source.title ?? source.url });
    }
    for (const content of item.content ?? [])
      for (const citation of content.annotations ?? [])
        if (citation.type === "url_citation" && citation.url)
          candidates.unshift({
            url: citation.url,
            title: citation.title ?? citation.url,
            snippet: content.text?.slice(0, 1000),
          });
  }
  const raw = data.usage;
  const inputTokens = raw?.input_tokens;
  const outputTokens = raw?.output_tokens;
  const cacheReadTokens = raw?.input_tokens_details?.cached_tokens;
  return {
    sources: researchSources(candidates),
    retrievedSourceCount: candidates.length,
    searchRequests,
    responseId: data.id,
    actualModel: data.model,
    providerMetadata: data.provider_metadata,
    usage: {
      inputTokens,
      outputTokens,
      ...(typeof inputTokens === "number" && typeof outputTokens === "number"
        ? { totalTokens: inputTokens + outputTokens }
        : {}),
      inputTokenDetails: { cacheReadTokens },
      outputTokenDetails: {
        reasoningTokens: raw?.output_tokens_details?.reasoning_tokens,
      },
    },
    gatewayGenerationId:
      response.headers.get("x-vercel-ai-gateway-generation-id") ??
      response.headers.get("x-ai-gateway-generation-id") ??
      (data.id?.startsWith("gen_") ? data.id : undefined),
  };
}
