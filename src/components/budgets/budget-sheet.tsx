"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { useState } from "react";
import {
  accountOf,
  blankLine,
  lineCents,
  parseCell,
  readCell,
  sectionColumns,
  writeCell,
  type CellKind,
  type Section,
} from "@/lib/domain/budget-planner";
import type {
  BudgetAccount,
  BudgetLine,
  BudgetPlan,
} from "@/lib/domain/budgets";
import type { BudgetStoreHandle } from "./budget-store";
import { BudgetTable, Cell, type TableColumn } from "./budget-table";

export type Toast = (message: string, undo?: () => void) => void;
export const sumCents = (lines: BudgetLine[]) =>
  lines.reduce((a, l) => a + lineCents(l), 0);
export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
/** Planning totals read in whole dollars; the amounts themselves keep their cents. */
export const dollars = (cents: number, currency: string) =>
  money(Math.round(cents / 100) * 100, currency);
export const tone = (cents: number) =>
  cents > 0 ? "up" : cents < 0 ? "dn" : "";
export const signed = (cents: number, currency: string) =>
  Math.abs(cents) >= 50
    ? `${cents > 0 ? "+" : "−"}${dollars(Math.abs(cents), currency)}`
    : "–";

// The same right-hand columns on every tab, so amounts stay put between them.
const amounts = (plan: BudgetPlan, prior?: BudgetPlan): TableColumn[] => [
  {
    key: "now",
    label: plan.label,
    width: 100,
    shared: true,
    numeric: true,
    accent: true,
  },
  {
    key: "prior",
    label: prior?.label ?? "Prior year",
    width: 92,
    shared: true,
    numeric: true,
  },
  { key: "change", label: "Change", width: 112, shared: true, numeric: true },
];

