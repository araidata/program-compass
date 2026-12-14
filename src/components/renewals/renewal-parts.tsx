"use client";

import { useEffect } from "react";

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
