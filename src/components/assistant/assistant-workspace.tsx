"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, MessageSquare, Plus, Send, Square } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { useScope } from "@/components/use-scope";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, InlineNotice } from "@/components/ui/states";
import { ViewTabs } from "@/components/ui/toolbar";
import { cn } from "@/lib/utils";
import {
  asObject,
  assistantRequest,
  errorMessage,
  externalUrl,
  jsonRequest,
  readAssistantStream,
  type AssistantConversation,
  type AssistantIndex,
  type AssistantReference,
  type AssistantScope,
} from "./assistant-client";
import {
  CalculationResults,
  KnowledgePanel,
  RunDetails,
  SourceList,
  sourcesFrom,
} from "./assistant-evidence";
import { NativeRecordLink, operationNames } from "./proposal-fields";
import { ProposalReview } from "./proposal-review";

const tabs = [
  { value: "proposals", label: "Proposals" },
  { value: "results", label: "Results" },
  { value: "sources", label: "Sources" },
  { value: "knowledge", label: "Knowledge" },
] as const;

const formatTitle = (message: string) =>
  message.trim().split(/\s+/).slice(0, 10).join(" ").slice(0, 120);
const emptyIndex: AssistantIndex = {
  configured: false,
  model: "",
  conversations: [],
};

function publishConversation(id: string | null, keepContext = true) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("conversation", id);
  else url.searchParams.delete("conversation");
  if (!keepContext) {
    for (const parameter of [
      "kind",
      "recordId",
      "query",
      "recordTitle",
      "prompt",
    ])
      url.searchParams.delete(parameter);
  }
  window.history.replaceState(null, "", url);
}

