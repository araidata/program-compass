"use client";
import { useRef, useState } from "react";
import type { BudgetPlan } from "@/lib/domain/budgets";
import type {
  BudgetStoreHandle,
  StaffingKind,
  StaffingRow,
} from "./budget-store";
import type { Toast } from "./budget-sheet";
import { BudgetTable, Cell, type TableColumn } from "./budget-table";

type Field = TableColumn & {
  key: string;
  kind: "text" | "long";
  placeholder?: string;
  list?: string;
};
const fields: Record<StaffingKind, Field[]> = {
  position: [
    {
      key: "department",
      label: "Department",
      kind: "text",
      width: 210,
      placeholder: "Department",
      list: "budget-departments",
    },
    {
      key: "name",
      label: "Position name",
      kind: "text",
      width: 190,
      flex: 2,
      placeholder: "+ Add a position",
    },
    {
      key: "description",
      label: "Description",
      kind: "long",
      width: 240,
      flex: 4,
    },
    { key: "jobCode", label: "Job code", kind: "text", width: 88 },
    {
      key: "grade",
      label: "Grade",
      kind: "text",
      width: 72,
      list: "budget-grades",
    },
  ],
  reclass: [
    {
      key: "currentTitle",
      label: "Current title",
      kind: "text",
      width: 230,
      flex: 3,
      placeholder: "+ Add a reclass",
    },
    {
      key: "currentGrade",
      label: "Current grade",
      kind: "text",
      width: 110,
      list: "budget-grades",
    },
    {
      key: "requestedTitle",
      label: "Requested title",
      kind: "text",
      width: 230,
      flex: 3,
    },
    {
      key: "requestedGrade",
      label: "Requested grade",
      kind: "text",
      width: 144,
      list: "budget-grades",
    },
  ],
};
const arrowAfter = "currentGrade";
const heading = {
  position: {
    title: "New positions",
    priority: "Priority order",
    one: "position",
  },
  reclass: { title: "Reclass", priority: "Priority", one: "reclass" },
};
const text = (row: StaffingRow, key: string) =>
  String((row as unknown as Record<string, unknown>)[key] ?? "");

