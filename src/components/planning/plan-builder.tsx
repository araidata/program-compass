"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ScopedLink } from "@/components/scoped-link";
import { useUrlFilters } from "@/components/use-url-filters";
import { useMethods } from "./method-provider";
import { newFinanceDraft } from "./finance-fields";
import {
  InvestmentChart,
  ChartEmpty,
} from "@/components/analytics/decision-charts";
import { DecisionMetric } from "./executive-board";
import { investmentYears, formatMoney } from "@/lib/domain/report-presentation";
import {
  scenarioKinds,
  scenarioReport,
  resourceIdentity,
  type FinanceData,
  type FinanceRow,
  type FinanceKind,
} from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { AlignmentData } from "@/lib/domain/alignment";

const steps = [
  "Define the plan",
  "Choose investments",
  "Sequence delivery",
  "Set funding",
  "Review targets",
  "Review and report",
];
type MemberDraft = {
  included: boolean;
  startDate: string;
  endDate: string;
  deferral: string;
};
type Props = {
  data: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  capabilities: CapabilityView[];
  alignment: AlignmentData;
  selected?: FinanceRow;
  onChange: (data: FinanceData) => void;
};
export function PlanBuilder({
  data,
  planning,
  workforce,
  capabilities,
  alignment,
  selected,
  onChange,
}: Props) {
  const methods = useMethods();
  const { params, setFilters } = useUrlFilters();
  const rawStep = Number(params.get("step") ?? 1);
  const step = Number.isInteger(rawStep)
    ? Math.max(1, Math.min(6, rawStep))
    : 1;
  const initial = params.get("scenario") === "new" ? undefined : selected;
  const [scenarioId, setScenarioId] = useState(initial?.id ?? "");
  const current = data.rows.find((r) => r.id === scenarioId);
  const [definition, setDefinition] = useState<FinanceRow["values"]>(
    () =>
      initial?.values ??
      (newFinanceDraft("scenario", methods, "").values as FinanceRow["values"]),
  );
  const [members, setMembers] = useState<Record<string, MemberDraft>>(() =>
    Object.fromEntries(
      data.rows
        .filter((r) => r.kind === "item" && r.values.scenarioId === initial?.id)
        .map((r) => [
          resourceIdentity(r.values),
          {
            included: Boolean(r.values.included),
            startDate: String(r.values.startDate ?? ""),
            endDate: String(r.values.endDate ?? ""),
            deferral: String(r.values.deferral),
          },
        ]),
    ),
  );
  const [budgets, setBudgets] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      data.rows
        .filter(
          (r) => r.kind === "budget" && r.values.scenarioId === initial?.id,
        )
        .map((r) => [String(r.values.year), String(r.values.amount ?? "")]),
    ),
  );
  const [targets, setTargets] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      data.rows
        .filter(
          (r) => r.kind === "target" && r.values.scenarioId === initial?.id,
        )
        .map((r) => [
          `${r.values.capabilityId}:${r.values.year}`,
          String(r.values.level),
        ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [reloadRequired, setReloadRequired] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const year = Number(definition.startYear);
  const resources = [
    ...planning.rows
      .filter((r) => r.kind === "initiative" || r.kind === "technology")
      .map((r) => ({
        id: r.id,
        key: `${r.kind}:${r.id}`,
        kind: r.kind === "initiative" ? "initiativeId" : "technologyId",
        title: String(r.values.title),
        detail:
          r.kind === "initiative"
            ? `${String(r.values.investmentState)} · ${String(r.values.status)}`
            : `${String(r.values.state)} · ${String(r.values.decision)}`,
        drivers: (r.values.capabilityIds as string[])
          .map((id) => capabilities.find((c) => c.id === id)?.code ?? id)
          .join(", "),
      })),
    ...workforce.positions.map((p) => ({
      id: p.id,
      key: `position:${p.id}`,
      kind: "positionId",
      title: p.title,
      detail: `${p.state} · ${p.annualCost ?? "Cost unknown"} ${p.currency}`,
      drivers: p.justification,
    })),
  ];
  const report = current
    ? scenarioReport(
        data,
        planning,
        workforce,
        capabilities,
        alignment,
        current,
      )
    : null;
  function definitionField(key: string, value: string | number) {
    setDefinition((v) => ({ ...v, [key]: value }));
  }
  function memberField(key: string, patch: Partial<MemberDraft>) {
    setMembers((v) => ({
      ...v,
      [key]: {
        ...(v[key] ?? {
          included: false,
          startDate: "",
          endDate: "",
          deferral: "",
        }),
        ...patch,
      },
    }));
  }
  async function refresh() {
    const r = await fetch("/api/finance", { cache: "no-store" });
    if (!r.ok)
      throw new Error(
        "Saved records could not be refreshed. Reload before retrying.",
      );
    const next: FinanceData = (await r.json()).data;
    onChange(next);
    return next;
  }
  async function saveRow(
    kind: FinanceKind,
    values: FinanceRow["values"],
    existing?: FinanceRow,
  ) {
    const response = await fetch(
      `/api/finance${existing ? "/" + existing.id : ""}`,
      {
        method: existing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          values,
          ...(existing ? { revision: existing.revision } : {}),
        }),
      },
    );
    const payload = await response.json();
    if (!response.ok)
      throw new Error(payload.error?.message ?? "Could not save this step.");
    // A successful write must be refreshed before another save can safely use
    // record identities and revisions. Keep retry disabled if that read fails.
    setReloadRequired(true);
    if (kind === "scenario") {
      setScenarioId(payload.data.id as string);
      setFilters({ scenario: payload.data.id as string });
    }
    const next = await refresh();
    setReloadRequired(false);
    return { next, id: payload.data.id as string };
  }
  async function saveStep(event: React.FormEvent) {
    event.preventDefault();
    if (reloadRequired) return;
    setBusy(true);
    setError("");
    setStatus("");
    let changed = 0;
    try {
      if (step === 1) {
        const saved = await saveRow("scenario", definition, current);
        setScenarioId(saved.id);
        setFilters({ scenario: saved.id, step: "2" });
        setStatus("Plan definition saved. Choose investments next.");
        return;
      }
      if (!current)
        throw new Error("Save the plan definition before adding investments.");
      let latest = data;
      if (step === 2 || step === 3) {
        for (const resource of resources) {
          const value = members[resource.key];
          if (!value) continue;
          const existing = latest.rows.find(
            (r) =>
              r.kind === "item" &&
              r.values.scenarioId === scenarioId &&
              resourceIdentity(r.values) === resource.key,
          );
          if (!value.included && !existing && !value.deferral.trim()) continue;
          if (!value.deferral.trim())
            throw new Error(
              `Enter the consequence of excluding or deferring ${resource.title}.`,
            );
          const values = {
            title: resource.title,
            scenarioId,
            initiativeId: null,
            positionId: null,
            technologyId: null,
            [resource.kind]: resource.id,
            included: value.included,
            startDate: value.startDate || null,
            endDate: value.endDate || null,
            source: String(definition.source),
            deferral: value.deferral,
          };
          if (
            existing &&
            Object.entries(values).every(
              ([key, v]) => existing.values[key] === v,
            )
          )
            continue;
          latest = (await saveRow("item", values, existing)).next;
          changed++;
        }
      }
      if (step === 4) {
        for (let i = 0; i < 5; i++) {
          const y = year + i;
          const amount = budgets[y];
          const existing = latest.rows.find(
            (r) =>
              r.kind === "budget" &&
              r.values.scenarioId === scenarioId &&
              r.values.year === y,
          );
          if (amount === undefined || (!existing && !amount)) continue;
          if (existing && String(existing.values.amount ?? "") === amount)
            continue;
          latest = (
            await saveRow(
              "budget",
              {
                title: `${y} funding limit`,
                scenarioId,
                year: y,
                amount: amount || null,
                source: String(definition.source),
              },
              existing,
            )
          ).next;
          changed++;
        }
      }
      if (step === 5) {
        for (const capability of capabilities.filter((c) => c.applicable)) {
          for (let i = 0; i < 3; i++) {
            const y = year + i;
            const key = `${capability.id}:${y}`;
            const level = targets[key];
            if (level === undefined) continue;
            const existing = latest.rows.find(
              (r) =>
                r.kind === "target" &&
                r.values.scenarioId === scenarioId &&
                r.values.capabilityId === capability.id &&
                r.values.year === y,
            );
            if (!level) {
              if (existing)
                throw new Error(
                  `Keep an explicit level for the saved ${capability.code} ${y} target.`,
                );
              continue;
            }
            if (existing && Number(level) === existing.values.level) continue;
            latest = (
              await saveRow(
                "target",
                {
                  title: `${capability.code} ${y} target`,
                  scenarioId,
                  capabilityId: capability.id,
                  year: y,
                  level: Number(level),
                  source: String(definition.source),
                },
                existing,
              )
            ).next;
            changed++;
          }
        }
      }
      setStatus(
        changed
          ? `${changed} planning records saved. Shared assessments and resources are unchanged.`
          : "Step reviewed. Unknown inputs remain disclosed.",
      );
      setFilters({ step: String(Math.min(6, step + 1)), scenario: scenarioId });
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "Save failed"} Earlier successful saves remain in the plan; unsaved inputs are retained. Review saved records before retrying.`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Guided three-year planning" className="space-y-5">
      <div className="flex items-start justify-between gap-5">
        <div>
          <p className="executive-kicker">Guided planning / Step {step} of 6</p>
          <h2 className="mt-2 text-2xl">{steps[step - 1]}</h2>
          <p className="mt-2 text-muted-foreground">
            Build three detailed years within one five-year horizon. Save each
            step; return to the saved plan at any time.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            setFilters({ view: "plan", step: "", scenario: scenarioId })
          }
        >
          Exit guide
        </Button>
      </div>
      <div className="plan-builder">
        <nav className="builder-steps" aria-label="Plan-building steps">
          {steps.map((name, i) => (
            <button
              key={name}
              type="button"
              disabled={busy || (!scenarioId && i > 0)}
              aria-current={step === i + 1 ? "step" : undefined}
              onClick={() => setFilters({ step: String(i + 1) })}
            >
              {i + 1}. {name}
            </button>
          ))}
        </nav>
        <div className="builder-body decision-panel">
          <form onSubmit={saveStep}>
            <fieldset disabled={busy} className="min-w-0 space-y-5">
              {step === 1 && (
                <>
                  <div className="builder-fields">
                    <label>
                      Plan title
                      <input
                        className="form-input"
                        required
                        maxLength={150}
                        value={String(definition.title)}
                        onChange={(e) =>
                          definitionField("title", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Funding strategy
                      <select
                        className="form-input"
                        value={String(definition.kind)}
                        onChange={(e) =>
                          definitionField("kind", e.target.value)
                        }
                      >
                        {scenarioKinds.map((k) => (
                          <option key={k} value={k}>
                            {k.replaceAll("-", " ")}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      First planning year
                      <input
                        className="form-input"
                        required
                        type="number"
                        min={2000}
                        max={2196}
                        value={year}
                        onChange={(e) =>
                          definitionField("startYear", Number(e.target.value))
                        }
                      />
                    </label>
                    <label>
                      Fiscal year begins
                      <select
                        className="form-input"
                        value={Number(definition.fiscalStartMonth)}
                        onChange={(e) =>
                          definitionField(
                            "fiscalStartMonth",
                            Number(e.target.value),
                          )
                        }
                      >
                        {Array.from({ length: 12 }, (_, i) => (
                          <option value={i + 1} key={i}>
                            {new Intl.DateTimeFormat("en-US", {
                              month: "long",
                              timeZone: "UTC",
                            }).format(new Date(Date.UTC(2027, i, 1)))}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Currency
                      <input
                        className="form-input"
                        required
                        pattern="[A-Z]{3}"
                        maxLength={3}
                        value={String(definition.currency)}
                        onChange={(e) =>
                          definitionField(
                            "currency",
                            e.target.value.toUpperCase(),
                          )
                        }
                      />
                    </label>
                    <label>
                      Planning assumptions
                      <select
                        className="form-input"
                        required
                        value={String(definition.methodVersionId)}
                        onChange={(e) =>
                          definitionField("methodVersionId", e.target.value)
                        }
                      >
                        {data.methods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.effectiveDate} ·{" "}
                            {m.provisional ? "Provisional" : "Reviewed"}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="block">
                    Source, assumptions and planning rationale
                    <textarea
                      className="form-input mt-2"
                      required
                      maxLength={4000}
                      rows={4}
                      value={String(definition.source)}
                      onChange={(e) =>
                        definitionField("source", e.target.value)
                      }
                    />
                  </label>
                  <p className="chart-note">
                    Saving creates or updates a scenario. It does not create an
                    approval or change the shared baseline.
                  </p>
                </>
              )}
              {step === 2 && (
                <>
                  <p>
                    Select existing initiatives and resources. Shared baseline
                    costs remain visible; selecting linked initiatives does not
                    automatically fund their resource needs.
                  </p>
                  {!resources.length && (
                    <ChartEmpty>
                      No shared investments exist yet. Add an initiative,
                      proposed position or technology, then return to this plan.
                    </ChartEmpty>
                  )}
                  <div className="flex gap-4">
                    <ScopedLink href="/roadmap" className="text-link underline">
                      Manage initiatives
                    </ScopedLink>
                    <ScopedLink
                      href="/workforce"
                      className="text-link underline"
                    >
                      Manage positions
                    </ScopedLink>
                    <ScopedLink
                      href="/technology"
                      className="text-link underline"
                    >
                      Manage technology
                    </ScopedLink>
                  </div>
                  {resources.map((r) => (
                    <div className="builder-resource" key={r.key}>
                      <input
                        type="checkbox"
                        aria-label={`Include ${r.title}`}
                        checked={members[r.key]?.included ?? false}
                        onChange={(e) =>
                          memberField(r.key, { included: e.target.checked })
                        }
                      />
                      <div>
                        <strong>{r.title}</strong>
                        <small>
                          {r.detail} ·{" "}
                          {r.drivers ||
                            "Review capability drivers in the source record"}
                        </small>
                        {members[r.key] && (
                          <label className="mt-3 block text-sm">
                            Consequence of exclusion or deferral
                            <textarea
                              className="form-input mt-1"
                              required={members[r.key].included}
                              value={members[r.key].deferral}
                              onChange={(e) =>
                                memberField(r.key, { deferral: e.target.value })
                              }
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {step === 3 && (
                <>
                  <p>
                    Scenario-specific timing changes this plan only. Leave dates
                    blank to use shared resource timing; missing source dates
                    remain visible as constraints.
                  </p>
                  {resources
                    .filter((r) => members[r.key]?.included)
                    .map((r) => (
                      <section key={r.key} className="border-b pb-5">
                        <h3 className="font-semibold">{r.title}</h3>
                        <div className="builder-fields mt-3">
                          <label>
                            Start date
                            <input
                              type="date"
                              className="form-input"
                              value={members[r.key].startDate}
                              onChange={(e) =>
                                memberField(r.key, {
                                  startDate: e.target.value,
                                })
                              }
                            />
                          </label>
                          <label>
                            End / retirement date
                            <input
                              type="date"
                              className="form-input"
                              min={members[r.key].startDate || undefined}
                              value={members[r.key].endDate}
                              onChange={(e) =>
                                memberField(r.key, { endDate: e.target.value })
                              }
                            />
                          </label>
                        </div>
                        <small className="chart-note">
                          Initiative completion does not end recurring service
                          costs.
                        </small>
                      </section>
                    ))}
                  {!Object.values(members).some((m) => m.included) && (
                    <ChartEmpty>
                      No selected investments yet. You may continue with an
                      explicitly incomplete plan or return to choose
                      investments.
                    </ChartEmpty>
                  )}
                  {report && (
                    <div className="board-note">
                      {report.constraints.length} current scenario constraints.
                      Review exact dependencies and deadlines in the final step.
                    </div>
                  )}
                </>
              )}
              {step === 4 && (
                <>
                  <p>
                    Review sourced shared costs and enter funding limits. Blank
                    budgets remain unknown; no currency conversion is applied.
                  </p>
                  {report && report.lines.length > 0 && (
                    <InvestmentChart
                      currency={report.scenario.currency}
                      years={investmentYears(report)}
                    />
                  )}
                  <div className="builder-fields">
                    {Array.from({ length: 5 }, (_, i) => (
                      <label key={i}>
                        {year + i} budget ({i < 3 ? "Detailed" : "Directional"})
                        <input
                          className="form-input"
                          inputMode="decimal"
                          pattern="[0-9]{1,12}(\.[0-9]{1,2})?"
                          placeholder="Not supplied"
                          value={budgets[year + i] ?? ""}
                          onChange={(e) =>
                            setBudgets((v) => ({
                              ...v,
                              [year + i]: e.target.value,
                            }))
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <p className="chart-note">
                    Budget provenance uses the source and rationale saved in
                    step 1.
                  </p>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setFilters({
                        view: "costs",
                        step: "",
                        scenario: scenarioId,
                      })
                    }
                  >
                    Inspect or edit source cost lines
                  </Button>
                </>
              )}
              {step === 5 && (
                <>
                  <p>
                    Current assessments stay unchanged. Set annual targets where
                    needed, or inherit the capability target. Unknown current
                    maturity cannot be projected as zero.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="board-table">
                      <thead>
                        <tr>
                          <th>Capability / current</th>
                          {[0, 1, 2].map((i) => (
                            <th key={i}>{year + i} target</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {capabilities
                          .filter((c) => c.applicable)
                          .map((c) => (
                            <tr key={c.id}>
                              <th className="max-w-xs font-normal">
                                {c.code} · {c.name}
                                <small className="block text-muted-foreground">
                                  Assessed {c.currentLevel ?? "Unknown"} ·
                                  capability target {c.targetLevel ?? "Unknown"}
                                </small>
                              </th>
                              {[0, 1, 2].map((i) => {
                                const key = `${c.id}:${year + i}`;
                                return (
                                  <td key={i}>
                                    <select
                                      className="form-input"
                                      aria-label={`${c.code} ${year + i} target`}
                                      value={targets[key] ?? ""}
                                      onChange={(e) =>
                                        setTargets((v) => ({
                                          ...v,
                                          [key]: e.target.value,
                                        }))
                                      }
                                    >
                                      <option value="">
                                        Inherit {c.targetLevel ?? "unknown"}
                                      </option>
                                      {[0, 1, 2, 3, 4, 5].map((n) => (
                                        <option key={n} value={n}>
                                          {n}
                                        </option>
                                      ))}
                                    </select>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {step === 6 && (
                <>
                  <div
                    className="decision-metrics"
                    style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}
                  >
                    <DecisionMetric
                      label="Plan horizon"
                      value={`${year}–${year + 2}`}
                      detail={`Directional outlook to ${year + 4}`}
                    />
                    <DecisionMetric
                      label="Known five-year investment"
                      value={
                        report?.lines.length
                          ? formatMoney(
                              report.cumulative,
                              report.scenario.currency,
                            )
                          : "Not available"
                      }
                      detail={
                        report?.complete && report.lines.length
                          ? "Entered cost inputs complete"
                          : "Missing or unentered source costs remain incomplete"
                      }
                    />
                  </div>
                  <h3 className="text-lg font-semibold">
                    Review before sharing
                  </h3>
                  <ul className="list-disc space-y-2 pl-5">
                    <li>
                      {report?.members.filter((m) => m.included).length ?? 0}{" "}
                      scenario investments included.
                    </li>
                    <li>
                      {report?.constraints.length ?? 0} returned funding,
                      dependency or deadline conditions.
                    </li>
                    <li>
                      Targets and projections do not change assessed capability
                      maturity.
                    </li>
                    <li>
                      Amounts and rationale remain organizational estimates
                      until reviewed.
                    </li>
                  </ul>
                  {report?.constraints.map((c, i) => (
                    <p className="board-note" key={i}>
                      <strong>{c.type}:</strong> {c.message}
                    </p>
                  ))}
                  <ScopedLink
                    className="inline-flex rounded-lg bg-primary px-5 py-3 font-medium text-primary-foreground"
                    href={`/reports?pack=executive&scenario=${scenarioId}&year=${year}`}
                  >
                    Open executive board brief
                  </ScopedLink>
                  <ScopedLink
                    className="ml-4 text-link underline"
                    href={`/reports?pack=management&scenario=${scenarioId}&year=${year}`}
                  >
                    Open management detail
                  </ScopedLink>
                </>
              )}
            </fieldset>
            {error && (
              <div
                role="alert"
                className="rounded border border-status-bad p-4"
              >
                <p>{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => window.location.reload()}
                >
                  Reload saved plan (discards unsaved inputs)
                </Button>
              </div>
            )}
            <p role="status" aria-live="polite" className="save-status">
              {status}
            </p>
            <div className="builder-actions">
              <Button
                variant="outline"
                type="button"
                disabled={busy || step === 1}
                onClick={() => setFilters({ step: String(step - 1) })}
              >
                Back
              </Button>
              {step < 6 ? (
                <Button type="submit" disabled={busy || reloadRequired}>
                  {busy
                    ? "Saving…"
                    : step === 1
                      ? "Save plan and continue"
                      : "Save step and continue"}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() =>
                    setFilters({ view: "plan", step: "", scenario: scenarioId })
                  }
                >
                  Return to plan workspace
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
