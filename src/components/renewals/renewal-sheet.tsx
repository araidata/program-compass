"use client";

import { Fragment, useMemo, useState, useSyncExternalStore } from "react";
import {
  datePatch,
  daysUntil,
  progressFlags,
  progressLabels,
  readDate,
  readMoney,
  shortDate,
  type ProgressFlag,
  type RenewalValues,
} from "@/lib/domain/renewal-tracker";
import { usd, usdExact } from "./renewal-parts";
import { alertLabel, alertMessage, type Row } from "./renewal-view";
import { renewalBalance } from "@/lib/domain/renewal-savings";

const months =
  "January February March April May June July August September October November December".split(
    " ",
  );
const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
/** A stable hue per vendor, so the same vendor reads the same everywhere. */
export const vendorHue = (vendor: string) =>
  [...vendor.toLowerCase()].reduce(
    (h, ch) => (h * 31 + ch.charCodeAt(0)) % 360,
    7,
  );
export function VendorMark({
  vendor,
  size = 24,
}: {
  vendor: string;
  size?: number;
}) {
  return (
    <span
      className="mark"
      aria-hidden
      style={{
        width: size,
        height: size,
        background: `oklch(0.55 0.13 ${vendorHue(vendor || "?")})`,
      }}
    >
      {initials(vendor || "?")}
    </span>
  );
}

/** Up/Down and Enter move to the same column in the next row, as in a spreadsheet. */
function moveRow(el: HTMLElement, step: number) {
  const all = [
    ...document.querySelectorAll<HTMLElement>(
      `.rn-sheet [data-field="${el.dataset.field}"]`,
    ),
  ];
  const next = all[all.indexOf(el) + step];
  if (next) next.focus();
  else el.blur();
}
function cellKeys(e: React.KeyboardEvent<HTMLInputElement>, reset: string) {
  const el = e.currentTarget;
  if (e.key === "Enter") {
    e.preventDefault();
    moveRow(el, e.shiftKey ? -1 : 1);
  } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    moveRow(el, e.key === "ArrowDown" ? 1 : -1);
  } else if (e.key === "Escape") {
    el.value = reset;
    el.blur();
  }
}

type CellProps = {
  field: string;
  label: string;
  value: string;
  disabled: boolean;
  placeholder?: string;
  className?: string;
  /** Returns false when the text is not acceptable; the cell then reverts. */
  onSave: (text: string) => boolean | void;
};
function Cell({
  field,
  label,
  value,
  disabled,
  placeholder,
  className,
  onSave,
}: CellProps) {
  return (
    <input
      key={`${field}:${value}`}
      className={`cell ${className ?? ""}`}
      data-field={field}
      aria-label={label}
      defaultValue={value}
      placeholder={placeholder}
      readOnly={disabled}
      title={className?.includes("date") ? value : undefined}
      autoComplete="off"
      onFocus={(e) => !disabled && e.currentTarget.select()}
      onKeyDown={(e) => cellKeys(e, value)}
      onBlur={(e) => {
        const text = e.currentTarget.value.trim();
        if (disabled || text === value) return;
        if (onSave(text) === false) e.currentTarget.value = value;
      }}
    />
  );
}

export function YesNo({
  value,
  label,
  disabled,
  field,
  onChange,
}: {
  value: boolean;
  label: string;
  disabled: boolean;
  field?: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <select
      className={`yn ${value ? "y" : "n"}`}
      aria-label={label}
      data-field={field}
      value={value ? "Y" : "N"}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === "Y")}
    >
      <option value="Y">Yes</option>
      <option value="N">No</option>
    </select>
  );
}

export type SheetActions = {
  save: (id: string, patch: Partial<RenewalValues>) => void;
  open: (id: string, tab?: "overview" | "comments" | "history") => void;
  comment: (id: string, anchor: HTMLElement) => void;
  renew: (row: Row) => void;
  reopen: (row: Row) => void;
  problem: (text: string) => void;
};