export function StaffingList({
  kind,
  plan,
  plans,
  rows,
  canEdit,
  store,
  toast,
}: {
  kind: StaffingKind;
  plan: BudgetPlan;
  plans: BudgetPlan[];
  rows: StaffingRow[];
  canEdit: boolean;
  store: BudgetStoreHandle;
  toast: Toast;
}) {
  const [blank, setBlank] = useState(() => crypto.randomUUID() as string);
  const [dragged, setDragged] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const body = useRef<HTMLTableSectionElement>(null);
  const columns = fields[kind];
  const copy = heading[kind];
  const next = Math.max(0, ...rows.map((r) => r.sortOrder + 1));
  const fresh = (id: string, sortOrder: number) =>
    ({
      id,
      planId: plan.id,
      sortOrder,
      ...Object.fromEntries(columns.map((c) => [c.key, ""])),
    }) as unknown as StaffingRow;
  const nameOf = (row: StaffingRow) =>
    text(row, kind === "position" ? "name" : "currentTitle") || copy.one;

  function reorder(id: string, to: number) {
    const ids = rows.map((r) => r.id).filter((r) => r !== id);
    ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id);
    store.orderRows(kind, plan.id, ids);
  }
  function finishDrag() {
    if (dragged && drop && dragged !== drop.id) {
      const others = rows.filter((r) => r.id !== dragged);
      reorder(
        dragged,
        others.findIndex((r) => r.id === drop.id) + Number(drop.after),
      );
    }
    setDragged(null);
    setDrop(null);
  }
  function paste(start: string, pasted: string[][]) {
    const from = columns.findIndex((c) => c.key === start);
    const added = pasted
      .filter((values) => values.some((v) => v.trim()))
      .map((values, r) => ({
        ...fresh(crypto.randomUUID(), next + r),
        ...Object.fromEntries(
          values.flatMap((v, i) => {
            const c = columns[from + i];
            return c
              ? [[c.key, v.trim().slice(0, c.kind === "long" ? 4000 : 300)]]
              : [];
          }),
        ),
      }));
    added.forEach((r) => store.saveRow(kind, r));
    toast(`Added ${added.length} row${added.length === 1 ? "" : "s"}`, () =>
      added.forEach((r) => store.removeRow(kind, r.id)),
    );
  }
  const shown =
    canEdit && !rows.some((r) => r.id === blank)
      ? [...rows, fresh(blank, next)]
      : rows;
  const layout: TableColumn[] = [
    { key: "priority", label: copy.priority, width: 76 },
    ...columns.flatMap((c) =>
      c.key === arrowAfter ? [c, { label: "", width: 30 }] : [c],
    ),
    { label: "", width: 128 },
  ];
  return (
    <section className="card sec" aria-label={copy.title}>
      <div className="sh">
        <h2>{copy.title}</h2>
        <span>{plan.label}</span>
      </div>
      <BudgetTable id={kind} columns={layout}>
        <tbody ref={body}>
          {shown.map((row, i) => {
            const isNew = row.id === blank && !rows.includes(row);
            return (
              <tr
                key={row.id}
                className={[
                  isNew && "new",
                  dragged === row.id && "drag",
                  drop?.id === row.id && (drop.after ? "after" : "before"),
                ]
                  .filter(Boolean)
                  .join(" ")}
                onDragOver={(e) => {
                  if (!dragged || isNew) return;
                  e.preventDefault();
                  const box = e.currentTarget.getBoundingClientRect();
                  const after = e.clientY > box.top + box.height / 2;
                  if (drop?.id !== row.id || drop.after !== after)
                    setDrop({ id: row.id, after });
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  finishDrag();
                }}
              >
                <td className="hd">
                  {isNew ? null : canEdit ? (
                    <span
                      className="grip"
                      role="button"
                      tabIndex={0}
                      draggable
                      data-grip={row.id}
                      title="Drag, or press ↑ or ↓"
                      aria-label={`Priority ${i + 1}, ${nameOf(row)}. Press up or down arrow to move.`}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", row.id);
                        e.dataTransfer.setDragImage(
                          e.currentTarget.closest("tr")!,
                          20,
                          20,
                        );
                        setDragged(row.id);
                      }}
                      onDragEnd={() => {
                        setDragged(null);
                        setDrop(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowUp" && e.key !== "ArrowDown")
                          return;
                        e.preventDefault();
                        reorder(row.id, i + (e.key === "ArrowUp" ? -1 : 1));
                        // Moving a row in the page drops its focus.
                        setTimeout(() =>
                          body.current
                            ?.querySelector<HTMLElement>(
                              `[data-grip="${row.id}"]`,
                            )
                            ?.focus(),
                        );
                      }}
                    >
                      {i + 1}
                    </span>
                  ) : (
                    <b>{i + 1}</b>
                  )}
                </td>
                {columns.flatMap((c) => [
                  <td key={c.key}>
                    <Cell
                      kind={c.kind}
                      col={c.key}
                      label={
                        isNew
                          ? `New ${copy.one}: ${c.label}`
                          : `${nameOf(row)}: ${c.label}`
                      }
                      value={text(row, c.key)}
                      display={text(row, c.key)}
                      placeholder={isNew ? c.placeholder : undefined}
                      list={c.list}
                      disabled={!canEdit}
                      onInvalid={() => {}}
                      onPasteRows={isNew ? (r) => paste(c.key, r) : undefined}
                      onCommit={(v) => {
                        if (isNew) setBlank(crypto.randomUUID());
                        store.saveRow(kind, {
                          ...row,
                          [c.key]: String(v ?? "").slice(
                            0,
                            c.kind === "long" ? 4000 : 300,
                          ),
                        });
                      }}
                    />
                  </td>,
                  ...(c.key === arrowAfter
                    ? [
                        <td key="arrow" className="arr" aria-hidden="true">
                          →
                        </td>,
                      ]
                    : []),
                ])}
                <td>
                  {!isNew && canEdit && (
                    <div className="act">
                      {plans.length > 1 && (
                        <select
                          className="mv"
                          aria-label={`Move ${nameOf(row)} to another year`}
                          value=""
                          onChange={(e) => {
                            const target = plans.find(
                              (p) => p.id === e.target.value,
                            )!;
                            const end = store.rows(kind, target.id);
                            store.saveRow(kind, {
                              ...row,
                              planId: target.id,
                              sortOrder: (end.at(-1)?.sortOrder ?? -1) + 1,
                            });
                            toast(`Moved to ${target.label}`, () =>
                              store.saveRow(kind, row),
                            );
                          }}
                        >
                          <option value="">Move year</option>
                          {plans
                            .filter((p) => p.id !== plan.id)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                        </select>
                      )}
                      <button
                        type="button"
                        className="x"
                        aria-label={`Remove ${nameOf(row)}`}
                        onClick={() => {
                          store.removeRow(kind, row.id);
                          toast(`Removed ${nameOf(row)}`, () =>
                            store.saveRow(kind, row),
                          );
                        }}
                      >
                        ×
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </BudgetTable>
    </section>
  );
}
