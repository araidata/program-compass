"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AssessmentFields,
  type Value,
} from "@/components/workforce/assessment-fields";
import {
  assessmentValues,
  productiveHours,
  type WorkforceAssessment,
} from "@/lib/domain/workforce-assessment";

const sections = [
  ["capacity", "Working hours and deductions"],
  ["organization", "Organization profile"],
  ["budget", "Budget"],
  ["planning_policy", "Staffing policy"],
  ["governance", "Governance context"],
  ["technology_context", "Technology context"],
] as const;

/**
 * The source model's planning assumptions (hours, deductions, budget,
 * organization profile, staffing policy, context and provenance) in one form.
 * Roles, workload and scenarios stay in Workforce → Source model.
 */
export function WorkforceAssumptionSettings({
  initial,
}: {
  initial: WorkforceAssessment[];
}) {
  const router = useRouter();
  const [records, setRecords] = useState(initial);
  const [selected, setSelected] = useState(
    initial.find((a) => a.active)?.id ?? initial[0]?.id ?? "",
  );
  const [draft, setDraft] = useState(records.find((a) => a.id === selected));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  if (!draft)
    return (
      <section className="rounded-lg border bg-card p-5 text-dense">
        No workforce source model exists yet, so there are no workforce
        assumptions to edit.
      </section>
    );
  const v = draft.values;
  const hours = productiveHours(v.capacity);
  function update(values: typeof v) {
    // Keep the stored figure in step with the deductions that drive it.
    values = {
      ...values,
      capacity: {
        ...values.capacity,
        productive_hours: productiveHours(values.capacity),
      },
    };
    setDraft((d) => (d ? { ...d, values } : d));
    setStatus("");
  }
  async function save() {
    if (!draft) return;
    setError("");
    setStatus("");
    const parsed = assessmentValues.safeParse(draft.values);
    if (!parsed.success) {
      setError(
        parsed.error.issues
          .map(
            (i) => `${i.path.join(" › ").replaceAll("_", " ")}: ${i.message}`,
          )
          .join("; "),
      );
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/workforce/assessments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          title: draft.title,
          active: draft.active,
          values: parsed.data,
          revision: draft.revision,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(result?.error?.message ?? "Unable to save");
      const saved = { ...draft, ...result.data, values: parsed.data };
      setRecords((rows) => rows.map((a) => (a.id === saved.id ? saved : a)));
      setDraft(saved);
      setStatus("Workforce assumptions saved.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="space-y-4 rounded-lg border bg-card p-5"
      aria-labelledby="workforce-assumptions-heading"
    >
      <div>
        <h2 id="workforce-assumptions-heading" className="text-section">
          Workforce assumptions
        </h2>
        <p className="mt-1 text-dense text-muted-foreground">
          Source assumptions behind workforce capacity and the staffing case.
          Productive hours per FTE are gross hours minus the deductions; they
          are the default capacity for every position without its own figure.
          Roles, workload and scenarios are edited in Workforce → Source model
          &amp; sensitivity.
        </p>
      </div>
      <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          {records.length > 1 && (
            <label className="block text-dense font-medium">
              Source model
              <select
                className="form-input mt-1 block w-80"
                value={selected}
                onChange={(e) => {
                  setRecords((rows) =>
                    rows.map((a) => (a.id === draft.id ? draft : a)),
                  );
                  setSelected(e.target.value);
                  setDraft(records.find((a) => a.id === e.target.value));
                  setStatus("");
                  setError("");
                }}
              >
                {records.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                    {a.active ? "" : " (archived)"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-dense font-medium">
            Source model name
            <input
              className="form-input mt-1 block w-96"
              value={draft.title}
              maxLength={200}
              onChange={(e) => {
                setDraft({ ...draft, title: e.target.value });
                setStatus("");
              }}
            />
          </label>
          <label className="flex items-center gap-2 pb-2 text-dense">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
            />
            Active source model
          </label>
        </div>
        <p className="rounded-md bg-muted px-3 py-2 text-dense">
          Productive hours per FTE:{" "}
          <strong>{hours.toLocaleString("en-US")}</strong> ={" "}
          {v.capacity.gross_hours.toLocaleString("en-US")} gross −{" "}
          {v.capacity.holidays} holidays − {v.capacity.vacation} vacation −{" "}
          {v.capacity.sick} sick − {v.capacity.training} training −{" "}
          {v.capacity.administration} administration.
        </p>
        {sections.map(([key, title], index) => (
          <details key={key} className="pc-disclosure" open={index === 0}>
            <summary>{title}</summary>
            <div className="mt-3">
              <AssessmentFields
                value={v[key] as Value}
                onChange={(next) => update({ ...v, [key]: next } as typeof v)}
                readOnly={busy}
              />
            </div>
          </details>
        ))}
        <details className="pc-disclosure">
          <summary>Source and effective date</summary>
          <div className="mt-3">
            <AssessmentFields
              value={{ source: v.source, effective_date: v.effective_date }}
              onChange={(next) =>
                update({ ...v, ...(next as object) } as typeof v)
              }
              readOnly={busy}
            />
          </div>
        </details>
        {error && (
          <p role="alert" className="text-dense text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={busy}>
            Save workforce assumptions
          </Button>
          <p role="status" aria-live="polite" className="text-dense">
            {status}
          </p>
        </div>
      </fieldset>
    </section>
  );
}
