"use client";

import { useEffect, useRef, useState } from "react";
import {
  parsePastedRenewals,
  readMoney,
  renewalServiceWindow,
  type RenewalEntry,
  type RenewalStatus,
} from "@/lib/domain/renewal-tracker";
import { StatusOptions, usd } from "./renewal-parts";

export type KnownRenewal = Pick<
  RenewalEntry,
  "vendor" | "reseller" | "coOp" | "expires"
>;

const fieldNames = [
  "vendor",
  "product",
  "date",
  "serviceStart",
  "current",
  "amount",
  "reseller",
  "coOp",
  "expires",
  "comments",
] as const;
type FieldName = (typeof fieldNames)[number];
const blank = {
  ...(Object.fromEntries(fieldNames.map((n) => [n, ""])) as Record<
    FieldName,
    string
  >),
  status: "NOT_STARTED" as RenewalStatus,
};

/** Docked entry form: one renewal at a time, or rows pasted from Excel. */
export function RenewalAddForm({
  known,
  onAdd,
  onClose,
}: {
  known: KnownRenewal[];
  onAdd: (entry: RenewalEntry) => Promise<string | null>;
  onClose: () => void;
}) {
  const [values, setValues] = useState(blank);
  const [filled, setFilled] = useState<FieldName[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const vendor = useRef<HTMLInputElement>(null);
  useEffect(() => vendor.current?.focus(), []);

  const rows = pasting ? parsePastedRenewals(pasted) : [];
  /** Reuse what an earlier renewal already says, without replacing typed text. */
  function fillFrom(
    source: KnownRenewal | undefined,
    names: ("reseller" | "coOp" | "expires")[],
    next: typeof blank,
    auto: FieldName[],
  ) {
    for (const n of names) {
      const value = source?.[n];
      if (value && (!next[n] || auto.includes(n))) {
        next[n] = value;
        if (!auto.includes(n)) auto.push(n);
      }
    }
  }
  function change(name: FieldName, value: string) {
    const next = { ...values, [name]: value };
    const auto = filled.filter((n) => n !== name);
    if (
      name === "date" &&
      value >= "2000-01-01" &&
      value <= "2100-12-31" &&
      (!values.serviceStart || filled.includes("serviceStart"))
    ) {
      next.serviceStart = renewalServiceWindow(value).serviceStart;
      if (!auto.includes("serviceStart")) auto.push("serviceStart");
    }
    const best = (key: "vendor" | "coOp") =>
      value
        ? known
            .filter((k) => k[key] === value)
            .sort((a, b) => Number(!!b.expires) - Number(!!a.expires))[0]
        : undefined;
    if (name === "vendor")
      fillFrom(best("vendor"), ["reseller", "coOp", "expires"], next, auto);
    if (name === "coOp") fillFrom(best("coOp"), ["expires"], next, auto);
    setValues(next);
    setFilled(auto);
  }
  async function submit() {
    const current = readMoney(values.current),
      amount = readMoney(values.amount);
    if (current === undefined || amount === undefined) {
      setError("Enter costs as dollars, such as 12,500.00.");
      return;
    }
    if (values.serviceStart && values.serviceStart > values.date) {
      setError("Service start date must be on or before the renewal date.");
      return;
    }
    setPending(true);
    const problem = await onAdd({
      vendor: values.vendor.trim(),
      product: values.product.trim(),
      date: values.date,
      serviceStart: values.serviceStart || undefined,
      status: values.status,
      current,
      amount,
      reseller: values.reseller.trim(),
      coOp: values.coOp.trim(),
      contract: "",
      expires: values.expires || null,
      comments: values.comments.trim(),
    });
    setPending(false);
    setError(problem ?? "");
    if (problem) return;
    setValues(blank);
    setFilled([]);
    vendor.current?.focus();
  }
  async function addPasted() {
    setPending(true);
    let added = 0,
      problem: string | null = null;
    for (const row of rows) {
      problem = await onAdd(row);
      if (problem) break;
      added++;
    }
    setPending(false);
    if (!problem) return onClose();
    // Keep only what still needs adding, so a retry never adds a row twice.
    setPasted(
      rows
        .slice(added)
        .map((r) =>
          [
            r.vendor,
            r.product,
            r.date,
            "",
            r.status,
            r.current ?? "",
            r.amount ?? "",
            r.reseller,
            r.coOp,
            r.expires ?? "",
            r.comments,
          ].join("\t"),
        )
        .join("\n"),
    );
    setError(`${added} added. “${rows[added].vendor}” was not: ${problem}`);
  }
  const field = (
    name: FieldName,
    label: string,
    span: number,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="f" style={{ gridColumn: `span ${span}` }}>
      {label}
      <input
        ref={name === "vendor" ? vendor : undefined}
        name={name}
        value={values[name]}
        className={filled.includes(name) ? "auto" : undefined}
        onChange={(e) => change(name, e.target.value)}
        autoComplete="off"
        {...props}
      />
    </label>
  );
  return (
    <div className="dock">
      <form
        className="card add"
        aria-label="Add a renewal"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending) void submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <header>
          <h2>Add a renewal</h2>
          <span className="hint">
            Pick a vendor you already use and the reseller and co-op fill in.
          </span>
          <span className="sp" />
          <button
            type="button"
            className="btn"
            aria-expanded={pasting}
            onClick={() => setPasting(!pasting)}
          >
            Paste from Excel
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </header>
        {pasting && (
          <div>
            <textarea
              className="paste"
              aria-label="Paste rows from Excel"
              autoFocus
              value={pasted}
              onChange={(e) => {
                setPasted(e.target.value);
                setError("");
              }}
              placeholder="Copy rows in Excel and paste them here, in this column order: Vendor, Product, Renewal date, Days remaining, Status, Current cost, Renewal amount, Reseller, Co-op agreement, Exp. date, Comments"
            />
            <div className="hint" style={{ margin: "4px 0 12px" }}>
              {rows.length ? (
                <>
                  <b>
                    {rows.length} renewal{rows.length > 1 ? "s" : ""},{" "}
                    {usd(
                      rows.reduce(
                        (t, r) => t + Number(r.amount ?? r.current ?? 0),
                        0,
                      ),
                    )}
                  </b>{" "}
                  <button
                    type="button"
                    className="btn p"
                    disabled={pending}
                    onClick={() => void addPasted()}
                  >
                    Add {rows.length}
                  </button>
                </>
              ) : pasted.trim() ? (
                "No rows with a vendor, product and renewal date found yet."
              ) : null}
            </div>
          </div>
        )}
        <div className="g">
          {field("vendor", "Vendor", 2, { list: "rn-vendor", required: true })}
          {field("product", "Product", 3, { required: true, maxLength: 150 })}
          {field("serviceStart", "Service start date", 2, {
            type: "date",
            max: values.date || "2100-12-31",
          })}
          {field("date", "Renewal date", 2, {
            type: "date",
            required: true,
            min: "2000-01-01",
            max: "2100-12-31",
          })}
          <label className="f" style={{ gridColumn: "span 3" }}>
            Renewal status
            <select
              value={values.status}
              onChange={(e) =>
                setValues({
                  ...values,
                  status: e.target.value as RenewalStatus,
                })
              }
            >
              <StatusOptions />
            </select>
          </label>
          {field("current", "Current annual cost", 2, { inputMode: "decimal" })}
          {field("amount", "Renewal amount", 2, {
            inputMode: "decimal",
            placeholder: "Same as current",
          })}
          {field("reseller", "Reseller", 2, { list: "rn-reseller" })}
          {field("coOp", "Co-op agreement", 2, { list: "rn-coop" })}
          {field("expires", "Co-op exp. date", 2, { type: "date" })}
          {field("comments", "Comments", 12, { maxLength: 4000 })}
        </div>
        <footer>
          <button className="btn p" disabled={pending}>
            {pending ? "Saving…" : "Add renewal"}
          </button>
          {error ? (
            <span role="alert" className="err">
              {error}
            </span>
          ) : (
            <span className="hint">
              Press Enter to add, then keep going with the next one.
            </span>
          )}
        </footer>
      </form>
    </div>
  );
}