export function AssistantWorkspace({ canWrite }: { canWrite: boolean }) {
  const params = useSearchParams();
  const pillar = useScope();
  const requestedId = params.get("conversation");
  const contextualKind = params.get("kind") || undefined;
  const recordId = params.get("recordId") || undefined;
  const recordTitle = params.get("recordTitle") || undefined;
  const query = params.get("query") || undefined;
  const prompt = params.get("prompt");
  const [index, setIndex] = useState<AssistantIndex | null>(null);
  const [conversation, setConversation] =
    useState<AssistantConversation | null>(null);
  const [retry, setRetry] = useState(0);
  const [researchEnabled, setResearchEnabled] = useState(false);
  const [indexError, setIndexError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [composer, setComposer] = useState(prompt?.slice(0, 12000) ?? "");
  const [tab, setTab] = useState<(typeof tabs)[number]["value"]>("proposals");
  const [openedKnowledge, setOpenedKnowledge] = useState(false);
  const [phase, setPhase] = useState<
    "idle" | "creating" | "running" | "stopping"
  >("idle");
  const [progress, setProgress] = useState("");
  const [streamText, setStreamText] = useState("");
  const [pendingMessage, setPendingMessage] = useState("");
  const [transientSources, setTransientSources] = useState<
    AssistantReference[]
  >([]);
  const [error, setError] = useState("");
  const [startedNew, setStartedNew] = useState(false);
  const stream = useRef<AbortController | null>(null);
  const thread = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const composerElement = useRef<HTMLTextAreaElement>(null);
  const followOutput = useRef(true);
  const currentId =
    requestedId ??
    (!startedNew && !contextualKind
      ? (index?.conversations[0]?.id ?? null)
      : null);
  const detail = conversation?.id === currentId ? conversation : null;
  const latestRun = detail?.runs.at(-1);
  const active = phase === "running" || phase === "stopping";
  const available = index?.configured && canWrite;
  const busy = phase !== "idle" || latestRun?.status === "running";
  const waitingForDetail = Boolean(currentId && !detail && !detailError);
  const checkpoints =
    detail?.runs.flatMap((run) => run.checkpoints ?? []) ?? [];
  const latestEvaluation = checkpoints
    .filter((checkpoint) => checkpoint.kind === "result")
    .map((checkpoint) => asObject(checkpoint.payload).evaluation)
    .filter((evaluation) => asObject(evaluation).version === detail?.revision)
    .at(-1);
  const references = [
    ...(detail?.references ?? []),
    ...sourcesFrom(checkpoints),
    ...transientSources,
  ];
  const savedScope = asObject(latestRun?.scope);
  const scope: AssistantScope = {
    ...Object.fromEntries(
      ["kind", "recordId", "query", "pillar"].flatMap((key) =>
        typeof savedScope[key] === "string" ? [[key, savedScope[key]]] : [],
      ),
    ),
    ...(contextualKind ? { kind: contextualKind, recordId, query } : {}),
    ...(pillar ? { pillar: pillar.id } : { pillar: undefined }),
  };
  const selectedKind = scope.kind as keyof typeof operationNames | undefined;
  const scopeLabel = selectedKind ? operationNames[selectedKind] : undefined;
  const savedProgress = [...(latestRun?.checkpoints ?? [])]
    .reverse()
    .map((checkpoint) => asObject(checkpoint.payload).message)
    .find((message): message is string => typeof message === "string");
  const savedError = latestRun?.error ?? "";

  useEffect(() => {
    const controller = new AbortController();
    assistantRequest<AssistantIndex>("", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setIndex(data);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setIndexError(
            errorMessage(cause, "Saved conversations could not be loaded."),
          );
      });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!currentId) return;
    const controller = new AbortController();
    assistantRequest<AssistantConversation>(
      `/${encodeURIComponent(currentId)}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) setConversation(data);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setDetailError(
            errorMessage(cause, "The conversation could not be loaded."),
          );
      });
    return () => controller.abort();
  }, [currentId, retry]);

  useEffect(() => {
    if (!currentId || latestRun?.status !== "running" || active) return;
    const controller = new AbortController();
    const timeout = window.setInterval(() => {
      void assistantRequest<AssistantConversation>(
        `/${encodeURIComponent(currentId)}`,
        { signal: controller.signal },
      )
        .then((data) => {
          if (!controller.signal.aborted) setConversation(data);
        })
        .catch(() => undefined);
    }, 1800);
    return () => {
      controller.abort();
      window.clearInterval(timeout);
    };
  }, [active, currentId, latestRun?.status]);

  useEffect(() => () => stream.current?.abort(), []);

  useEffect(() => {
    if (followOutput.current && end.current && thread.current)
      thread.current.scrollTop = thread.current.scrollHeight;
  }, [
    currentId,
    detail?.messages.length,
    pendingMessage,
    streamText,
    progress,
  ]);

  function switchConversation(id: string) {
    if (id === currentId || busy) return;
    setError("");
    setDetailError("");
    setComposer("");
    setResearchEnabled(false);
    setPendingMessage("");
    setStreamText("");
    setProgress("");
    setTransientSources([]);
    setTab("proposals");
    followOutput.current = true;
    publishConversation(id, false);
  }

  function newConversation() {
    if (busy) return;
    setStartedNew(true);
    setResearchEnabled(false);
    setDetailError("");
    setError("");
    setComposer("");
    setStreamText("");
    setProgress("");
    setPendingMessage("");
    setTransientSources([]);
    setTab("proposals");
    followOutput.current = true;
    publishConversation(null);
    composerElement.current?.focus();
  }

  async function submit(continueRun?: string) {
    const message = continueRun ? "" : composer.trim();
    if (
      (!message && !continueRun) ||
      busy ||
      !available ||
      waitingForDetail ||
      detailError
    )
      return;
    const allowResearch = researchEnabled;
    setResearchEnabled(false);
    const controller = new AbortController();
    stream.current = controller;
    setPhase(currentId ? "running" : "creating");
    setError("");
    setPendingMessage(message);
    setProgress("Starting request…");
    setStreamText("");
    setTransientSources([]);
    setComposer("");
    followOutput.current = true;
    let id = currentId;
    let finished = false;
    let latestText = "";
    let lastEventError = "";
    let assistantResponded = false;
    try {
      if (!id) {
        const created = await assistantRequest<{ id: string; title?: string }>(
          "",
          {
            ...jsonRequest("POST", { title: formatTitle(message) }),
            signal: controller.signal,
          },
        );
        id = created.id;
        const createdId = id;
        setIndex((previous) => ({
          ...(previous ?? emptyIndex),
          conversations: [
            { id: createdId, title: created.title ?? formatTitle(message) },
            ...(previous?.conversations ?? []),
          ],
        }));
        publishConversation(id);
      }
      setPhase("running");
      const response = await fetch(`/api/assistant/${encodeURIComponent(id)}`, {
        ...jsonRequest("POST", {
          ...(continueRun ? { continueRun } : { message }),
          research: allowResearch,
          scope,
        }),
        signal: controller.signal,
      });
      assistantResponded = response.ok;
      await readAssistantStream(response, (event) => {
        const kind = event.type;
        if (kind === "progress" && event.message) setProgress(event.message);
        if (kind === "message" && typeof event.text === "string") {
          latestText += event.text;
          setStreamText(latestText);
        }
        if (kind === "source" && event.source)
          setTransientSources((previous) => [
            ...previous,
            event.source as AssistantReference,
          ]);
        if (kind === "proposal" && event.proposal)
          setProgress("Draft changes prepared.");
        if (kind === "result" && event.evaluation)
          setProgress("Planning calculations complete.");
        if (kind === "error" && event.message) lastEventError = event.message;
        if (kind === "done") finished = true;
      });
      if (lastEventError) setError(lastEventError);
      else if (!finished)
        setError(
          "The connection closed. Completed work is saved and can be continued when available.",
        );
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(errorMessage(cause, "The request could not be completed."));
    } finally {
      try {
        if (id) {
          const data = await assistantRequest<AssistantConversation>(
            `/${encodeURIComponent(id)}`,
          );
          setConversation(data);
          if (
            !assistantResponded &&
            message &&
            !data.messages.some(
              (item) => item.role === "user" && item.content === message,
            )
          )
            setComposer(message);
        } else if (message) setComposer(message);
        void assistantRequest<AssistantIndex>()
          .then(setIndex)
          .catch(() => undefined);
        setPendingMessage("");
        setStreamText("");
        setTransientSources([]);
      } catch {
        setError(
          "The saved conversation could not be refreshed. Retry loading it to see completed work.",
        );
      } finally {
        setProgress("");
        setPhase("idle");
        if (stream.current === controller) stream.current = null;
      }
    }
  }

  function chooseTab(value: (typeof tabs)[number]["value"]) {
    setTab(value);
    if (value === "knowledge") setOpenedKnowledge(true);
  }

  const detailLoading = waitingForDetail && !active;
  return (
    <>
      <PageHeader
        title="Assistant"
        description="Develop strategy, evaluate funding and staffing, and review changes to the program."
        actions={
          index ? (
            <div className="flex items-center gap-2">
              <Badge tone={index.configured ? "positive" : "caution"}>
                {index.configured ? "Model configured" : "Model unavailable"}
              </Badge>
              {index.model && (
                <span className="text-meta text-muted-foreground">
                  {index.model}
                </span>
              )}
            </div>
          ) : undefined
        }
      />
      {indexError ? (
        <ErrorState
          title="Assistant could not be loaded"
          description={indexError}
          onRetry={() => {
            setIndexError("");
            setRetry((value) => value + 1);
          }}
        />
      ) : (
        <div className="grid h-[max(540px,calc(100dvh-183px))] grid-cols-[10.5rem_minmax(0,1.15fr)_minmax(0,1fr)] overflow-hidden rounded-lg border bg-card">
          <aside
            className="flex min-h-0 min-w-0 flex-col border-r bg-muted/45"
            aria-label="Conversations"
          >
            <div className="space-y-2 border-b px-3 py-3">
              <h2 className="text-section">Conversations</h2>
              <Button
                size="sm"
                variant="outline"
                className="w-full"
                disabled={busy || !canWrite}
                onClick={newConversation}
              >
                <Plus /> New conversation
              </Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {!index ? (
                <p
                  role="status"
                  className="px-1 py-2 text-meta text-muted-foreground"
                >
                  Loading conversations…
                </p>
              ) : index.conversations.length ? (
                <ul className="space-y-1">
                  {index.conversations.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-current={
                          item.id === currentId ? "true" : undefined
                        }
                        disabled={busy}
                        className={cn(
                          "block w-full rounded-md px-2 py-2 text-left text-dense leading-snug wrap-anywhere hover:bg-hover disabled:opacity-70",
                          item.id === currentId && "bg-selected font-medium",
                        )}
                        onClick={() => switchConversation(item.id)}
                      >
                        {item.title}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-1 py-2 text-meta text-muted-foreground">
                  Your saved conversations will appear here.
                </p>
              )}
            </div>
          </aside>
          <section
            className="flex min-h-0 min-w-0 flex-col border-r"
            aria-label="Conversation"
          >
            <div className="flex min-h-[57px] items-start justify-between gap-2 border-b px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-section wrap-anywhere">
                  {detail?.title ??
                    index?.conversations.find((item) => item.id === currentId)
                      ?.title ??
                    "New conversation"}
                </h2>
                <p className="text-meta text-muted-foreground">
                  <span>
                    {scopeLabel ?? (pillar ? pillar.name : "Enterprise")}
                  </span>
                  {scopeLabel && scope.recordId ? (
                    <>
                      {" "}
                      ·{" "}
                      <NativeRecordLink
                        kind={selectedKind!}
                        id={scope.recordId}
                        title={recordTitle}
                      >
                        {recordTitle ?? "Open source record"}
                      </NativeRecordLink>
                    </>
                  ) : null}
                </p>
              </div>
              {detail?.messages.length ? (
                <span className="shrink-0 pt-1 text-meta text-muted-foreground">
                  Saved
                </span>
              ) : null}
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
              ref={thread}
              onScroll={(event) => {
                const { scrollHeight, scrollTop, clientHeight } =
                  event.currentTarget;
                followOutput.current =
                  scrollHeight - scrollTop - clientHeight < 80;
              }}
            >
              {detailError ? (
                <div className="p-4">
                  <ErrorState
                    description={detailError}
                    onRetry={() => {
                      setDetailError("");
                      setRetry((value) => value + 1);
                    }}
                  />
                </div>
              ) : detailLoading ? (
                <p
                  role="status"
                  className="p-4 text-dense text-muted-foreground"
                >
                  Loading conversation…
                </p>
              ) : !detail?.messages.length && !pendingMessage && !streamText ? (
                <div className="px-5 pt-9">
                  <MessageSquare
                    className="size-5 text-muted-foreground"
                    aria-hidden="true"
                    strokeWidth={1.6}
                  />
                  <h3 className="mt-3 text-section">What are you planning?</h3>
                  <p className="mt-1 max-w-[40ch] text-body text-muted-foreground">
                    Ask about existing records, research an option, or outline a
                    plan to evaluate.
                  </p>
                  <ul className="mt-4 max-w-[48ch] divide-y border-y">
                    {[
                      "Review improvements for missing estimates and dependencies",
                      "Compare a no-headcount plan with an additional position",
                      "Research technology options for a capability gap",
                    ].map((suggestion) => (
                      <li key={suggestion}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 px-1 py-2.5 text-left text-dense text-link hover:bg-hover disabled:opacity-60"
                          disabled={!available}
                          onClick={() => {
                            setComposer(suggestion);
                            composerElement.current?.focus();
                          }}
                        >
                          {suggestion}
                          <ArrowUpRight
                            aria-hidden="true"
                            className="size-3.5 shrink-0"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="px-4 pt-2">
                  {detail?.messages.map((message) => (
                    <Message
                      key={message.id}
                      role={message.role}
                      text={message.content}
                    />
                  ))}
                  {pendingMessage &&
                    !detail?.messages.some(
                      (message) =>
                        message.content === pendingMessage &&
                        message.role === "user",
                    ) && <Message role="user" text={pendingMessage} pending />}
                  {streamText && (
                    <Message role="assistant" text={streamText} pending />
                  )}
                </div>
              )}
              {detail?.runs.length ? (
                <RunHistory
                  runs={detail.runs}
                  messages={detail.messages}
                  configuredModel={index?.model}
                />
              ) : null}
              <div ref={end} />
            </div>
            <div className="space-y-2 border-t p-3">
              {index && !index.configured && (
                <InlineNotice tone="caution">
                  {index.configurationError ??
                    "Configure AI Gateway to run new requests. Saved conversations and drafts are available."}
                </InlineNotice>
              )}
              {error && (
                <p
                  role="alert"
                  className="rounded-md bg-critical-subtle px-3 py-2 text-dense"
                >
                  {error}
                </p>
              )}
              {!active && !error && savedError && (
                <p
                  role="alert"
                  className="rounded-md bg-critical-subtle px-3 py-2 text-dense"
                >
                  {savedError}
                </p>
              )}
              {active || latestRun?.status === "running" ? (
                <div
                  role="status"
                  className="flex min-h-7 items-center justify-between gap-2 text-dense text-muted-foreground"
                >
                  <span>
                    {phase === "stopping"
                      ? "Stopping and refreshing saved work…"
                      : progress || savedProgress || "Request in progress…"}
                  </span>
                  {active && phase !== "stopping" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPhase("stopping");
                        stream.current?.abort();
                      }}
                    >
                      <Square /> Stop
                    </Button>
                  )}
                </div>
              ) : latestRun &&
                ["failed", "interrupted"].includes(latestRun.status) ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-dense text-muted-foreground">
                    {savedProgress || "Completed steps are saved."}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!available || busy}
                    onClick={() => void submit(latestRun.id)}
                  >
                    Continue work
                  </Button>
                </div>
              ) : null}
              <form
                className="space-y-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                <label htmlFor="assistant-prompt" className="sr-only">
                  Planning request
                </label>
                <textarea
                  ref={composerElement}
                  id="assistant-prompt"
                  className="form-input min-h-[76px] w-full resize-y py-2 text-body"
                  placeholder="Ask about the program or describe a planning decision…"
                  value={composer}
                  maxLength={12000}
                  disabled={
                    !available || busy || detailLoading || Boolean(detailError)
                  }
                  onChange={(event) => setComposer(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.metaKey || event.ctrlKey) &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      void submit();
                    }
                  }}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-meta text-muted-foreground">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={researchEnabled}
                        disabled={busy}
                        onChange={(event) =>
                          setResearchEnabled(event.target.checked)
                        }
                      />
                      Allow external research for this request
                    </label>
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      !available ||
                      busy ||
                      !composer.trim() ||
                      detailLoading ||
                      Boolean(detailError)
                    }
                  >
                    <Send /> Send request
                  </Button>
                </div>
              </form>
            </div>
          </section>
          <section
            aria-label="Planning review"
            className="flex min-h-0 min-w-0 flex-col"
          >
            <div className="flex min-h-[57px] items-center border-b px-3 py-2">
              <ViewTabs
                label="Review content"
                value={tab}
                options={tabs}
                onChange={chooseTab}
                mode="toggle"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div hidden={tab !== "proposals"}>
                {detail ? (
                  <ProposalReview
                    key={detail.id}
                    conversation={detail}
                    onChange={setConversation}
                    onPreview={() => setTab("results")}
                    disabled={!canWrite || busy}
                  />
                ) : (
                  <div className="p-4">
                    <h2 className="text-section">Draft changes</h2>
                    <p className="mt-1 text-dense text-muted-foreground">
                      Proposed records and their prerequisites appear here for
                      review.
                    </p>
                  </div>
                )}
              </div>
              {tab === "results" && (
                <CalculationResults
                  evaluation={latestEvaluation ?? detail?.evaluation}
                  savedEvaluation={detail?.receipts.at(-1)?.evaluation}
                  checkpoints={checkpoints}
                />
              )}
              {tab === "sources" && <SourceList references={references} />}
              {openedKnowledge && (
                <div hidden={tab !== "knowledge"}>
                  <KnowledgePanel canWrite={canWrite} />
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function RunHistory({
  runs,
  messages,
  configuredModel,
}: {
  runs: AssistantConversation["runs"];
  messages: AssistantConversation["messages"];
  configuredModel?: string;
}) {
  const latest = runs.at(-1);
  if (!latest) return null;
  const titles = new Map(
    messages.flatMap((message) =>
      message.role === "user" && message.runId
        ? [[message.runId, formatTitle(message.content)] as const]
        : [],
    ),
  );
  return (
    <div className="mx-4 mt-2 mb-3 space-y-2">
      <RunDetails
        key={latest.id}
        run={latest}
        configuredModel={configuredModel}
      />
      {runs.length > 1 && (
        <details className="pc-disclosure text-dense">
          <summary>Earlier runs ({runs.length - 1})</summary>
          <div className="space-y-2 px-3 pb-3">
            {runs
              .slice(0, -1)
              .reverse()
              .map((run, index) => {
                const request =
                  titles.get(run.id) ??
                  (run.continuedFrom ? "Continuation" : undefined);
                const timestamp = run.createdAt && Date.parse(run.createdAt);
                const date =
                  timestamp && Number.isFinite(timestamp)
                    ? new Intl.DateTimeFormat("en-US", {
                        dateStyle: "medium",
                        timeZone: "UTC",
                      }).format(timestamp)
                    : undefined;
                const label = [`Run ${runs.length - 1 - index}`, request, date]
                  .filter(Boolean)
                  .join(" · ");
                return <RunDetails key={run.id} run={run} label={label} />;
              })}
          </div>
        </details>
      )}
    </div>
  );
}

function Message({
  role,
  text,
  pending = false,
}: {
  role: string;
  text: string;
  pending?: boolean;
}) {
  const user = role === "user";
  return (
    <article
      className="border-b px-1 py-3.5 last:border-b-0"
      aria-label={user ? "Your message" : "Assistant message"}
    >
      <p className="mb-1 text-meta font-semibold text-muted-foreground">
        {user ? "You" : "Assistant"}
        {pending ? " · In progress" : ""}
      </p>
      <div className="max-w-[70ch] space-y-2 text-body wrap-anywhere">
        {text.split(/\n\s*\n/).map((part, index) => (
          <p key={index} className="whitespace-pre-wrap">
            {part
              .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g)
              .map((piece, i) => {
                if (piece.startsWith("**") && piece.endsWith("**"))
                  return <strong key={i}>{piece.slice(2, -2)}</strong>;
                const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(piece);
                const url = externalUrl(link?.[2]);
                return url && link ? (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-link underline"
                  >
                    {link[1]}
                  </a>
                ) : (
                  piece
                );
              })}
          </p>
        ))}
      </div>
    </article>
  );
}