type Column = {
  key: string;
  /** Default width in px; null shares the remaining space. */
  width: number | null;
  min: number;
  className?: string;
  head: (year: number) => React.ReactNode;
  sort?: SheetSort["by"];
};
export type SheetSort = { by: "date" | "vendor"; dir: 1 | -1 };
const sub = (a: string, b: string) => (
  <>
    {a}
    <small>{b}</small>
  </>
);
const columns: Column[] = [
  { key: "vendor", width: 150, min: 90, sort: "vendor", head: () => "Vendor" },
  { key: "product", width: null, min: 90, head: () => "Product" },
  { key: "start", width: 90, min: 70, head: () => sub("Service", "Start") },
  {
    key: "date",
    width: 90,
    min: 70,
    sort: "date",
    head: () => sub("Renewal", "Date"),
  },
  { key: "days", width: 104, min: 70, head: () => sub("Days", "Remaining") },
  {
    key: "prev",
    width: 124,
    min: 80,
    className: "r",
    head: (y) => sub(`FY${y - 1}`, "Invoiced"),
  },
  {
    key: "bud",
    width: 124,
    min: 84,
    className: "r",
    head: (y) => sub(`FY${y}`, "Budgeted"),
  },
  {
    key: "inv",
    width: 148,
    min: 90,
    className: "r",
    head: (y) => sub(`FY${y}`, "Invoiced"),
  },
  {
    key: "bal",
    width: 132,
    min: 90,
    className: "r",
    head: () => sub("Balance", "Budget − invoiced"),
  },
  { key: "qreq", width: 66, min: 58, head: () => sub("Quote", "Requested") },
  { key: "qrec", width: 66, min: 58, head: () => sub("Quote", "Received") },
  { key: "review", width: 66, min: 58, head: () => sub("Finalized", "Review") },
  { key: "req", width: 66, min: 58, head: () => sub("Req", "Requested") },
  { key: "comments", width: null, min: 100, head: () => "Comments" },
  {
    key: "act",
    width: 84,
    min: 70,
    head: () => <span className="sr-only">Renewal</span>,
  },
];
const FLEX_MIN = 120;
const widthKey = "renewals.columns";
const widthEvent = "rn-columns";
const columnLabel = (c: Column) =>
  ({
    prev: "previous year invoiced",
    inv: "invoiced",
    bud: "budgeted",
    bal: "balance",
    qreq: "quote requested",
    qrec: "quote received",
    review: "finalized review",
    req: "req requested",
    act: "renewal action",
    start: "service start",
    date: "renewal date",
    days: "days remaining",
  })[c.key] ?? c.key;

/** Column widths chosen by dragging header edges; kept per browser only. */
function useColumnWidths() {
  const raw = useSyncExternalStore(
    (notify) => {
      window.addEventListener("storage", notify);
      window.addEventListener(widthEvent, notify);
      return () => {
        window.removeEventListener("storage", notify);
        window.removeEventListener(widthEvent, notify);
      };
    },
    () => localStorage.getItem(widthKey),
    () => null,
  );
  const saved = useMemo(() => {
    try {
      const v = JSON.parse(raw ?? "{}");
      return v && typeof v === "object" ? (v as Record<string, number>) : {};
    } catch {
      return {};
    }
  }, [raw]);
  const save = (next: Record<string, number>) => {
    localStorage.setItem(widthKey, JSON.stringify(next));
    window.dispatchEvent(new Event(widthEvent));
  };
  return { saved, save };
}

