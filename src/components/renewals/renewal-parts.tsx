"use client";

import { useEffect, useRef, useState } from "react";
import { renewalRegisterStatuses } from "@/lib/domain/renewals";
import {
  readMoney,
  renewalStage,
  renewalStages,
  statusLabel,
} from "@/lib/domain/renewal-tracker";

export const usd = (n: number, currency = "USD") =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
/** Cents stay visible where an amount is edited. */
export const usdExact = (n: string | null, currency = "USD") =>
  n === null ? "" : usdCents(Number(n), currency);
const usdCents = (n: number, currency: string) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });

export function StatusOptions() {
  return renewalStages.map((name, stage) => (
    <optgroup key={name} label={name}>
      {renewalRegisterStatuses
        .filter((s) => renewalStage(s) === stage)
        .map((s) => (
          <option key={s} value={s}>
            {statusLabel(s)}
          </option>
        ))}
    </optgroup>
  ));
}

/** Enter moves down to the same field in the next row, as in a spreadsheet. */
function moveDown(e: React.KeyboardEvent<HTMLElement>) {
  const el = e.currentTarget as HTMLElement;
  const all = [
    ...document.querySelectorAll<HTMLElement>(
      `[data-field="${el.dataset.field}"]`,
    ),
  ];
  const next = all[all.indexOf(el) + 1];
  if (next) next.focus();
  else el.blur();
}

/** A value that looks like text until it is hovered or focused; saves when you leave it. */
export function EditableCell({
  value,
  name,
  label,
  onSave,
  className = "",
  kind = "text",
  resting,
  multiline = false,
  required = false,
  disabled,
  placeholder,
  list,
  maxLength,
}: {
  value: string;
  name: string;
  label: string;
  onSave: (value: string) => void;
  className?: string;
  kind?: "text" | "date" | "money";
  /** Shorter wording while the field is not being edited. */
  resting?: string;
  multiline?: boolean;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  list?: string;
  maxLength?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  // Escape blurs before the state update lands, so the cancel is kept in a ref.
  const cancelled = useRef(false);
  function commit(text: string) {
    setDraft(null);
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const next = text.trim();
    if (next === value.trim()) return;
    if (required && !next) return;
    if (kind === "date" && next && (next < "2000" || next > "2101")) return;
    if (kind === "money" && readMoney(next) === undefined) return;
    onSave(next);
  }
  const shared = {
    "data-field": name,
    "aria-label": label,
    className,
    disabled,
    placeholder,
    maxLength,
    value: draft ?? resting ?? value,
    onFocus: () => {
      if (resting !== undefined) setDraft(value);
    },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(e.target.value),
    onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      commit(e.target.value),
    onKeyDown: (
      e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        moveDown(e);
      }
      if (e.key === "Escape" && draft !== null) {
        e.stopPropagation();
        cancelled.current = true;
        e.currentTarget.blur();
      }
    },
  };
  return multiline ? (
    <textarea rows={1} {...shared} />
  ) : (
    <input
      {...shared}
      type={kind === "date" ? "date" : "text"}
      inputMode={kind === "money" ? "decimal" : undefined}
      list={list}
      autoComplete="off"
    />
  );
}

export type Notice = {
  text: string;
  error?: boolean;
  action?: { label: string; run: () => void };
};

export function NoticeBar({
  notice,
  onClose,
}: {
  notice: Notice | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onClose, notice.error ? 15000 : 8000);
    return () => clearTimeout(timer);
  }, [notice, onClose]);
  return (
    <div role={notice?.error ? "alert" : "status"}>
      {notice && (
        <div className="toast">
          <span>{notice.text}</span>
          {notice.action && (
            <button
              type="button"
              onClick={() => {
                onClose();
                notice.action!.run();
              }}
            >
              {notice.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
