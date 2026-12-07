"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, InlineNotice } from "@/components/ui/states";
import type { ProposalOperation } from "@/lib/domain/assistant";
import { proposalDependencies } from "@/lib/domain/assistant-proposals";
import {
  asObject,
  assistantRequest,
  errorMessage,
  jsonRequest,
  type AssistantConversation,
  type AssistantReceipt,
} from "./assistant-client";
import {
  FieldEditor,
  fieldLabel,
  NativeRecordLink,
  operationNames,
  operationTitle,
  ValueSummary,
} from "./proposal-fields";

export function ProposalReview({
  conversation,
  onChange,
  onPreview,
  disabled,
}: {
  conversation: AssistantConversation;
  onChange: (data: AssistantConversation) => void;
  onPreview: () => void;
  disabled: boolean;
}) {
  const [selection, setSelection] = useState<{
    version: number;
    ids: string[];
  } | null>(null);
  const [draftEdit, setDraftEdit] = useState<{
    version: number;
    operation: ProposalOperation;
  } | null>(null);
  const [rejection, setRejection] = useState<{
    version: number;
    id: string;
  } | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshYears, setRefreshYears] = useState(3);
  const editor = useRef<HTMLDivElement>(null);
  const acceptance = useRef<{ signature: string; token: string } | null>(null);
  const { proposal, evaluation, receipts, revision, beforeByOperation } =
    conversation;
  const selected = selection?.version === revision ? selection.ids : [];
  const editing = draftEdit?.version === revision ? draftEdit.operation : null;
  const rejectId = rejection?.version === revision ? rejection.id : null;
  const requiresReview = draftEdit !== null && !editing;
  const receiptRecords = useMemo(
    () =>
      new Map(receipts.flatMap((receipt) => Object.entries(receipt.recordIds))),
    [receipts],
  );
  const operations = proposal?.operations ?? [];
  const titles = new Map(
    operations.map((operation) => [
      operation.id,
      operationTitle(operation, beforeByOperation?.[operation.id]),
    ]),
  );
  const savedReceipts = receipts.length > 0;
  const dependencies = new Map(
    operations.map((operation) => [operation.id, safeDependencies(operation)]),
  );
  const chosen = operations.filter(
    (operation) =>
      selected.includes(operation.id) && !receiptRecords.has(operation.id),
  );
  const operationIds = chosen.map((operation) => operation.id);
  const calculated = asObject(evaluation);
  const calculatedIds = Array.isArray(calculated.operationIds)
    ? calculated.operationIds
    : [];
  const ready = Boolean(
    proposal &&
    calculated.version === proposal.version &&
    operationIds.length > 0 &&
    calculatedIds.length === operationIds.length &&
    operationIds.every((id) => calculatedIds.includes(id)),
  );
  const missing = chosen.flatMap((operation) =>
    (dependencies.get(operation.id) ?? [])
      .filter((id) => !selected.includes(id) && !receiptRecords.has(id))
      .map(
        (id) =>
          `Select ${titles.get(id) ?? "the required draft"} to include ${titles.get(operation.id)}.`,
      ),
  );
  const rejected = new Set(rejectId ? [rejectId] : []);
  for (let size = -1; size !== rejected.size;) {
    size = rejected.size;
    operations
      .filter((operation) =>
        dependencies.get(operation.id)?.some((id) => rejected.has(id)),
      )
      .forEach((operation) => rejected.add(operation.id));
  }
  const grouped = Object.entries(operationNames).flatMap(([kind, label]) => {
    const rows = operations.filter((operation) => operation.kind === kind);
    return rows.length ? [{ kind, label, rows }] : [];
  });
  const path = `/${encodeURIComponent(conversation.id)}`;

  const editingId = editing?.id;
  useEffect(() => {
    if (editingId)
      editor.current
        ?.querySelector<HTMLElement>("input,textarea,select")
        ?.focus();
  }, [editingId]);

  function select(id: string, checked: boolean) {
    setAccepting(false);
    setSelection({
      version: revision,
      ids: checked ? [...selected, id] : selected.filter((item) => item !== id),
    });
  }

  function setEditing(operation: ProposalOperation | null) {
    setDraftEdit(operation ? { version: revision, operation } : null);
  }

  function setRejectId(id: string | null) {
    setRejection(id ? { version: revision, id } : null);
  }

  async function saveDraft(next: ProposalOperation[], message: string) {
    if (!proposal || disabled || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await assistantRequest<AssistantConversation>(
        path,
        jsonRequest("PATCH", {
          revision,
          proposal: { version: revision + 1, operations: next },
        }),
      );
      onChange(data);
      setEditing(null);
      setRejectId(null);
      setNotice(message);
      if (data.validationError) setError(data.validationError);
    } catch (cause) {
      setError(errorMessage(cause, "Draft changes could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function preview() {
    if (
      !proposal ||
      busy ||
      disabled ||
      !operationIds.length ||
      missing.length ||
      editing
    )
      return;
    setBusy(true);
    setPreviewing(true);
    setError("");
    setNotice("");
    setAccepting(false);
    try {
      const data = await assistantRequest<AssistantConversation>(
        `${path}/preview`,
        jsonRequest("POST", { version: proposal.version, operationIds }),
      );
      setSelection({ version: data.revision, ids: operationIds });
      onChange(data);
      onPreview();
    } catch (cause) {
      setError(
        errorMessage(cause, "The selected changes could not be calculated."),
      );
    } finally {
      setBusy(false);
      setPreviewing(false);
    }
  }

  async function refreshPlanning() {
    if (!proposal || disabled || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setAccepting(false);
    try {
      const data = await assistantRequest<AssistantConversation>(
        `${path}/refresh`,
        jsonRequest("POST", {
          version: proposal.version,
          horizonYears: refreshYears,
        }),
      );
      setSelection(null);
      setDraftEdit(null);
      setRejection(null);
      onChange(data);
      onPreview();
      setNotice(
        "Draft scenarios recalculated using the current methodology and workforce planning boundary. Prior versions and all other proposals are retained; no business records were accepted. Existing narrative text is unchanged—review any old calendar caveats against the new results.",
      );
    } catch (cause) {
      setError(errorMessage(cause, "Draft scenarios could not be refreshed."));
    } finally {
      setBusy(false);
    }
  }

  async function accept() {
    if (
      !proposal ||
      busy ||
      disabled ||
      !ready ||
      missing.length ||
      !chosen.length
    )
      return;
    const signature = JSON.stringify([proposal.version, operationIds]);
    const token =
      acceptance.current?.signature === signature
        ? acceptance.current.token
        : crypto.randomUUID();
    acceptance.current = { signature, token };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { receipt } = await assistantRequest<{ receipt: AssistantReceipt }>(
        `${path}/accept`,
        jsonRequest("POST", {
          version: proposal.version,
          operationIds,
          idempotencyKey: token,
        }),
      );
      setSelection(null);
      setAccepting(false);
      setNotice(
        `${receipt.operationIds.length} ${receipt.operationIds.length === 1 ? "record" : "records"} saved`,
      );
      onChange({ ...conversation, receipts: [...receipts, receipt] });
      onChange(await assistantRequest<AssistantConversation>(path));
    } catch (cause) {
      setError(errorMessage(cause, "Selected records could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  if (!operations.length && !savedReceipts)
    return (
      <EmptyState
        title="No draft changes"
        description="Ask the assistant to prepare changes for you to review."
      />
    );
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-section">Draft changes</h2>
          <p className="mt-0.5 text-dense text-muted-foreground">
            Review the changes and select the records you want to save.
          </p>
        </div>
        {proposal && (
          <Badge className="shrink-0">Version {proposal.version}</Badge>
        )}
      </div>
      {notice && (
        <p
          role="status"
          className="flex items-center gap-1.5 text-dense text-positive"
        >
          <Check size={16} aria-hidden="true" />
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-md bg-critical-subtle px-3 py-2 text-dense"
        >
          {error}
        </p>
      )}
      {requiresReview && (
        <InlineNotice tone="caution">
          The draft changed while you were editing. Review the current version
          before editing or accepting.
        </InlineNotice>
      )}
      {operations.some((o) => o.kind === "scenario" && o.recordId === null) && (
        <div className="space-y-2 border-b pb-3">
          <p className="text-dense text-muted-foreground">
            Deliberately refresh unsaved draft scenarios to the current
            methodology and configured workforce planning boundary. Saved
            scenarios and proposal content stay intact.
          </p>
          <div className="flex items-end gap-2">
            <label className="text-meta">
              Planning years
              <select
                className="form-input ml-2"
                value={refreshYears}
                disabled={disabled || busy}
                onChange={(e) => setRefreshYears(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled || busy || Boolean(editing)}
              onClick={() => void refreshPlanning()}
            >
              Refresh draft planning settings
            </Button>
          </div>
        </div>
      )}
      {missing.length > 0 && (
        <InlineNotice tone="caution">
          <ul className="space-y-0.5">
            {missing.map((message, index) => (
              <li key={index}>{message}</li>
            ))}
          </ul>
        </InlineNotice>
      )}
      {grouped.map(({ kind, label, rows }) => (
        <section key={kind} aria-label={label}>
          <h3 className="border-b pb-1.5 text-meta font-semibold text-muted-foreground">
            {label} <span className="tabular">· {rows.length}</span>
          </h3>
          <ul className="divide-y">
            {rows.map((operation) => {
              const title =
                titles.get(operation.id) ?? operationTitle(operation);
              const acceptedId = receiptRecords.get(operation.id);
              const editingCurrent = editing?.id === operation.id;
              const before = beforeByOperation?.[operation.id];
              const requires = dependencies.get(operation.id) ?? [];
              const extra = asObject(operation);
              const values = {
                ...operation.values,
                ...(extra.teamEfforts
                  ? { teamEfforts: extra.teamEfforts }
                  : {}),
                ...(extra.workBreakdown
                  ? { workBreakdown: extra.workBreakdown }
                  : {}),
              };
              return (
                <li key={operation.id} className="space-y-2 py-2.5">
                  <div className="flex items-start gap-2">
                    {acceptedId ? (
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-positive"
                        aria-label="Saved"
                      />
                    ) : (
                      <input
                        className="mt-1 shrink-0"
                        type="checkbox"
                        aria-label={`Select ${title}`}
                        checked={selected.includes(operation.id)}
                        disabled={disabled || busy}
                        onChange={(event) =>
                          select(operation.id, event.target.checked)
                        }
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-dense font-medium wrap-anywhere">
                        {title}
                      </p>
                      <p className="text-meta text-muted-foreground">
                        {acceptedId
                          ? "Saved record"
                          : operation.recordId
                            ? "Update existing record"
                            : "Create record"}
                        {requires.length > 0 &&
                          ` · ${requires.length} prerequisite${requires.length === 1 ? "" : "s"}`}
                      </p>
                      {acceptedId || operation.recordId ? (
                        <NativeRecordLink
                          kind={operation.kind}
                          id={acceptedId ?? operation.recordId!}
                          title={title}
                        >
                          Open record
                        </NativeRecordLink>
                      ) : null}
                    </div>
                    {!acceptedId && (
                      <Button
                        aria-label={`Edit ${title}`}
                        size="icon-sm"
                        variant="ghost"
                        disabled={disabled || busy}
                        onClick={() => {
                          setEditing(operation);
                          setAccepting(false);
                          setRejectId(null);
                        }}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </div>
                  {editingCurrent ? (
                    <div
                      ref={editor}
                      className="space-y-3 rounded-md border bg-background px-3 py-3 text-dense"
                    >
                      <form
                        className="space-y-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void saveDraft(
                            operations.map((item) =>
                              item.id === operation.id ? editing : item,
                            ),
                            "Draft updated",
                          );
                        }}
                      >
                        <p className="font-medium">Edit draft fields</p>
                        {Object.entries(editing.values).map(([key, value]) => (
                          <FieldEditor
                            kind={operation.kind}
                            key={key}
                            name={key}
                            value={value}
                            operations={operations.filter(
                              (item) => item.id !== operation.id,
                            )}
                            onChange={(next) =>
                              setEditing({
                                ...editing,
                                values: { ...editing.values, [key]: next },
                              })
                            }
                          />
                        ))}
                        {(["teamEfforts", "workBreakdown"] as const)
                          .filter((key) => editing[key])
                          .map((key) => (
                            <FieldEditor
                              kind={operation.kind}
                              key={key}
                              name={key}
                              value={editing[key]}
                              operations={operations.filter(
                                (item) => item.id !== operation.id,
                              )}
                              onChange={(next) =>
                                setEditing({
                                  ...editing,
                                  [key]:
                                    key === "workBreakdown" &&
                                    Array.isArray(next) &&
                                    !next.length
                                      ? undefined
                                      : next,
                                })
                              }
                            />
                          ))}
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="submit"
                            size="sm"
                            disabled={disabled || busy}
                          >
                            {busy ? "Saving…" : "Save draft edits"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => setEditing(null)}
                          >
                            Cancel edit
                          </Button>
                        </div>
                      </form>
                    </div>
                  ) : (
                    <details className="group ml-6 text-dense">
                      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-link [&::-webkit-details-marker]:hidden">
                        <ChevronRight
                          aria-hidden="true"
                          className="size-3.5 group-open:rotate-90"
                        />
                        Review fields
                      </summary>
                      <dl className="my-2 space-y-2 wrap-anywhere">
                        {Object.entries(values).map(([key, value]) => (
                          <div
                            key={key}
                            className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2"
                          >
                            <dt className="text-meta text-muted-foreground">
                              {fieldLabel(key)}
                            </dt>
                            <dd className="min-w-0">
                              {operation.recordId &&
                                before &&
                                Object.hasOwn(before, key) && (
                                  <div className="mb-1 text-meta text-muted-foreground">
                                    <span className="font-medium">Current</span>{" "}
                                    <ValueSummary
                                      value={before[key]}
                                      titles={titles}
                                    />
                                  </div>
                                )}
                              {operation.recordId &&
                                before &&
                                Object.hasOwn(before, key) && (
                                  <div className="text-meta font-medium text-muted-foreground">
                                    Proposed
                                  </div>
                                )}
                              <ValueSummary value={value} titles={titles} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                      {requires.length > 0 && (
                        <p className="my-2 text-meta text-muted-foreground">
                          Requires{" "}
                          {requires
                            .map((id) => titles.get(id) ?? id)
                            .join(", ")}
                        </p>
                      )}
                      {!acceptedId && rejectId !== operation.id && (
                        <Button
                          size="xs"
                          variant="destructive"
                          disabled={disabled || busy}
                          onClick={() => {
                            setRejectId(operation.id);
                            setAccepting(false);
                          }}
                        >
                          Reject draft
                        </Button>
                      )}
                    </details>
                  )}
                  {rejectId === operation.id && (
                    <div className="ml-6 space-y-2">
                      <InlineNotice tone="caution">
                        Remove {title} from this proposal?
                        {rejected.size > 1 &&
                          ` This also removes ${[...rejected]
                            .filter((id) => id !== rejectId)
                            .map((id) => titles.get(id) ?? id)
                            .join(", ")} because they depend on it.`}
                      </InlineNotice>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={disabled || busy}
                          onClick={() =>
                            void saveDraft(
                              operations.filter(
                                (item) => !rejected.has(item.id),
                              ),
                              "Draft rejected",
                            )
                          }
                        >
                          Confirm rejection
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => setRejectId(null)}
                        >
                          Keep draft
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {operations.some((operation) => !receiptRecords.has(operation.id)) && (
        <div className="space-y-2 border-t pt-3">
          {chosen.length > 0 && !ready && !missing.length && (
            <p className="text-meta text-muted-foreground">
              Review the calculated effects of this selection before accepting.
            </p>
          )}
          {accepting && (
            <InlineNotice>
              Save {chosen.length} selected{" "}
              {chosen.length === 1 ? "record" : "records"} to the live program.
              Funding approvals and date commitments follow their existing
              workflows.
            </InlineNotice>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {accepting ? (
              <>
                <Button
                  size="sm"
                  disabled={disabled || busy || missing.length > 0 || !ready}
                  onClick={() => void accept()}
                >
                  {busy ? "Saving…" : "Confirm and save records"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setAccepting(false)}
                >
                  Cancel acceptance
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant={ready ? "outline" : "default"}
                  disabled={
                    disabled ||
                    busy ||
                    !chosen.length ||
                    missing.length > 0 ||
                    Boolean(editing)
                  }
                  onClick={() => void preview()}
                >
                  {previewing ? "Calculating…" : "Review selected effects"}
                </Button>
                <Button
                  size="sm"
                  variant={ready ? "default" : "outline"}
                  disabled={
                    disabled ||
                    busy ||
                    missing.length > 0 ||
                    !chosen.length ||
                    !ready ||
                    Boolean(editing)
                  }
                  onClick={() => setAccepting(true)}
                >
                  Accept {chosen.length} selected
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {savedReceipts && (
        <section className="space-y-2 border-t pt-3">
          <h3 className="text-dense font-semibold">Saved changes</h3>
          {receipts.map((receipt, index) => (
            <div key={index} className="text-dense text-muted-foreground">
              <p>
                {receipt.operationIds.length} saved from draft version{" "}
                {receipt.version}
              </p>
              <ul className="mt-1 space-y-1">
                {receipt.operationIds.map((id) => {
                  const operation = receipt.operations?.find(
                    (item) => item.id === id,
                  );
                  const recordId = receipt.recordIds[id];
                  if (!operation || !recordId) return null;
                  const title = operationTitle(operation);
                  return (
                    <li key={id}>
                      <NativeRecordLink
                        kind={operation.kind}
                        id={recordId}
                        title={title}
                      >
                        {title}
                      </NativeRecordLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function safeDependencies(operation: ProposalOperation) {
  try {
    return proposalDependencies(operation);
  } catch {
    return operation.dependsOn;
  }
}
