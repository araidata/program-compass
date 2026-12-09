import type { ProposalBatch, ProposalOperation } from "@/lib/domain/assistant";

export type AssistantScope = {
  kind?: string;
  recordId?: string;
  query?: string;
  pillar?: string;
};

export type AssistantReference = {
  id?: string;
  title?: string;
  url?: string;
  excerpt?: string;
  retrievedAt?: string;
  kind?: string;
  content?: string;
  status?: string;
  filename?: string;
  sourceName?: string | null;
  sections?: unknown;
};

export type AssistantMessage = {
  id: string;
  runId?: string | null;
  role: string;
  content: string;
  createdAt?: string;
};

export type AssistantCheckpoint = {
  kind: string;
  payload: unknown;
};

export type AssistantRun = {
  id: string;
  createdAt?: string;
  continuedFrom?: string | null;
  status: string;
  error?: string | null;
  model?: string | null;
  scope?: AssistantScope | null;
  checkpoints?: AssistantCheckpoint[];
  usage?: unknown;
};

export type AssistantReceipt = {
  version: number;
  operationIds: string[];
  recordIds: Record<string, string>;
  operations?: (Pick<ProposalOperation, "id" | "kind" | "values"> & {
    displayName?: string;
  })[];
  evaluation?: unknown;
};

export type AssistantConversation = {
  id: string;
  title: string;
  messages: AssistantMessage[];
  runs: AssistantRun[];
  proposal: ProposalBatch | null;
  revision: number;
  evaluation?: unknown;
  validationError?: string;
  beforeByOperation?: Record<string, Record<string, unknown>>;
  receipts: AssistantReceipt[];
  references: AssistantReference[];
};

export type AssistantIndex = {
  configured: boolean;
  model: string;
  configurationError?: string | null;
  conversations: Pick<AssistantConversation, "id" | "title">[];
};

export type AssistantEvent = {
  type: string;
  message?: string;
  [key: string]: unknown;
};

export function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export async function responseError(response: Response) {
  const json = asObject(await response.json().catch(() => null));
  const detail = asObject(json.error);
  const message = detail.message ?? json.message ?? json.error;
  return new Error(
    typeof message === "string"
      ? message
      : `The assistant request failed (HTTP ${response.status}).`,
  );
}

export function jsonRequest(method: string, data: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  };
}

export async function assistantRequest<T>(
  path = "",
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api/assistant${path}`, {
    cache: "no-store",
    ...init,
  });
  if (!response.ok) throw await responseError(response);
  return (await response.json()).data;
}

export async function readAssistantStream(
  response: Response,
  onEvent: (event: AssistantEvent) => void,
) {
  if (!response.ok) throw await responseError(response);
  if (!response.body) throw new Error("The assistant response was empty.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  function consume(line: string) {
    if (line.trim()) onEvent(JSON.parse(line) as AssistantEvent);
  }
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop() ?? "";
      lines.forEach(consume);
    }
    consume(pending);
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function externalUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return;
  }
}