function SheetTable({
  year,
  sort,
  onSort,
  children,
}: {
  year: number;
  sort: SheetSort;
  onSort: (by: SheetSort["by"]) => void;
  children: React.ReactNode;
}) {
  const { saved, save } = useColumnWidths();
  const [drag, setDrag] = useState<{ key: string; width: number } | null>(null);
  const width = (c: Column) =>
    drag?.key === c.key ? drag.width : (saved[c.key] ?? c.width);
  const minTable = columns.reduce((t, c) => t + (width(c) ?? FLEX_MIN), 0);
  const set = (c: Column, w: number) => {
    const next = { ...saved, [c.key]: Math.max(c.min, Math.round(w)) };
    save(next);
  };
  const reset = (c: Column) => {
    const next = { ...saved };
    delete next[c.key];
    save(next);
  };
  const start = (c: Column, e: React.PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    const th = e.currentTarget.parentElement!;
    const from = e.clientX;
    const base = th.getBoundingClientRect().width;
    let last = base;
    const move = (ev: PointerEvent) => {
      last = Math.max(c.min, base + ev.clientX - from);
      setDrag({ key: c.key, width: last });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("rn-resizing");
      setDrag(null);
      if (Math.abs(last - base) >= 1) set(c, last);
    };
    document.body.classList.add("rn-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    <table style={{ minWidth: Math.max(1546, minTable) }}>
      <colgroup>
        {columns.map((c) => {
          const w = width(c);
          return <col key={c.key} style={w ? { width: w } : undefined} />;
        })}
      </colgroup>
      <thead
        style={{ ["--rn-min" as string]: `${Math.max(1546, minTable)}px` }}
      >
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              scope="col"
              className={c.className}
              aria-sort={
                c.sort && sort.by === c.sort
                  ? sort.dir === 1
                    ? "ascending"
                    : "descending"
                  : undefined
              }
            >
              {c.sort ? (
                <button
                  type="button"
                  className="sort"
                  onClick={() => onSort(c.sort!)}
                  title={`Sort by ${columnLabel(c)}`}
                >
                  {c.head(year)}
                  <span className="arrow" aria-hidden="true">
                    {sort.by === c.sort ? (sort.dir === 1 ? "↑" : "↓") : "↕"}
                  </span>
                </button>
              ) : (
                c.head(year)
              )}
              <span
                className="rs"
                role="separator"
                aria-orientation="vertical"
                aria-label={`Resize ${columnLabel(c)} column`}
                title="Drag to resize · double-click to reset"
                tabIndex={0}
                onPointerDown={(e) => start(c, e)}
                onDoubleClick={() => reset(c)}
                onKeyDown={(e) => {
                  const th = e.currentTarget.parentElement!;
                  const now = th.getBoundingClientRect().width;
                  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                    e.preventDefault();
                    set(c, now + (e.key === "ArrowRight" ? 12 : -12));
                  } else if (e.key === "Home" || e.key === "Escape") reset(c);
                }}
              />
            </th>
          ))}
        </tr>
      </thead>
      {children}
    </table>
  );
}

