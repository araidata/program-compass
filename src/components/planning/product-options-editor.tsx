"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  readProductOptions,
  type ProductOption,
} from "@/lib/domain/improvements";

export function ProductOptionsEditor({
  options: input,
  selected,
  onChange,
  disabled = false,
}: {
  options: unknown;
  selected: unknown;
  onChange: (options: ProductOption[], selected: string | null) => void;
  disabled?: boolean;
}) {
  const options = readProductOptions(input);
  const prefix = useId();
  const [name, setName] = useState("");
  const commit = (next: ProductOption[]) =>
    onChange(
      next,
      next.some((o) => o.name === selected) ? String(selected) : null,
    );
  const addName = name.trim();
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3 rounded-md border border-hairline p-4"
    >
      <legend className="px-1 text-dense font-medium">
        Candidate products
      </legend>
      <p className="text-meta text-muted-foreground">
        Compare vendor / product options for this need. For proposed technology,
        the selected product replaces the entire cost estimate; alternatives are
        never added together. Existing technology uses its recorded baseline
        costs. Selection does not mean purchased or deployed.
      </p>
      <label className="block text-meta">
        Selected product
        <select
          className="form-input mt-1 h-9"
          value={typeof selected === "string" ? selected : ""}
          onChange={(e) => onChange(options, e.target.value || null)}
        >
          <option value="">None — use technology estimate</option>
          {options.map((o) => (
            <option key={o.name} value={o.name}>
              {o.name}
            </option>
          ))}
        </select>
      </label>
      {options.map((o, i) => (
        <div key={o.name} className="space-y-2 border-t border-hairline pt-3">
          <div className="flex items-center justify-between gap-3">
            <input
              aria-label={`${o.name} product name`}
              className="form-input h-9 min-w-0 flex-1 font-medium"
              defaultValue={o.name}
              maxLength={150}
              onBlur={(e) => {
                const nextName = e.target.value.trim();
                if (
                  !nextName ||
                  options.some((x, n) => n !== i && x.name === nextName)
                ) {
                  e.target.value = o.name;
                  return;
                }
                if (nextName !== o.name)
                  onChange(
                    options.map((x, n) =>
                      n === i ? { ...x, name: nextName } : x,
                    ),
                    selected === o.name
                      ? nextName
                      : typeof selected === "string"
                        ? selected
                        : null,
                  );
              }}
            />
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => commit(options.filter((_, n) => n !== i))}
              aria-label={`Remove ${o.name}`}
            >
              Remove
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(["oneTimeCost", "annualCost"] as const).map((key) => (
              <label key={key} className="text-meta">
                {key === "annualCost" ? "Annual cost" : "One-time cost"}
                <input
                  aria-label={`${o.name} ${key === "annualCost" ? "annual" : "one-time"} cost`}
                  className="form-input mt-1 h-9"
                  type="number"
                  min={0}
                  max={1e10}
                  step="0.01"
                  value={o[key] ?? ""}
                  onChange={(e) =>
                    commit(
                      options.map((x, n) =>
                        n === i
                          ? {
                              ...x,
                              [key]:
                                e.target.value === ""
                                  ? null
                                  : Number(e.target.value),
                            }
                          : x,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </div>
          <label className="block text-meta">
            Notes
            <input
              aria-label={`${o.name} notes`}
              className="form-input mt-1 h-9"
              maxLength={1000}
              value={o.notes}
              onChange={(e) =>
                commit(
                  options.map((x, n) =>
                    n === i ? { ...x, notes: e.target.value } : x,
                  ),
                )
              }
            />
          </label>
        </div>
      ))}
      <div className="flex items-end gap-2">
        <label htmlFor={`${prefix}-name`} className="min-w-0 flex-1 text-meta">
          Vendor / product name
          <input
            id={`${prefix}-name`}
            className="form-input mt-1 h-9"
            maxLength={150}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={
            !addName ||
            options.some((o) => o.name === addName) ||
            options.length >= 20
          }
          onClick={() => {
            commit([
              ...options,
              { name: addName, oneTimeCost: null, annualCost: null, notes: "" },
            ]);
            setName("");
          }}
        >
          Add option
        </Button>
      </div>
      {options.some((o) => o.name === addName) && (
        <p className="text-meta text-caution">
          That product name is already listed.
        </p>
      )}
    </fieldset>
  );
}
