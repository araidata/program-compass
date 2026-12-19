"use client";

import { useEffect, useRef, useState } from "react";
import {
  datePatch,
  daysUntil,
  progressFlags,
  progressLabels,
  readMoney,
  renewalPeriodPatch,
  type RenewalValues,
} from "@/lib/domain/renewal-tracker";
import { usd, usdExact } from "./renewal-parts";
import { VendorMark } from "./renewal-sheet";
import {
  alertLabel,
  alertMessage,
  type Activity,
  type Row,
} from "./renewal-view";

export type DrawerTab = "overview" | "comments" | "history";
export type DrawerActions = {
  save: (id: string, patch: Partial<RenewalValues>) => void;
  comment: (id: string, body: string) => Promise<boolean>;
  editComment: (commentId: string, body: string) => Promise<boolean>;
  removeHistory: (historyId: string) => Promise<boolean>;
  move: (row: Row, toYear: number) => void;
  renew: (row: Row) => void;
  reopen: (row: Row) => void;
  setStatus: (row: Row, status: "NOT_STARTED" | "RETIRED") => void;
  remove: (row: Row) => void;
  alert: (row: Row, action: "dismissed" | "snoozed") => void;
  open: (id: string, tab?: DrawerTab) => void;
  step: (offset: number) => void;
  close: () => void;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function Field({
  label,
  value,
  type = "text",
  disabled,
  help,
  placeholder,
  onSave,
}: {
  label: string;
  value: string;
  type?: "text" | "date";
  disabled: boolean;
  help?: React.ReactNode;
  placeholder?: string;
  onSave: (v: string) => boolean | void;
}) {
  return (
    <label className="f">
      <span>{label}</span>
      <input
        key={value}
        type={type}
        defaultValue={value}
        readOnly={disabled}
        placeholder={placeholder}
        onBlur={(e) => {
          const v = e.currentTarget.value.trim();
          if (disabled || v === value) return;
          if (onSave(v) === false) e.currentTarget.value = value;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {help && <small>{help}</small>}
    </label>
  );
}

export function RenewalDrawer({
  row,
  lineage,
  activity,
  tab,
  setTab,
  position,
  asOf,
  currency,
  canEdit,
  fiscalStartMonth,
  act,
}: {
  row: Row;
  /** Every fiscal year's record for this expense, oldest first. */
  lineage: Row[];
  activity: Activity[];
  tab: DrawerTab;
  setTab: (t: DrawerTab) => void;
  position: { index: number; count: number };
  asOf: string;
  currency: string;
  canEdit: boolean;
  fiscalStartMonth: number;
  act: DrawerActions;
}) {
  const { c } = row;
  const ref = useRef<HTMLElement>(null);
  const money = (n: string | null) => (n === null ? "" : usdExact(n, currency));
  const save = (patch: Partial<RenewalValues>) => act.save(c.id, patch);
  const currentYear = Number(
    renewalPeriodPatch(asOf, fiscalStartMonth).periodLabel.slice(2),
  );
  const dateYear = Number(
    renewalPeriodPatch(c.renewalDate, fiscalStartMonth).periodLabel.slice(2),
  );
  const allComments = lineage.flatMap((l) =>
    [
      ...(l.c.notes
        ? [
            {
              id: `note:${l.c.id}`,
              author: "Note",
              body: l.c.notes,
              createdAt: l.c.createdAt,
              editedAt: null,
            },
          ]
        : []),
      ...l.comments,
    ].map((x) => ({ ...x, year: l.year })),
  );
  allComments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const yearOf = new Map(lineage.map((l) => [l.c.id, l.year]));

  useEffect(() => {
    ref.current?.focus();
  }, [c.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") act.close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [act]);

  const max = Math.max(
    1,
    ...lineage.map((l) => Number(l.c.confirmedCost ?? l.projected ?? 0)),
  );
  const daysLeft = daysUntil(c.renewalDate, asOf);
  return (
    <aside
      className="drawer"
      ref={ref}
      tabIndex={-1}
      aria-label={`${c.vendor || c.productOrService} renewal details`}
    >
      <header className="dh">
        <div className="top">
          <VendorMark vendor={c.vendor} size={38} />
          <div className="ttl">
            <h2>{c.vendor || "No vendor"}</h2>
            <p>
              {c.productOrService} · FY{row.year}
            </p>
          </div>
          <div className="nav">
            <button
              type="button"
              aria-label="Previous renewal"
              disabled={position.index <= 0}
              onClick={() => act.step(-1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label="Next renewal"
              disabled={
                position.index < 0 || position.index >= position.count - 1
              }
              onClick={() => act.step(1)}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label="Close details"
              onClick={act.close}
            >
              ✕
            </button>
          </div>
        </div>
        {row.year < currentYear && (
          <p className="banner hist">
            Historical record (FY{row.year}). You can still edit it; changes are
            recorded in Change history.
          </p>
        )}
        {row.alert && !row.alert.acknowledged && (
          <p className={`banner ${row.alert.missing.length ? "warn" : "ok"}`}>
            <span className={`ms m${row.alert.milestone}`}>
              {alertLabel(row.alert.milestone)}
            </span>
            {alertMessage(row.alert)}
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => act.alert(row, "dismissed")}
                >
                  Dismiss
                </button>
                <button type="button" onClick={() => act.alert(row, "snoozed")}>
                  Snooze 1 week
                </button>
              </>
            )}
          </p>
        )}
        <div className="tabs" role="tablist">
          {(
            [
              ["overview", "Overview", null],
              ["comments", "Comments", allComments.length],
              ["history", "Change history", activity.length],
            ] as const
          ).map(([k, l, n]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
            >
              {l}
              {n !== null && <span className="c">{n}</span>}
            </button>
          ))}
        </div>
      </header>

      <div className="db">
        {tab === "overview" && (
          <>
            <section className="sec">
              <h3>
                Renewal progress
                <span>
                  {row.state === "renewed"
                    ? "Renewed"
                    : row.state === "ending"
                      ? "Not renewing"
                      : daysLeft < 0
                        ? `${-daysLeft} days overdue`
                        : `${daysLeft} days remaining`}
                </span>
              </h3>
              <div className="steps">
                {progressFlags.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`step ${c[k] ? "y" : ""}`}
                    aria-pressed={!!c[k]}
                    disabled={!canEdit}
                    onClick={() => save({ [k]: !c[k] })}
                  >
                    <span className="ck">{c[k] ? "✓" : ""}</span>
                    <span>
                      {progressLabels[k]}
                      <small>{c[k] ? "Yes" : "No"}</small>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section className="sec">
              <h3>Renewal</h3>
              <div className="fields">
                <Field
                  label="Vendor"
                  value={c.vendor}
                  disabled={!canEdit}
                  onSave={(v) => save({ vendor: v })}
                />
                <Field
                  label="Product"
                  value={c.productOrService}
                  disabled={!canEdit}
                  onSave={(v) => (v ? save({ productOrService: v }) : false)}
                />
                <Field
                  label="Service start"
                  type="date"
                  value={c.serviceStart}
                  disabled={!canEdit}
                  onSave={(v) =>
                    v && v <= c.serviceEnd ? save({ serviceStart: v }) : false
                  }
                />
                <Field
                  label="Renewal date"
                  type="date"
                  value={c.renewalDate}
                  disabled={!canEdit}
                  help={
                    dateYear !== row.year ? (
                      <>
                        This date falls in FY{dateYear}.{" "}
                        {canEdit && (
                          <button
                            type="button"
                            className="link"
                            onClick={() =>
                              save(
                                renewalPeriodPatch(
                                  c.renewalDate,
                                  fiscalStartMonth,
                                ),
                              )
                            }
                          >
                            Move to FY{dateYear}
                          </button>
                        )}
                      </>
                    ) : undefined
                  }
                  onSave={(v) =>
                    v
                      ? save(row.next ? { renewalDate: v } : datePatch(c, v))
                      : false
                  }
                />
                {row.prior ? (
                  <label className="f">
                    <span>FY{row.year - 1} invoiced</span>
                    <input readOnly value={money(row.previous) || "—"} />
                    <small>
                      From the FY{row.year - 1} record ·{" "}
                      <button
                        type="button"
                        className="link"
                        onClick={() => act.open(row.prior!.id)}
                      >
                        open
                      </button>
                    </small>
                  </label>
                ) : (
                  <Field
                    label={`FY${row.year - 1} invoiced`}
                    value={money(c.currentAnnualCost)}
                    disabled={!canEdit}
                    help={`No FY${row.year - 1} record; entered here.`}
                    onSave={(v) => {
                      const a = readMoney(v);
                      if (a === undefined) return false;
                      save({ currentAnnualCost: a });
                    }}
                  />
                )}
                <Field
                  label={`FY${row.year} invoiced`}
                  value={money(c.confirmedCost)}
                  disabled={!canEdit}
                  placeholder={
                    row.projected ? `${money(row.projected)} projected` : "—"
                  }
                  onSave={(v) => {
                    const a = readMoney(v);
                    if (a === undefined) return false;
                    save({
                      confirmedCost: a,
                      confirmedOn: a === null ? null : (c.confirmedOn ?? asOf),
                    });
                  }}
                />
                <Field
                  label="Quote amount"
                  value={money(c.quotedCost)}
                  disabled={!canEdit}
                  onSave={(v) => {
                    const a = readMoney(v);
                    if (a === undefined) return false;
                    save({ quotedCost: a });
                  }}
                />
                <Field
                  label="Budget estimate"
                  value={money(c.estimatedCost)}
                  disabled={!canEdit}
                  help="Used for projections until a quote or invoice is entered."
                  onSave={(v) => {
                    const a = readMoney(v);
                    if (a === undefined) return false;
                    save({ estimatedCost: a });
                  }}
                />
              </div>
            </section>

            <section className="sec">
              <h3>
                Procurement references
                <span>Reference only, not on the sheet</span>
              </h3>
              <div className="fields refcard">
                <Field
                  label="Reseller"
                  value={c.reseller}
                  disabled={!canEdit}
                  onSave={(v) => save({ reseller: v })}
                />
                <Field
                  label="Co-op agreement"
                  value={c.coOpAgreement}
                  disabled={!canEdit}
                  onSave={(v) => save({ coOpAgreement: v })}
                />
                <Field
                  label="Co-op contract #"
                  value={c.coOpContractNumber}
                  disabled={!canEdit}
                  onSave={(v) => save({ coOpContractNumber: v })}
                />
                <Field
                  label="Co-op expiration"
                  type="date"
                  value={c.coOpAgreementExpirationDate ?? ""}
                  disabled={!canEdit}
                  onSave={(v) =>
                    save({ coOpAgreementExpirationDate: v || null })
                  }
                />
              </div>
            </section>

            <section className="sec">
              <h3>
                Year over year<span>Select a year to open its record</span>
              </h3>
              <div className="yoy">
                {lineage.map((l) => {
                  const v = Number(l.c.confirmedCost ?? l.projected ?? 0);
                  return (
                    <button
                      key={l.c.id}
                      type="button"
                      className={`col ${l.c.id === c.id ? "cur" : ""}`}
                      aria-current={l.c.id === c.id}
                      onClick={() => act.open(l.c.id, tab)}
                    >
                      <span className="a">
                        {l.c.confirmedCost === null ? "~" : ""}
                        {usd(v, currency)}
                      </span>
                      <span
                        className={`b ${l.c.confirmedCost === null ? "ghost" : ""}`}
                        style={{ height: Math.max(4, (v / max) * 64) }}
                      />
                      <span className="y">
                        FY{l.year}
                        {l.state === "renewed" ? " ✓" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {tab === "comments" && (
          <section className="comments">
            {canEdit && (
              <Composer
                key={c.id}
                year={row.year}
                onPost={(b) => act.comment(c.id, b)}
              />
            )}
            {allComments.length ? (
              allComments.map((x, i) => (
                <div key={x.id}>
                  {(i === 0 || allComments[i - 1].year !== x.year) && (
                    <h4 className="grp">FY{x.year}</h4>
                  )}
                  <CommentItem
                    comment={x}
                    stamp={when}
                    canEdit={canEdit}
                    onSave={(body) => {
                      if (!x.id.startsWith("note:"))
                        return act.editComment(x.id, body);
                      act.save(x.id.slice(5), { notes: body });
                      return Promise.resolve(true);
                    }}
                  />
                </div>
              ))
            ) : (
              <p className="muted">No comments yet.</p>
            )}
          </section>
        )}

        {tab === "history" && (
          <section className="tl">
            {activity.length ? (
              activity.map((a, i) => (
                <div key={a.id}>
                  {(i === 0 || activity[i - 1].cycleId !== a.cycleId) && (
                    <h4 className="grp">FY{yearOf.get(a.cycleId) ?? "?"}</h4>
                  )}
                  <div className="ev">
                    <p className="meta">
                      <b>{a.author}</b> · {when(a.at)}
                      {canEdit && (
                        <HistoryRemove
                          key={a.id}
                          onRemove={() => act.removeHistory(a.id)}
                        />
                      )}
                    </p>
                    <p>{a.title}</p>
                    {a.changes.map((ch) => (
                      <p key={ch.field} className="chg">
                        {ch.field}: <s>{ch.from}</s> → <b>{ch.to}</b>
                      </p>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">No changes recorded.</p>
            )}
          </section>
        )}
      </div>

      {canEdit && (
        <footer className="dfoot">
          <button
            type="button"
            className="ghost danger"
            onClick={() => act.remove(row)}
          >
            Delete
          </button>
          {row.state === "ending" ? (
            <button
              type="button"
              className="ghost"
              onClick={() => act.setStatus(row, "NOT_STARTED")}
            >
              Resume renewing
            </button>
          ) : row.state === "open" ? (
            <button
              type="button"
              className="ghost"
              onClick={() => act.setStatus(row, "RETIRED")}
            >
              Not renewing
            </button>
          ) : null}
          <label className="moveto">
            Move to
            <select
              aria-label="Move to fiscal year"
              value=""
              onChange={(e) =>
                e.target.value && act.move(row, Number(e.target.value))
              }
            >
              <option value="">Year…</option>
              {[-3, -2, -1, 1, 2, 3].map((d) => (
                <option key={d} value={row.year + d}>
                  FY{row.year + d}
                </option>
              ))}
            </select>
          </label>
          <span className="spacer" />
          {row.state === "renewed" ? (
            <button
              type="button"
              className="btn"
              onClick={() => act.reopen(row)}
            >
              Reopen
            </button>
          ) : row.state === "open" ? (
            <button
              type="button"
              className="btn pri"
              onClick={() => act.renew(row)}
            >
              Mark renewed
            </button>
          ) : null}
        </footer>
      )}
    </aside>
  );
}

/** Removes one entry from the history shown here, after a second click to confirm. */
function HistoryRemove({ onRemove }: { onRemove: () => Promise<boolean> }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <span className="hrm">
      Remove from history?
      <button
        type="button"
        className="link danger"
        onClick={() => void onRemove()}
      >
        Remove
      </button>
      <button type="button" className="link" onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  ) : (
    <button
      type="button"
      className="hdel"
      aria-label="Remove this entry from history"
      title="Remove from history"
      onClick={() => setAsking(true)}
    >
      ✕
    </button>
  );
}

function Composer({
  year,
  onPost,
}: {
  year: number;
  onPost: (b: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const post = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await onPost(text.trim())) setText("");
    setBusy(false);
  };
  return (
    <div className="composer">
      <textarea
        aria-label={`Add a comment to FY${year}`}
        placeholder={`Add a comment to FY${year}… (Enter to post, Shift+Enter for a new line)`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void post();
          }
        }}
      />
      <button
        type="button"
        className="btn pri"
        disabled={!text.trim() || busy}
        onClick={post}
      >
        Post
      </button>
    </div>
  );
}

/** One comment; anyone who can edit renewals can correct it, and the edit is kept in history. */
export function CommentItem({
  comment: x,
  stamp,
  canEdit,
  onSave,
}: {
  comment: {
    id: string;
    author: string;
    body: string;
    createdAt: string;
    editedAt?: string | null;
  };
  stamp: (iso: string) => string;
  canEdit: boolean;
  onSave: (body: string) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const commit = async () => {
    const body = draft?.trim() ?? "";
    if (!body || busy) return;
    if (body === x.body) return setDraft(null);
    setBusy(true);
    if (await onSave(body)) setDraft(null);
    setBusy(false);
  };
  return (
    <div className="cmt">
      <span className="who">{x.author.slice(0, 1)}</span>
      <div className="cbody">
        <p className="meta">
          <b>{x.author}</b> {stamp(x.createdAt)}
          {x.editedAt && (
            <span title={`Edited ${stamp(x.editedAt)}`}> · edited</span>
          )}
          {canEdit && draft === null && (
            <button
              type="button"
              className="cedit"
              aria-label={`Edit comment from ${x.author}`}
              onClick={() => setDraft(x.body)}
            >
              Edit
            </button>
          )}
        </p>
        {draft === null ? (
          <p className="body">{x.body}</p>
        ) : (
          <div className="cform">
            <textarea
              autoFocus
              aria-label="Edit comment"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void commit();
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  setDraft(null);
                }
              }}
            />
            <div>
              <button
                type="button"
                className="btn sm pri"
                disabled={!draft.trim() || busy}
                onClick={commit}
              >
                Save
              </button>
              <button
                type="button"
                className="ghost sm"
                onClick={() => setDraft(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