export function Overview({
  plan,
  prior,
  accounts,
  lines,
  previous,
  onOpen,
}: {
  plan: BudgetPlan;
  prior?: BudgetPlan;
  accounts: BudgetAccount[];
  lines: BudgetLine[];
  previous: BudgetLine[];
  onOpen: (section: Section) => void;
}) {
  const $ = (c: number) => dollars(c, plan.currency);
  const rows = accounts
    .map((account) => ({
      account,
      now: sumCents(lines.filter((l) => accountOf(l) === account.id)),
      was: sumCents(previous.filter((l) => accountOf(l) === account.id)),
    }))
    .filter((r) => r.account.active || r.now || r.was)
    .sort((a, b) => b.now - a.now);
  const most = Math.max(1, ...rows.flatMap((r) => [r.now, r.was]));
  const now = sumCents(lines),
    was = sumCents(previous);
  const columns: TableColumn[] = [
    { label: "Name", width: 576, flex: 7 },
    { label: "Account", width: 90 },
    ...amounts(plan, prior).map((c) => ({ ...c, key: undefined })),
    { label: "", width: 156, flex: 3 },
  ];
  return (
    <>
      <div className="sh">
        <h2>By account</h2>
        <span className="sp" />
        {prior && (
          <span className="key">
            Grey bar {prior.label}, teal bar {plan.label}
          </span>
        )}
      </div>
      <BudgetTable id="overview" columns={columns}>
        <tbody className="pick">
          {rows.map(({ account, now, was }) => (
            <tr
              key={account.id}
              onClick={() => onOpen(account.worksheet as Section)}
            >
              <td className="r">
                <button type="button" className="lk">
                  {account.name}
                </button>
              </td>
              <td className="r">
                <span className="code">{account.code}</span>
              </td>
              <td className="r n tot now">{$(now)}</td>
              <td className="r n old">{prior ? $(was) : "–"}</td>
              <td className={`r n ${prior ? tone(now - was) : ""}`}>
                {prior ? signed(now - was, plan.currency) : "–"}
              </td>
              <td className="bars" aria-hidden="true">
                <i style={{ width: `${(was / most) * 100}%` }} />
                <i style={{ width: `${(now / most) * 100}%` }} />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>Total</td>
            <td className="n">{$(now)}</td>
            <td className="n">{prior ? $(was) : "–"}</td>
            <td className={`n ${prior ? tone(now - was) : ""}`}>
              {prior ? signed(now - was, plan.currency) : "–"}
            </td>
            <td />
          </tr>
        </tfoot>
      </BudgetTable>
    </>
  );
}

type SheetCell = {
  key: string;
  label: string;
  kind: CellKind;
  placeholder?: string;
  options?: string[];
};

export function SectionSheet({
  section,
  plan,
  accounts,
  lines,
  previous,
  canEdit,
  store,
  toast,
}: {
  section: Section;
  plan: BudgetPlan;
  accounts: BudgetAccount[];
  lines: BudgetLine[];
  previous: BudgetLine[];
  canEdit: boolean;
  store: BudgetStoreHandle;
  toast: Toast;
}) {
  // The waiting row already owns the id it will be saved with, so focus stays put.
  const [blank, setBlank] = useState(() => crypto.randomUUID() as string);
  const $ = (c: number) => dollars(c, plan.currency);
  const rows = lines
    .filter((l) => l.worksheet === section)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const before = previous.filter((l) => l.worksheet === section);
  const order = Math.max(0, ...lines.map((l) => l.sortOrder + 1));
  const standard = accounts.filter((a) => a.worksheet === section && a.active);
  const used = accounts.filter(
    (a) =>
      standard.includes(a) ||
      [...rows, ...before].some((l) => accountOf(l) === a.id),
  );
  const specs = sectionColumns[section];
  const priced = section === "Software and SaaS";
  const columns: TableColumn[] = [
    ...specs.map((c, i) => ({
      key: c.key,
      label: c.label,
      numeric: c.kind === "count" || c.kind === "money",
      width: i === 0 ? 190 : (c.width ?? 476 / (specs.length - 1)),
      flex: i === 0 ? 3 : 4 / (specs.length - 1),
    })),
    // Category tabs show this year's amount only; the Overview compares years.
    ...amounts(plan).slice(0, 1),
    { key: "notes", label: "Notes", width: 120, shared: true, flex: 3 },
    { label: "", width: 36 },
  ];
  const amount: SheetCell = {
    key: "requested",
    label: `${plan.label} amount`,
    kind: "money",
  };
  const notes: SheetCell = { key: "notes", label: "Notes", kind: "long" };
  // Reading order, for rows pasted from a spreadsheet.
  const order_ = [...specs, ...(priced ? [amount] : []), notes];

  function fresh(id: string, sortOrder: number) {
    return blankLine(
      plan.id,
      section,
      (standard[0] ?? accounts[0]).id,
      id,
      sortOrder,
    );
  }
  function convert(c: SheetCell, input: string) {
    if (c.kind === "account")
      return standard.find((a) => a.code === input.trim())?.id;
    if (c.kind === "choice")
      return c.options!.find(
        (o) => o.toLowerCase() === input.trim().toLowerCase(),
      );
    return parseCell(c.kind, input);
  }
  function paste(start: string, pasted: string[][]) {
    const from = order_.findIndex((c) => c.key === start);
    const added = pasted.flatMap((values, r) => {
      let line = fresh(crypto.randomUUID(), order + r);
      let changed = false;
      values.forEach((input, i) => {
        const c = order_[from + i];
        const value = c && input.trim() ? convert(c, input) : undefined;
        const next = value === undefined ? null : writeCell(line, c.key, value);
        if (next) {
          line = next;
          changed = true;
        }
      });
      return changed ? [line] : [];
    });
    added.forEach(store.saveLine);
    toast(`Added ${added.length} item${added.length === 1 ? "" : "s"}`, () =>
      added.forEach((l) => store.removeLine(l.id)),
    );
  }
  function cell(line: BudgetLine, c: SheetCell) {
    const isNew = line.id === blank;
    const value = readCell(line, c.key);
    const unset = isNew && c.kind !== "account" && c.kind !== "choice";
    const account = accounts.find((a) => a.id === value);
    const options =
      c.kind === "account"
        ? [
            ...standard,
            ...(account && !standard.includes(account) ? [account] : []),
          ].map((a) => ({ value: a.id, label: a.code }))
        : c.options?.map((o) => ({ value: o, label: o }));
    return (
      <Cell
        kind={c.kind}
        col={c.key}
        label={
          isNew
            ? `New item: ${c.label}`
            : `${readCell(line, "name")}: ${c.label}`
        }
        value={unset ? null : value}
        display={
          unset || value === null
            ? ""
            : c.kind === "money"
              ? money(Number(value), plan.currency)
              : String(value)
        }
        placeholder={isNew && c.placeholder ? `+ ${c.placeholder}` : undefined}
        options={options}
        disabled={!canEdit}
        onInvalid={() => toast("Use a number, such as 4500 or 12*375")}
        onPasteRows={isNew ? (r) => paste(c.key, r) : undefined}
        onCommit={(v) => {
          const next = writeCell(line, c.key, v);
          if (!next) {
            if (v) toast("Keep the name under 150 characters");
            return;
          }
          if (isNew) setBlank(crypto.randomUUID());
          store.saveLine(next);
        }}
      />
    );
  }
  function remove(line: BudgetLine) {
    store.removeLine(line.id);
    toast(`Removed ${readCell(line, "name")}`, () => store.saveLine(line));
  }
  const shown =
    canEdit && !rows.some((l) => l.id === blank)
      ? [...rows, fresh(blank, order)]
      : rows;
  const now = sumCents(rows);
  return (
    <>
      <div className="sh">
        <h2>{section}</h2>
        {used.map((a) => (
          <span key={a.id} className="acct">
            <span className="code">{a.code}</span> {a.name}
          </span>
        ))}
      </div>
      <BudgetTable id={section} columns={columns} frozen>
        <tbody>
          {shown.map((line) => {
            const isNew = line.id === blank && !rows.includes(line);
            return (
              <tr key={line.id} className={isNew ? "new" : undefined}>
                {specs.map((c) => (
                  <td key={c.key}>
                    {cell(line, c)}
                    {c === specs[0] &&
                      !isNew &&
                      [
                        ...new Set([
                          ...(line.initiativeId ? [line.initiativeId] : []),
                          ...line.improvementIds,
                        ]),
                      ].map((id, n) => (
                        <InitiativeLink
                          key={id}
                          id={id}
                          className="block px-2 text-left text-meta text-link hover:underline"
                        >
                          {line.initiativeId === id
                            ? "Initiative details"
                            : `Supporting initiative ${n + 1}`}
                        </InitiativeLink>
                      ))}
                  </td>
                ))}
                {priced ? (
                  <td className="now">{cell(line, amount)}</td>
                ) : (
                  <td className="r n tot now">
                    {isNew
                      ? ""
                      : line.requested === null
                        ? "–"
                        : $(lineCents(line))}
                  </td>
                )}
                <td>{cell(line, notes)}</td>
                <td>
                  {!isNew && canEdit && (
                    <button
                      type="button"
                      className="x"
                      aria-label={`Remove ${readCell(line, "name")}`}
                      onClick={() => remove(line)}
                    >
                      ×
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={specs.length}>Total</td>
            <td className="n">{$(now)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </BudgetTable>
    </>
  );
}
