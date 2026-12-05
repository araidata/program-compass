"use client";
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
  revision: initialRevision,
}: {
  initial?: WorkforceConfiguration;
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
