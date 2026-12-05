"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PlanningData } from "@/lib/domain/planning";
import {
  titleCaseEnum,
  formatRenewalQuantity,
  type RenewalProduct,
} from "@/lib/domain/renewals";
// Adapted source RenewalProductsSection: native Technology scope, no deployment/catalogue machinery.
export function RenewalProductsSection({
  cycleId,
  products,
  planning,
  canEdit,
  onSave,
}: {
  cycleId: string;
  products: RenewalProduct[];
  planning: PlanningData;
  canEdit: boolean;
  onSave: () => Promise<void>;
}) {
  const [managing, setManaging] = useState(false);
  const lines = products.filter((p) => p.cycleId === cycleId);
  return (
    <section className="mt-4 rounded-xl border bg-card/95 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Renewal Products</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Products and quantities for this obligation. Financial coverage is
            set on the renewal; these references add no cost.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {lines.length} products
          </span>
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setManaging(!managing)}
            >
              {managing ? "Done" : "Manage products"}
            </Button>
          ) : null}
        </div>
      </div>
      {managing && canEdit ? (
        <div className="mt-4 space-y-3">
          {lines.map((line) => (
            <ProductForm
              key={line.id + line.revision}
              cycleId={cycleId}
              line={line}
              planning={planning}
              onSave={onSave}
            />
          ))}
          <ProductForm
            key={`new-${lines.length}`}
            cycleId={cycleId}
            planning={planning}
            onSave={onSave}
          />
        </div>
      ) : lines.length ? (
        <ul className="mt-4 space-y-2">
          {lines.map((line) => (
            <li
              key={line.id}
              className="rounded-lg border bg-secondary/15 px-3 py-2 text-sm"
            >
              {line.description}
              <span className="ml-2 text-xs text-muted-foreground">
                {titleCaseEnum(line.action)} ·{" "}
                {formatRenewalQuantity(line.currentQuantity)} →{" "}
                {formatRenewalQuantity(line.proposedQuantity)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          No renewal products have been added.
        </p>
      )}
    </section>
  );
}
function ProductForm({
  cycleId,
  line,
  planning,
  onSave,
}: {
  cycleId: string;
  line?: RenewalProduct;
  planning: PlanningData;
  onSave: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function save(form: FormData) {
    setPending(true);
    setError("");
    try {
      const v = Object.fromEntries(form.entries());
      const r = await fetch("/api/renewals/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: line?.id ?? null,
          revision: line?.revision,
          remove: v.operation === "remove",
          values: {
            cycleId,
            technologyId: v.technologyId || null,
            description: v.description,
            currentQuantity: v.currentQuantity || null,
            proposedQuantity: v.proposedQuantity || null,
            action: v.action,
          },
        }),
      });
      const result = await r.json();
      if (!r.ok)
        throw new Error(result.error?.message ?? "Product save failed");
      await onSave();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(
          new FormData(
            e.currentTarget,
            (e.nativeEvent as SubmitEvent).submitter,
          ),
        );
      }}
      className="grid grid-cols-[1.3fr_1.3fr_0.7fr_0.7fr_0.8fr_auto] items-end gap-3 rounded-lg border bg-secondary/15 p-3"
    >
      <label className="grid min-w-0 gap-1 text-xs font-medium">
        Technology
        <select
          name="technologyId"
          defaultValue={line?.technologyId ?? ""}
          className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
        >
          <option value="">Standalone product / service</option>
          {planning.rows
            .filter((t) => t.kind === "technology")
            .map((t) => (
              <option key={t.id} value={t.id}>
                {String(t.values.title)}
              </option>
            ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs font-medium">
        Product / component
        <input
          name="description"
          defaultValue={line?.description ?? ""}
          required
          maxLength={150}
          className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
        />
      </label>
      {(
        [
          ["currentQuantity", "Current qty"],
          ["proposedQuantity", "Renewal qty"],
        ] as const
      ).map(([name, label]) => (
        <label key={name} className="grid min-w-0 gap-1 text-xs font-medium">
          {label}
          <input
            type="number"
            name={name}
            min="0"
            step="0.0001"
            defaultValue={
              line?.[name] == null ? "" : formatRenewalQuantity(line[name])
            }
            className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
          />
        </label>
      ))}
      <label className="grid min-w-0 gap-1 text-xs font-medium">
        Action
        <select
          name="action"
          defaultValue={line?.action ?? "KEEP"}
          className="h-9 w-full min-w-0 rounded-md border bg-background px-2"
        >
          {["KEEP", "CHANGE", "ADD", "REMOVE", "REPLACE"].map((a) => (
            <option key={a} value={a}>
              {titleCaseEnum(a)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {line ? (
            "Save"
          ) : (
            <>
              <Plus />
              Add product
            </>
          )}
        </Button>
        {line ? (
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            name="operation"
            value="remove"
            disabled={pending}
          >
            Remove
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="col-span-6 text-xs text-critical">
          {error}
        </p>
      ) : null}
    </form>
  );
}
