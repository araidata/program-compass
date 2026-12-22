"use client";
import { useMemo, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  combinationResult,
  effectiveOption,
  inLayer,
  selectedOption,
  type CanvasContent,
  type CombinationResult,
  type TechRef,
} from "@/lib/domain/solution-design";
import { money, signedMoney } from "./model";

/** The Design dialog frame: title, description, close button. */
export function Shell({
  open,
  onOpenChange,
  title,
  description,
  wide,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[80] bg-[rgb(10_14_24/0.35)] transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className="sd-dialog fixed top-1/2 left-1/2 z-[80] max-h-[88vh] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl border bg-popover p-6 text-popover-foreground shadow-float"
          style={{ width: wide ? "min(1120px, 94vw)" : "min(620px, 94vw)" }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-section font-semibold">
                {title}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-dense text-muted-foreground">
                {description}
              </Dialog.Description>
            </div>
            <Dialog.Close
              render={
                <Button variant="ghost" size="icon-sm" aria-label="Close" />
              }
            >
              <X />
            </Dialog.Close>
          </div>
          <div className="mt-4">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function CompareDialog({
  open,
  onOpenChange,
  doc,
  techs,
  onUse,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: CanvasContent;
  techs: ReadonlyMap<string, TechRef>;
  onUse: (combinationId: string) => void;
}) {
  const rows = useMemo(
    () =>
      doc.combinations.map((c) => ({
        c,
        r: combinationResult(doc, c.id, techs),
      })),
    [doc, techs],
  );
  const choices = doc.components.filter(
    (x) => x.options.length > 1 && inLayer(x.layer, "target"),
  );
  const maxWeeks = Math.max(1, ...rows.map((x) => x.r.weeks));
  const maxGross = Math.max(
    1,
    ...rows.map((x) => x.r.oneTimeCost + x.r.servicesCost + 3 * x.r.annualCost),
  );
  const line = (
    label: string,
    get: (r: CombinationResult) => number,
    fmt: (v: number, r: CombinationResult) => React.ReactNode,
    lowerIsBetter = true,
  ) => {
    const values = rows.map((x) => get(x.r));
    const best = lowerIsBetter ? Math.min(...values) : Math.max(...values);
    return (
      <tr>
        <th scope="row">{label}</th>
        {rows.map((x, i) => (
          <td
            key={x.c.id}
            data-best={(rows.length > 1 && values[i] === best) || undefined}
          >
            {fmt(values[i], x.r)}
          </td>
        ))}
      </tr>
    );
  };
  const label = (id: string) =>
    doc.components.find((c) => c.id === id)?.label ?? id;
  return (
    <Shell
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Compare combinations"
      description="Same architecture, different products. Only the selected option in each component is costed. Products already in use add no new spend; replaced and eliminated technology is credited from year two."
    >
      <div className="overflow-x-auto">
        <table className="sd-compare tabular">
          <thead>
            <tr>
              <th />
              {rows.map((x) => (
                <td key={x.c.id}>
                  <b>{x.c.name}</b>
                  {x.c.aiSuggested ? (
                    <span className="sd-chip ml-2" data-tone="ai">
                      Copilot
                    </span>
                  ) : null}
                  <div className="mt-2">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        onUse(x.c.id);
                        onOpenChange(false);
                      }}
                    >
                      Show on canvas
                    </Button>
                  </div>
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {choices.map((comp) => (
              <tr key={comp.id}>
                <th scope="row" className="font-normal">
                  {comp.label}
                </th>
                {rows.map((x) => {
                  const o = selectedOption(comp, x.c);
                  const e = o ? effectiveOption(o, techs) : null;
                  return (
                    <td key={x.c.id} className="text-muted-foreground">
                      {e?.name ?? "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
            {line("Year-one cost", (r) => r.yearOne, money)}
            {line("Licence & one-time", (r) => r.oneTimeCost, money)}
            {line("Implementation cost", (r) => r.servicesCost, money)}
            {line(
              "Deployment hours",
              (r) => r.deployHours,
              (v, r) => (
                <>
                  {v.toLocaleString()} h{" "}
                  <small className="text-subtle-foreground">
                    ≈ {money(r.deployCost)}
                  </small>
                </>
              ),
            )}
            {line(
              "Ongoing hours vs today",
              (r) => r.hoursPerMonth,
              (v) =>
                v === 0
                  ? "No change"
                  : `${v < 0 ? "Saves" : "Adds"} ${Math.abs(v).toLocaleString()} h/mo`,
            )}
            {line(
              "Payback",
              (r) => r.paybackMonths ?? Infinity,
              (v) => (Number.isFinite(v) ? `${v} months` : "—"),
            )}
            {line("Annual recurring", (r) => r.annualCost, money)}
            {line("Net run-rate change", (r) => r.netAnnual, signedMoney)}
            <tr>
              <th scope="row">3-year net cost</th>
              {rows.map((x) => {
                const gross =
                  x.r.oneTimeCost +
                  x.r.servicesCost +
                  x.r.deployCost +
                  3 * x.r.annualCost;
                const best = Math.min(...rows.map((y) => y.r.threeYear));
                return (
                  <td
                    key={x.c.id}
                    data-best={
                      (rows.length > 1 && x.r.threeYear === best) || undefined
                    }
                  >
                    <b>{money(x.r.threeYear)}</b>
                    <div
                      className="sd-stack"
                      style={{ width: `${(gross / maxGross) * 100}%` }}
                    >
                      <i
                        style={{
                          flex:
                            x.r.oneTimeCost + x.r.servicesCost + x.r.deployCost,
                          background: "var(--caution)",
                        }}
                      />
                      <i
                        style={{
                          flex: 3 * x.r.annualCost,
                          background: "var(--primary)",
                        }}
                      />
                    </div>
                    <small className="text-subtle-foreground">
                      gross {money(gross)} − displaced{" "}
                      {money(2 * x.r.displacedAnnual)}
                    </small>
                  </td>
                );
              })}
            </tr>
            {line(
              "Delivery (critical path)",
              (r) => r.weeks,
              (v) => `~${v} weeks`,
            )}
            <tr>
              <th scope="row">Critical path</th>
              {rows.map((x) => (
                <td key={x.c.id}>
                  <div className="sd-track">
                    <i style={{ width: `${(x.r.weeks / maxWeeks) * 100}%` }} />
                  </div>
                  <small className="text-subtle-foreground">
                    {x.r.criticalPath.map(label).join(" → ") || "—"}
                  </small>
                </td>
              ))}
            </tr>
            {line(
              "Ops workforce",
              (r) => r.opsFte,
              (v, r) => (
                <>
                  {v.toFixed(1)} FTE{" "}
                  <small className="text-subtle-foreground">
                    ({v - r.currentOpsFte > 0 ? "+" : ""}
                    {(v - r.currentOpsFte).toFixed(1)} vs today)
                  </small>
                </>
              ),
            )}
            {line(
              "Custom integrations",
              (r) => r.integrations,
              (v) => v,
            )}
            <tr>
              <th scope="row">Existing technology</th>
              {rows.map((x) => (
                <td key={x.c.id}>
                  {x.r.estate
                    .filter((e) => e.status !== "retained")
                    .map((e) => (
                      <span
                        key={e.componentId}
                        className="sd-chip mr-1 mb-1"
                        data-tone={
                          e.status === "replaced" ? "caution" : "critical"
                        }
                      >
                        {e.status === "replaced" ? "Replaces" : "Eliminates"}{" "}
                        {e.name}
                      </span>
                    ))}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Checks</th>
              {rows.map((x) => (
                <td key={x.c.id}>
                  {x.r.conflicts.map((c) => (
                    <span
                      key={c.componentId}
                      className="sd-chip mr-1 mb-1"
                      data-tone="critical"
                    >
                      {c.message}
                    </span>
                  ))}
                  {x.r.unestimated.length ? (
                    <span className="sd-chip mr-1" data-tone="caution">
                      {x.r.unestimated.length} not estimated
                    </span>
                  ) : null}
                  {!x.r.conflicts.length && !x.r.unestimated.length ? (
                    <span className="sd-chip" data-tone="positive">
                      None
                    </span>
                  ) : null}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </Shell>
  );
}

export function PromoteDialog({
  open,
  onOpenChange,
  doc,
  combinationId,
  techs,
  onPromote,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  doc: CanvasContent;
  combinationId: string | null;
  techs: ReadonlyMap<string, TechRef>;
  onPromote: (componentIds: string[]) => Promise<void>;
}) {
  const combo =
    doc.combinations.find((c) => c.id === combinationId) ?? doc.combinations[0];
  const items = doc.components
    .filter((c) => inLayer(c.layer, "target"))
    .map((c) => ({ c, o: selectedOption(c, combo) }))
    .filter((x) => x.o && !x.o.keepsCurrent);
  const fresh = items.filter((x) => !x.o!.technologyId);
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const chosen = picked ?? new Set(fresh.map((x) => x.c.id));
  const [busy, setBusy] = useState(false);
  return (
    <Shell
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setPicked(null);
      }}
      title={`Promote ${combo?.name ?? "this design"} to the plan`}
      description="The design stays a sandbox. Promoting creates Technology candidates for the new products you tick, with this design's estimates. They join no scenario, budget or roadmap until you add them there."
    >
      <ul className="sd-promote">
        {fresh.map(({ c, o }) => (
          <li key={c.id}>
            <label>
              <input
                type="checkbox"
                checked={chosen.has(c.id)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(c.id);
                  else next.delete(c.id);
                  setPicked(next);
                }}
              />
              <span>
                <b>{o!.name}</b> for {c.label}
                <small>
                  Create a Technology candidate · {money(o!.annualCost)}/yr ·{" "}
                  {money((o!.oneTimeCost ?? 0) + (o!.servicesCost ?? 0))}{" "}
                  one-time
                </small>
              </span>
            </label>
          </li>
        ))}
        {items
          .filter((x) => x.o!.technologyId)
          .map(({ c, o }) => (
            <li key={c.id} className="text-muted-foreground">
              <span className="sd-chip" data-tone="positive">
                Linked
              </span>{" "}
              {techs.get(o!.technologyId!)?.title ?? o!.name} for {c.label} is
              already in Technology.
            </li>
          ))}
        {!items.length ? (
          <li className="text-muted-foreground">
            Nothing in this combination needs promoting.
          </li>
        ) : null}
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <Dialog.Close render={<Button variant="outline" />}>
          Cancel
        </Dialog.Close>
        <Button
          disabled={!chosen.size || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onPromote([...chosen]);
              onOpenChange(false);
              setPicked(null);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? "Promoting…"
            : `Create ${chosen.size} Technology candidate${chosen.size === 1 ? "" : "s"}`}
        </Button>
      </div>
    </Shell>
  );
}
