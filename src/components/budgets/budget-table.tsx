"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { parseCell, type CellKind } from "@/lib/domain/budget-planner";

export type TableColumn = {
  label: string;
  width: number;
  /** Resizable and remembered under this key. */
  key?: string;
  /** Shared by every budget section, so the amounts line up between them. */
  shared?: boolean;
  /** Share of any spare width. */
  flex?: number;
  numeric?: boolean;
  accent?: boolean;
};

const storageKey = "annual-budget-columns";
const listeners = new Set<() => void>();
const readWidths = () => {
  try {
    return localStorage.getItem(storageKey) ?? "{}";
  } catch {
    return "{}";
  }
};
function writeWidths(widths: Record<string, number>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(widths));
  } catch {
    // Private browsing: sizes simply are not kept.
  }
  listeners.forEach((l) => l());
}
function useWidths(): Record<string, number> {
  const raw = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readWidths,
    () => "{}",
  );
  try {
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
}
const total = (a: number[]) => a.reduce((x, y) => x + y, 0);
const minimum = 56;
// Every table spans the page, so a tab can open at its final width.
let lastAvailable = 0;

export function BudgetTable({
  id,
  columns,
  frozen,
  children,
}: {
  id: string;
  columns: TableColumn[];
  frozen?: boolean;
  children: ReactNode;
}) {
  const saved = useWidths();
  const wrap = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(() => lastAvailable);
  const drag = useRef<{ index: number; x: number; from: number[] } | null>(
    null,
  );
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      lastAvailable = Math.floor(entry.contentRect.width);
      setAvailable(lastAvailable);
    });
    observer.observe(wrap.current!);
    return () => observer.disconnect();
  }, []);
  const keyOf = (c: TableColumn) => c.key && `${c.shared ? "*" : id}|${c.key}`;
  const custom = (c: TableColumn) => (c.key ? saved[keyOf(c)!] : undefined);
  let widths = columns.map((c) => custom(c) ?? c.width);
  const spare = available - total(widths);
  if (spare > 0) {
    let flex = columns.map((c) =>
      custom(c) === undefined ? (c.flex ?? 0) : 0,
    );
    if (!total(flex)) {
      const last = columns.findLastIndex((c) => c.flex);
      flex = columns.map((_, i) => Number(i === last));
    }
    widths = widths.map((w, i) => w + (spare * flex[i]) / total(flex));
  }
  function resize(index: number, width: number, from: number[]) {
    const next = { ...saved };
    columns.forEach((c, i) => {
      if (c.key) next[keyOf(c)!] = Math.round(from[i]);
    });
    next[keyOf(columns[index])!] = Math.max(minimum, Math.round(width));
    writeWidths(next);
  }
  function reset() {
    const next = { ...saved };
    for (const c of columns) if (c.key) delete next[keyOf(c)!];
    writeWidths(next);
  }
  return (
    <div className="wrap" ref={wrap}>
      <table
        className={frozen ? "fz" : undefined}
        style={{ width: total(widths) }}
      >
        <colgroup>
          {widths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={i}
                scope="col"
                className={[c.numeric && "n", c.accent && "now"]
                  .filter(Boolean)
                  .join(" ")}
              >
                {c.label}
                {c.key && (
                  <span
                    className="rz"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`Resize ${c.label || "column"}`}
                    aria-valuenow={Math.round(widths[i])}
                    tabIndex={0}
                    title="Drag to resize. Double-click to reset."
                    onPointerDown={(e) => {
                      if (e.button) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drag.current = { index: i, x: e.clientX, from: widths };
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current;
                      if (d && Math.abs(e.clientX - d.x) > 2)
                        resize(
                          d.index,
                          d.from[d.index] + e.clientX - d.x,
                          d.from,
                        );
                    }}
                    onPointerUp={() => (drag.current = null)}
                    onPointerCancel={() => (drag.current = null)}
                    onDoubleClick={reset}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight")
                        return;
                      e.preventDefault();
                      resize(
                        i,
                        widths[i] + (e.key === "ArrowLeft" ? -16 : 16),
                        widths,
                      );
                    }}
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}

/** Enter moves down the column, as in a spreadsheet. */
function moveDown(from: HTMLElement, up: boolean) {
  const column = from.dataset.col,
    table = from.closest("table");
  from.blur();
  // After the blur has saved, so a new row already exists below.
  setTimeout(() => {
    const cells = [
      ...(table?.querySelectorAll<HTMLElement>("[data-col]") ?? []),
    ].filter((c) => c.dataset.col === column);
    const row = cells.findIndex((c) => c === from);
    cells[row + (up ? -1 : 1)]?.focus();
  });
}

export function Cell({
  kind,
  col,
  label,
  value,
  display,
  placeholder,
  options,
  list,
  disabled,
  onCommit,
  onInvalid,
  onPasteRows,
}: {
  kind: CellKind;
  col: string;
  label: string;
  value: string | number | null;
  /** How the stored value reads when it is not being edited. */
  display: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
  list?: string;
  disabled?: boolean;
  onCommit: (value: string | number | null) => void;
  onInvalid: () => void;
  onPasteRows?: (rows: string[][]) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shared = { "aria-label": label, "data-col": col };
  if (options)
    return (
      <select
        {...shared}
        disabled={disabled}
        value={String(value ?? "")}
        onChange={(e) => onCommit(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  function commit() {
    if (draft === null) return;
    setDraft(null);
    if (draft === display) return;
    const parsed = parseCell(kind, draft);
    if (parsed === undefined) onInvalid();
    else if (parsed !== (value ?? (typeof parsed === "string" ? "" : null)))
      onCommit(parsed);
  }
  const props = {
    ...shared,
    readOnly: disabled,
    placeholder,
    value: draft ?? display,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: commit,
    onFocus: (e: { target: HTMLInputElement | HTMLTextAreaElement }) =>
      e.target.select(),
    onPaste: (e: React.ClipboardEvent) => {
      const pasted = e.clipboardData.getData("text");
      if (!onPasteRows || !/\t|\n./.test(pasted)) return;
      e.preventDefault();
      setDraft(null);
      onPasteRows(
        pasted
          .trimEnd()
          .split(/\r?\n/)
          .map((r) => r.split("\t")),
      );
    },
    onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.nativeEvent.isComposing) return;
      if (e.key === "Escape") setDraft(null);
      if (e.key === "Enter" && !(kind === "long" && e.shiftKey)) {
        e.preventDefault();
        moveDown(e.currentTarget, e.shiftKey);
      }
    },
  };
  return kind === "long" ? (
    <textarea rows={1} {...props} />
  ) : (
    <input
      type="text"
      autoComplete="off"
      list={list}
      inputMode={kind === "text" ? undefined : "decimal"}
      className={kind === "text" ? undefined : "n"}
      {...props}
    />
  );
}
