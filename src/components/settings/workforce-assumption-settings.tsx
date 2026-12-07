"use client";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { PlanningBoundary } from "@/lib/domain/planning-boundary";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  emptyWorkforceConfiguration,
  productiveHours,
  workforceConfigurationSchema,
  type WorkforceConfiguration,
} from "@/lib/domain/workforce-configuration";
export function WorkforceAssumptionSettings({
  initial,
  workforce,
  revision: initialRevision,
}: {
  initial?: WorkforceConfiguration;
  workforce: WorkforceData;
  revision: string;
}) {
  const [values, setValues] = useState(initial ?? emptyWorkforceConfiguration);
  const [revision, setRevision] = useState(initialRevision);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const router = useRouter();
  const label = (key: string) =>
    key.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  const boundary = values.defaultPlanningBoundary ?? {
    kind: "enterprise" as const,
  };
  const units = [
    ...(workforce.departments ?? []).map((p) => ({
      ...p,
      kind: "department" as const,
    })),
    ...workforce.pillars.map((p) => ({ ...p, kind: "pillar" as const })),
    ...(workforce.teams ?? []).map((p) => ({ ...p, kind: "team" as const })),
  ];
  const setBoundary = (next: PlanningBoundary) =>
    setValues({ ...values, defaultPlanningBoundary: next });
  async function save() {
    setError("");
    setStatus("");
    const parsed = workforceConfigurationSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join("; "));
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/workforce/configuration", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: parsed.data, revision }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error?.message ?? "Could not save");
      setRevision(result.data.revision);
      setStatus("Workforce assumptions saved.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5">
      <h2 className="text-section">Workforce assumptions</h2>
      <p className="text-dense text-muted-foreground">
        Productive hours are gross hours minus holidays, vacation, sick time,
        training and administration. Positions can override this default. Leave
        unknown values blank.
      </p>
      <fieldset disabled={busy} className="space-y-4">
        <div className="space-y-3">
          <label className="text-dense block">
            Default planning boundary
            <select
              className="form-input mt-1"
              value={
                boundary.kind === "enterprise"
                  ? "enterprise"
                  : `${boundary.kind}:${boundary.id}`
              }
              onChange={(e) => {
                const unit = units.find(
                  (p) => `${p.kind}:${p.id}` === e.target.value,
                );
                setBoundary(
                  unit
                    ? {
                        kind: unit.kind,
                        id: unit.id,
                        sharedPositions: boundary.sharedPositions,
                      }
                    : {
                        kind: "enterprise",
                        sharedPositions: boundary.sharedPositions,
                      },
                );
              }}
            >
              <option value="enterprise">Enterprise</option>
              {units.map((p) => (
                <option key={`${p.kind}:${p.id}`} value={`${p.kind}:${p.id}`}>
                  {p.name} ({p.kind})
                </option>
              ))}
            </select>
          </label>
          <p className="text-dense text-muted-foreground">
            Used for current forecasts and new scenarios. Existing scenarios
            retain their recorded calculation boundary.
          </p>
          <details className="pc-disclosure">
            <summary>Shared position allocations</summary>
            <p className="text-dense text-muted-foreground mt-3">
              Include positions outside the selected boundary at the entered
              fraction. Positions already inside the boundary count once at
              their full allocation.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-4">
              {workforce.positions.map((p) => (
                <label className="text-dense" key={p.id}>
                  {p.title} � shared allocation
                  <input
                    className="form-input mt-1"
                    type="number"
                    min={0.0001}
                    max={1}
                    step={0.0001}
                    placeholder="Excluded"
                    value={
                      boundary.sharedPositions?.find(
                        (x) => x.positionId === p.id,
                      )?.allocation ?? ""
                    }
                    onChange={(e) =>
                      setBoundary({
                        ...boundary,
                        sharedPositions: [
                          ...(boundary.sharedPositions ?? []).filter(
                            (x) => x.positionId !== p.id,
                          ),
                          ...(e.target.value === ""
                            ? []
                            : [
                                {
                                  positionId: p.id,
                                  allocation: Number(e.target.value),
                                },
                              ]),
                        ],
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {Object.entries(values.capacity).map(([key, value]) => (
            <label key={key} className="text-dense">
              {label(key)}
              <input
                className="form-input mt-1"
                type="number"
                min={0}
                max={8784}
                step={0.5}
                value={value ?? ""}
                onChange={(e) =>
                  setValues({
                    ...values,
                    capacity: {
                      ...values.capacity,
                      [key]:
                        e.target.value === "" ? null : Number(e.target.value),
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
        <p className="text-dense">
          Productive hours per FTE:{" "}
          <strong>{productiveHours(values.capacity) ?? "Unknown"}</strong>
        </p>
        {Object.keys(values.budget).length > 0 && (
          <details className="pc-disclosure">
            <summary>Budget configuration</summary>
            <div className="mt-3 grid grid-cols-3 gap-4">
              {Object.entries(values.budget)
                .filter(
                  ([key, value]) =>
                    typeof value === "number" &&
                    !/source|status|evidence/i.test(key),
                )
                .map(([key, value]) => (
                  <label key={key} className="text-dense">
                    {label(key)}
                    <input
                      type="number"
                      className="form-input mt-1"
                      min={0}
                      step="any"
                      value={value as number}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          budget: {
                            ...values.budget,
                            [key]:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                ))}
            </div>
          </details>
        )}
        {error && (
          <p role="alert" className="text-critical">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={busy}>
            Save workforce assumptions
          </Button>
          <p role="status">{status}</p>
        </div>
      </fieldset>
    </section>
  );
}