export function RenewalSheet({
  rows,
  year,
  asOf,
  currency,
  canEdit,
  fresh,
  filtered,
  draft,
  act,
  sort,
  setSort,
}: {
  rows: Row[];
  year: number;
  asOf: string;
  currency: string;
  canEdit: boolean;
  fresh: string | null;
  filtered: boolean;
  draft: React.ReactNode;
  act: SheetActions;
  sort: SheetSort;
  setSort: (sort: SheetSort) => void;
}) {
  const money = (n: string | null) => (n === null ? "" : usdExact(n, currency));
  const total = (pick: (r: Row) => string | null) =>
    rows.reduce((t, r) => t + Number(pick(r) ?? 0), 0);
  const ordered =
    sort.by === "vendor"
      ? [...rows].sort(
          (a, b) =>
            sort.dir *
            (a.c.vendor.localeCompare(b.c.vendor, undefined, {
              sensitivity: "base",
            }) ||
              a.c.productOrService.localeCompare(b.c.productOrService) ||
              a.c.renewalDate.localeCompare(b.c.renewalDate)),
        )
      : sort.dir === 1
        ? rows
        : [...rows].reverse();
  const onSort = (by: SheetSort["by"]) =>
    setSort(
      sort.by === by ? { by, dir: sort.dir === 1 ? -1 : 1 } : { by, dir: 1 },
    );
  const groups: { key: string; label: string | null; rows: Row[] }[] = [];
  if (sort.by === "vendor")
    groups.push({ key: "all", label: null, rows: ordered });
  else
    for (const r of ordered) {
      const key = r.c.renewalDate.slice(0, 7);
      const g = groups.at(-1);
      if (g?.key === key) g.rows.push(r);
      else
        groups.push({
          key,
          label: `${months[+key.slice(5) - 1]} ${key.slice(0, 4)}`,
          rows: [r],
        });
    }
  const cols = 13;
  return (
    <div
      className="rn-sheet"
      role="region"
      aria-label={`FY${year} renewals`}
      tabIndex={-1}
    >
      <SheetTable year={year} sort={sort} onSort={onSort}>
        <tbody>
          {draft}
          {groups.map((g) => {
            const done = g.rows.filter((r) => r.state === "renewed").length;
            return (
              <Fragment key={g.key}>
                {g.label && (
                  <tr className="group">
                    <td colSpan={cols}>
                      <b>{g.label}</b>
                      {g.rows.length} renewal{g.rows.length > 1 ? "s" : ""}
                      {done ? ` · ${done} renewed` : ""}
                      <span className="gt">
                        {usd(
                          g.rows.reduce(
                            (t, r) => t + Number(r.projected ?? 0),
                            0,
                          ),
                          currency,
                        )}
                      </span>
                    </td>
                  </tr>
                )}
                {g.rows.map((r) => (
                  <SheetRow
                    key={r.c.id}
                    r={r}
                    asOf={asOf}
                    year={year}
                    money={money}
                    canEdit={canEdit}
                    fresh={fresh === r.c.id}
                    act={act}
                  />
                ))}
              </Fragment>
            );
          })}
          {!rows.length && !draft && (
            <tr>
              <td colSpan={cols} className="empty">
                {filtered
                  ? "No renewals match these filters."
                  : `No renewals in FY${year} yet.`}
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>
              {rows.length} renewal{rows.length === 1 ? "" : "s"}
              {filtered ? " (filtered)" : ""}
            </td>
            <td className="r">
              {usd(
                total((r) => r.previous),
                currency,
              )}
            </td>
            <td className="r">
              {usd(
                total((r) => r.c.budgetedCost ?? null),
                currency,
              )}
            </td>
            <td className="r">
              {usd(
                total((r) => r.projected),
                currency,
              )}
              <small> projected</small>
            </td>
            <td className="r">
              <b className="bal-total">
                {usd(
                  rows.reduce((t, r) => {
                    const b = renewalBalance(r.c, asOf);
                    return t + (b?.locked ? b.cents / 100 : 0);
                  }, 0),
                  currency,
                )}
              </b>
              <small> freed</small>
            </td>
            <td colSpan={6} />
          </tr>
        </tfoot>
      </SheetTable>
    </div>
  );
}

/** Budget − invoiced: solid and locked once renewed, a dashed projection before. */
function Balance({
  cycle,
  asOf,
  money,
}: {
  cycle: Row["c"];
  asOf: string;
  money: (n: string | null) => string;
}) {
  const b = renewalBalance(cycle, asOf);
  if (!b)
    return (
      <span className="bal none">
        {cycle.budgetedCost == null ? "Set a budget" : "—"}
      </span>
    );
  const text = `${b.cents > 0 ? "+" : b.cents < 0 ? "−" : ""}${money(
    (Math.abs(b.cents) / 100).toFixed(2),
  )}`;
  return b.locked ? (
    <span
      className={`bal ${b.cents > 0 ? "pos" : b.cents < 0 ? "neg" : "zero"}`}
      title={
        b.dropped
          ? "Not renewed: the whole budget is available to spend"
          : b.cents >= 0
            ? "Locked when renewed: available to spend"
            : "Locked when renewed: over budget"
      }
    >
      {text}
    </span>
  ) : (
    <span
      className={`bal proj ${b.cents < 0 ? "neg" : ""}`}
      title="Projected from the expected amount until renewed"
    >
      {text}
    </span>
  );
}

function SheetRow({
  r,
  asOf,
  year,
  money,
  canEdit,
  fresh,
  act,
}: {
  r: Row;
  asOf: string;
  year: number;
  money: (n: string | null) => string;
  canEdit: boolean;
  fresh: boolean;
  act: SheetActions;
}) {
  const { c } = r;
  const name = c.vendor || c.productOrService;
  const days = daysUntil(c.renewalDate, asOf);
  const save = (patch: Partial<RenewalValues>) => act.save(c.id, patch);
  const latest = r.comments.at(-1);
  const change =
    c.confirmedCost !== null && r.previous !== null && Number(r.previous)
      ? (Number(c.confirmedCost) - Number(r.previous)) / Number(r.previous)
      : null;
  const stage =
    r.state === "renewed" ? 4 : progressFlags.filter((k) => c[k]).length;
  return (
    <tr
      className={`row st-${r.state} ${fresh ? "fresh" : ""}`}
      data-renewal={c.id}
      style={{ "--stage": `var(--stage${stage})` } as React.CSSProperties}
    >
      <td>
        <div className="vendor">
          <VendorMark vendor={c.vendor} />
          <Cell
            field="vendor"
            label={`Vendor for ${c.productOrService}`}
            value={c.vendor}
            disabled={!canEdit}
            className="strong"
            onSave={(v) => save({ vendor: v })}
          />
          <button
            type="button"
            className="open"
            onClick={() => act.open(c.id)}
            aria-label={`Open ${name} details`}
          >
            Open
          </button>
        </div>
      </td>
      <td>
        <Cell
          field="product"
          label={`Product for ${name}`}
          value={c.productOrService}
          disabled={!canEdit}
          onSave={(v) => (v ? save({ productOrService: v }) : false)}
        />
      </td>
      <td>
        <Cell
          field="serviceStart"
          label={`Service start for ${name}`}
          value={shortDate(c.serviceStart)}
          disabled={!canEdit}
          className="date"
          onSave={(v) => {
            const d = readDate(v);
            if (!d || d > c.serviceEnd) {
              act.problem(
                "Enter a service start such as 10/1/26, before the service end.",
              );
              return false;
            }
            save({ serviceStart: d });
          }}
        />
      </td>
      <td>
        <Cell
          field="renewalDate"
          label={`Renewal date for ${name}`}
          value={shortDate(c.renewalDate)}
          disabled={!canEdit}
          className="date"
          onSave={(v) => {
            const d = readDate(v);
            if (!d) {
              act.problem("Enter a renewal date such as 12/20/26.");
              return false;
            }
            save(r.next ? { renewalDate: d } : datePatch(c, d));
          }}
        />
      </td>
      <td>
        {r.state === "renewed" ? (
          <span className="days done">✓ Renewed</span>
        ) : r.state === "ending" ? (
          <span className="days far">Not renewing</span>
        ) : (
          <span
            className={`days ${days < 0 ? "bad" : days <= 30 ? "warn" : days <= 90 ? "soon" : "far"}`}
          >
            {days < 0
              ? `${-days}d overdue`
              : days === 0
                ? "Today"
                : `${days} days`}
          </span>
        )}
        {r.alert && !r.alert.acknowledged && (
          <span
            className={`adot m${r.alert.milestone}`}
            title={`${alertLabel(r.alert.milestone)} alert · ${alertMessage(r.alert)}`}
            role="img"
            aria-label={`${alertLabel(r.alert.milestone)} alert`}
          />
        )}
      </td>
      <td className="r">
        {r.prior ? (
          <button
            type="button"
            className="ref"
            title={`From the FY${year - 1} renewal record`}
            onClick={() => act.open(r.prior!.id)}
          >
            {r.previous === null ? "—" : money(r.previous)}
          </button>
        ) : (
          <Cell
            field="previous"
            label={`FY${year - 1} invoiced for ${name}`}
            value={money(c.currentAnnualCost)}
            disabled={!canEdit}
            className="r"
            placeholder="—"
            onSave={(v) => {
              const amount = readMoney(v);
              if (amount === undefined) return false;
              save({ currentAnnualCost: amount });
            }}
          />
        )}
      </td>
      <td className="r">
        <Cell
          field="budgeted"
          label={`FY${year} budgeted for ${name}`}
          value={money(c.budgetedCost ?? null)}
          disabled={!canEdit}
          className="r"
          placeholder={canEdit ? "Add budget" : "—"}
          onSave={(v) => {
            const amount = readMoney(v);
            if (amount === undefined) {
              act.problem("Enter an amount such as 12,500.");
              return false;
            }
            save({ budgetedCost: amount });
          }}
        />
      </td>
      <td className="r">
        <div className="inv">
          <Cell
            field="invoiced"
            label={`FY${year} invoiced for ${name}`}
            value={money(c.confirmedCost)}
            disabled={!canEdit}
            className="r"
            placeholder={r.projected === null ? "—" : money(r.projected)}
            onSave={(v) => {
              const amount = readMoney(v);
              if (amount === undefined) {
                act.problem("Enter an amount such as 12,500.");
                return false;
              }
              save({
                confirmedCost: amount,
                confirmedOn: amount === null ? null : (c.confirmedOn ?? asOf),
              });
            }}
          />
          {change !== null && Math.abs(change) >= 0.0005 && (
            <span className={`dl ${change > 0 ? "up" : "dn"}`}>
              {change > 0 ? "+" : ""}
              {(change * 100).toFixed(1)}%
            </span>
          )}
        </div>
      </td>
      <td className="r">
        <Balance cycle={c} asOf={asOf} money={money} />
      </td>
      {progressFlags.map((k: ProgressFlag) => (
        <td key={k}>
          <YesNo
            value={!!c[k]}
            field={k}
            label={`${progressLabels[k]} for ${name}`}
            disabled={!canEdit}
            onChange={(v) => save({ [k]: v })}
          />
        </td>
      ))}
      <td>
        <button
          type="button"
          className="cm"
          onClick={(e) =>
            canEdit
              ? act.comment(c.id, e.currentTarget)
              : act.open(c.id, "comments")
          }
          aria-label={`Comments for ${name}: ${r.comments.length}`}
        >
          {latest ? (
            <>
              <span className="who" title={latest.author}>
                {initials(latest.author)}
              </span>
              <span className="txt">{latest.body}</span>
              {r.comments.length > 1 && (
                <span className="n">{r.comments.length}</span>
              )}
            </>
          ) : c.notes ? (
            <span className="txt">{c.notes}</span>
          ) : (
            <span className="add">{canEdit ? "Add a comment…" : "—"}</span>
          )}
        </button>
      </td>
      <td className="act">
        {r.state === "renewed" ? (
          <button
            type="button"
            className="reopen"
            disabled={!canEdit}
            aria-label={`Reopen ${name}`}
            title={
              r.next ? `FY${year + 1} renewal exists and is kept` : undefined
            }
            onClick={() => act.reopen(r)}
          >
            Reopen
          </button>
        ) : r.state === "open" && canEdit ? (
          <button
            type="button"
            className="renew"
            aria-label={`Mark ${name} renewed`}
            onClick={() => act.renew(r)}
          >
            Renew
          </button>
        ) : null}
      </td>
    </tr>
  );
}
