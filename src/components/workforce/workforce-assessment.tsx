"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AssessmentFields, type Value } from "./assessment-fields";
import {
  assessmentValues,
  staffingProjection,
  staffingPlan,
  demandProjection,
  productiveHours,
  type WorkforceAssessment,
} from "@/lib/domain/workforce-assessment";
import { downloadCsv } from "@/lib/domain/csv";

const money = (v: string | null) =>
  v === null
    ? "Incomplete"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      }).format(Number(v));
const number = (v: number | null) =>
  v === null
    ? "Unknown"
    : v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const readable = (value: string) => value.replaceAll("_", " ");
export function WorkforceAssessmentPanel({
  initial,
  canEdit,
  capabilities,
  people,
}: {
  initial: WorkforceAssessment[];
  canEdit: boolean;
  capabilities: { id: string; code: string; name: string }[];
  people: { id: string; name: string }[];
}) {
  const [records, setRecords] = useState(initial);
  const [selected, setSelected] = useState(
    initial.find((a) => a.active)?.id ?? initial[0]?.id ?? "",
  );
  const record = records.find((a) => a.id === selected);
  const [draft, setDraft] = useState(record);
  const [tab, setTab] = useState("comparison");
  const [scenarioId, setScenarioId] = useState("");
  const [horizon, setHorizon] = useState(3);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  if (!draft)
    return (
      <p className="rounded-lg border bg-card p-4 text-dense">
        No workforce planning assessment is available in this cycle. Existing
        roster and workload tools remain available.
      </p>
    );
  const v = draft.values;
  const draftTitle = draft.title;
  const parsed = assessmentValues.safeParse(v);
  const scenario =
    v.scenarios.find((s) => s.id === scenarioId) ??
    v.scenarios.find(
      (s) => !s.conditional && s.additional_role_ids.length === 0,
    ) ??
    v.scenarios[0];
  const projection = staffingProjection(v, scenario.additional_role_ids);
  const plan = staffingPlan(v);
  const workload = demandProjection(v, scenario.additional_role_ids);
  function update(values: typeof v) {
    if (values.budget.fiscal_year !== v.budget.fiscal_year) {
      const delta = values.budget.fiscal_year - v.budget.fiscal_year;
      values = {
        ...values,
        phase_plan: values.phase_plan.map((p) => ({
          ...p,
          year: p.year + delta,
        })),
        roles: values.roles.map((r) => ({
          ...r,
          hiring_year: r.hiring_year === null ? null : r.hiring_year + delta,
        })),
      };
    }
    setDraft((d) => (d ? { ...d, values } : d));
    setMessage("");
  }
  function fields(
    value: unknown,
    change: (value: Value) => void,
    readOnly = false,
    name = "",
  ) {
    return (
      <AssessmentFields
        value={value as Value}
        name={name}
        onChange={change}
        readOnly={!canEdit || busy || readOnly}
        options={{
          "Reports to": v.roles.map((r) => ({ id: r.id, label: r.title })),
          "Role id": v.roles.map((r) => ({ id: r.id, label: r.title })),
          "Owner id": people.map((p) => ({ id: p.id, label: p.name })),
          Pillar: ["Leadership", "SecOps", "SAE", "GRC"].map((id) => ({
            id,
            label: id,
          })),
          "Justification basis": [
            "workload",
            "capability",
            "risk",
            "leadership",
          ].map((id) => ({ id, label: id })),
          Confidence: ["low", "medium", "high"].map((id) => ({
            id,
            label: id,
          })),
        }}
      />
    );
  }
  async function save(copy = false) {
    if (!draft || busy) return;
    setError("");
    setMessage("");
    if (!parsed.success) {
      setError(
        parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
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
          id: copy ? null : draft.id,
          ...(copy ? { templateId: draft.id } : {}),
          title: copy ? `${draft.title} — source copy` : draft.title,
          active: draft.active,
          values: parsed.data,
          revision: draft.revision,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Save failed");
      const saved = {
        ...draft,
        ...result.data,
        title: copy ? `${draft.title} — source copy` : draft.title,
        values: parsed.data,
      };
      setRecords((previous) =>
        copy
          ? [saved, ...previous]
          : previous.map((a) => (a.id === saved.id ? saved : a)),
      );
      setDraft(saved);
      setSelected(saved.id);
      setMessage(copy ? "Source model copied" : "Source model saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }
  function exportPlan() {
    downloadCsv("workforce-staffing-plan.csv", [
      [
        "Assessment",
        "Year",
        "Evidence status",
        "FTE",
        "Incremental salary",
        "Incremental loaded",
        "Security budget",
        "Capacity ceiling",
        "Delivery hours",
        "Protected strategy hours",
      ],
      ...plan
        .slice(0, horizon)
        .map((p) => [
          draftTitle,
          p.year,
          p.status,
          p.fte,
          p.salary,
          p.loaded,
          p.security,
          p.capacityCeiling,
          p.delivery,
          p.strategic,
        ]),
    ]);
  }
  return (
    <fieldset
      disabled={busy}
      aria-label="Workforce source assumptions"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-end gap-3 print-hidden">
        <label className="flex-1">
          Source model
          <select
            className="form-input mt-1 w-full"
            value={selected}
            disabled={busy}
            onChange={(e) => {
              const next = records.find((a) => a.id === e.target.value);
              setRecords((previous) =>
                previous.map((a) => (a.id === draft.id ? draft : a)),
              );
              setSelected(e.target.value);
              setDraft(next);
              setError("");
              setMessage("");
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
        {canEdit && (
          <>
            <Button disabled={busy} onClick={() => save()}>
              Save source model
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => save(true)}
            >
              Copy source model
            </Button>
          </>
        )}
        <Button variant="outline" onClick={exportPlan}>
          Export staffing plan
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          Print
        </Button>
      </div>
      <h2 className="text-section">{draft.title}</h2>
      <p className="text-dense text-muted-foreground">
        Preferred planning target: {v.planning_policy.preferred_target_fte} FTE,
        subject to evidence. Baseline is reconstructed; occupancy and approved
        headcount require HR reconciliation. Conditional expansion{" "}
        {v.conditional_expansion.intermediate_range.join("–")} /{" "}
        {v.conditional_expansion.expanded_range.join("–")} FTE requires
        demonstrated demand. The ceiling is illustrative.
      </p>
      <p className="text-meta text-muted-foreground">
        This secondary source model preserves the imported assumptions and
        sensitivity calculations. Edit the connected positions,
        responsibilities, technology and funding scenarios in the main planning
        views to change the program assessment. Saving this source model changes
        its own inputs.
      </p>
      {error && (
        <p role="alert" className="text-dense text-destructive">
          {error}
        </p>
      )}
      <p role="status" className="text-dense">
        {message}
      </p>
      <div className="print-hidden flex flex-wrap gap-1 border-b pb-2">
        {[
          ["comparison", "Scenarios & plans"],
          ["roles", "Roles & reporting"],
          ["assumptions", "Assumptions & context"],
          ["demand", "Workload & capacity"],
          ["source", "Source & evidence"],
        ].map(([id, name]) => (
          <Button
            key={id}
            size="sm"
            variant={tab === id ? "secondary" : "ghost"}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {name}
          </Button>
        ))}
      </div>
      {tab === "comparison" && (
        <>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="pc-table">
              <caption className="text-left text-dense">
                Calculated annualized alternatives; proposed or illustrative,
                never validated requirements
              </caption>
              <thead>
                <tr>
                  {[
                    "Scenario / status",
                    "FTE",
                    "Added salary",
                    "Added loaded cost",
                    "Security budget",
                    "Ceiling hours",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {v.scenarios
                  .filter((s) => s.active)
                  .map((s) => {
                    const p = staffingProjection(v, s.additional_role_ids);
                    return (
                      <tr key={s.id}>
                        <th className="text-left">
                          {s.title ?? readable(s.id)}
                          <p className="text-meta font-normal">
                            {readable(s.status)}
                            {s.conditional ? " · Conditional stress case" : ""}
                          </p>
                        </th>
                        <td>{number(p.fte)}</td>
                        <td>{money(p.salary)}</td>
                        <td>{money(p.loaded)}</td>
                        <td>{money(p.security)}</td>
                        <td>{number(p.capacityCeiling)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <label>
            Inspect scenario
            <select
              className="form-input mt-1 w-72"
              value={scenario.id}
              onChange={(e) => setScenarioId(e.target.value)}
            >
              {v.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title ?? readable(s.id)}
                  {s.active ? "" : " (archived)"}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-4 gap-3">
            {[
              [
                "Fixed IT denominator",
                `${projection.fixedItPercent ?? "Unknown"}%`,
              ],
              [
                "Expanded IT denominator",
                `${projection.expandedItPercent ?? "Unknown"}%`,
              ],
              [
                "Transactional capacity ceiling",
                `${number(projection.delivery)} h`,
              ],
              [
                "Protected strategy capacity",
                `${number(projection.strategic)} h`,
              ],
            ].map(([label, value]) => (
              <div className="rounded-lg border bg-card px-4 py-3" key={label}>
                <p className="text-meta text-muted-foreground">{label}</p>
                <p className="mt-1 text-metric font-semibold tabular">
                  {value}
                </p>
              </div>
            ))}
          </div>
          <details className="pc-disclosure">
            <summary>
              Context ratios — scope and source validation required
            </summary>
            <dl className="mt-3 grid grid-cols-3 gap-3">
              {[
                ["Users/FTE", projection.usersPerFte],
                ["Endpoints/FTE", projection.endpointsPerFte],
                ["Servers/FTE", projection.serversPerFte],
                ["Departments/FTE (minimum)", projection.departmentsPerFte],
                ["FTE/1,000 users", projection.ftePer1000Users],
                [
                  "Security/IT headcount %",
                  projection.securityItHeadcountPercent,
                ],
                ["Spending/user", projection.spendingPerUser],
                ["Spending/endpoint", projection.spendingPerEndpoint],
              ].map(([name, value]) => (
                <div key={String(name)}>
                  <dt className="text-meta">{name}</dt>
                  <dd>
                    {typeof value === "number"
                      ? number(value)
                      : (value ?? "Unknown")}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
          {canEdit && (
            <details className="pc-disclosure">
              <summary>Edit selected scenario and role selections</summary>
              <div className="mt-3 space-y-3">
                {fields(
                  {
                    id: scenario.id,
                    title: scenario.title ?? readable(scenario.id),
                    status: scenario.status,
                    active: scenario.active,
                    conditional: scenario.conditional,
                  },
                  (next) =>
                    update({
                      ...v,
                      scenarios: v.scenarios.map((s) =>
                        s.id === scenario.id
                          ? { ...s, ...(next as object) }
                          : s,
                      ),
                    }),
                )}
                <p className="text-meta">
                  Conditional roles stay in conditional scenarios. Proposed or
                  approved conditional selections require demand, service
                  impact, alternatives, funding and approval below. An
                  illustrative stress case authorizes no hires.
                </p>
                {v.roles
                  .filter((r) => r.additional_fte || r.conditional_fte)
                  .map((r) => (
                    <label key={r.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={scenario.additional_role_ids.includes(r.id)}
                        onChange={(e) =>
                          update({
                            ...v,
                            scenarios: v.scenarios.map((s) =>
                              s.id === scenario.id
                                ? {
                                    ...s,
                                    additional_role_ids: e.target.checked
                                      ? [...s.additional_role_ids, r.id]
                                      : s.additional_role_ids.filter(
                                          (id) => id !== r.id,
                                        ),
                                  }
                                : s,
                            ),
                          })
                        }
                      />
                      {r.title}
                      {r.conditional_fte ? " (conditional)" : ""}
                    </label>
                  ))}
                <Button
                  variant="outline"
                  onClick={() => {
                    const id = `scenario-${crypto.randomUUID()}`;
                    update({
                      ...v,
                      scenarios: [
                        ...v.scenarios,
                        {
                          ...structuredClone(scenario),
                          id,
                          title: `${scenario.title ?? readable(scenario.id)} alternative`,
                        },
                      ],
                    });
                    setScenarioId(id);
                  }}
                >
                  Add scenario alternative
                </Button>
                {v.scenarios.length > 1 && (
                  <Button
                    variant="destructive"
                    className="ml-2"
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Remove scenario "${scenario.title ?? readable(scenario.id)}"? Save the source model to keep the change.`,
                        )
                      )
                        return;
                      update({
                        ...v,
                        scenarios: v.scenarios.filter(
                          (s) => s.id !== scenario.id,
                        ),
                      });
                      setScenarioId("");
                    }}
                  >
                    Remove this scenario
                  </Button>
                )}
              </div>
            </details>
          )}
          <div className="flex items-center gap-3">
            <h3 className="font-semibold">One editable staffing plan</h3>
            <label>
              Horizon
              <select
                className="form-input mt-1 w-72"
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
              >
                <option value={3}>Three years</option>
                <option value={5}>Five years</option>
              </select>
            </label>
          </div>
          <table className="pc-table">
            <thead>
              <tr>
                {[
                  "Fiscal year",
                  "Status",
                  "FTE",
                  "Added salary",
                  "Added loaded cost",
                  "Security budget",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.slice(0, horizon).map((p) => (
                <tr key={p.year}>
                  <th>{p.year}</th>
                  <td>{readable(p.status)}</td>
                  <td>{p.fte}</td>
                  <td>{money(p.salary)}</td>
                  <td>{money(p.loaded)}</td>
                  <td>{money(p.security)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-meta text-muted-foreground">
            Annualized recurring costs; existing benefits treatment is
            unverified. Incremental benefits apply only to added salaries. Years
            four and five are holds for reassessment. Management and protected
            architecture allocations reduce transactional delivery; all capacity
            is theoretical, not actual available capacity.
          </p>
          {canEdit && (
            <details className="pc-disclosure">
              <summary>Edit hiring phases</summary>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {v.roles
                  .filter((r) => r.additional_fte && !r.conditional_fte)
                  .map((r) => (
                    <label key={r.id}>
                      {r.title}
                      <select
                        className="form-input mt-1 w-full"
                        value={
                          v.phase_plan.find((p) =>
                            p.additional_role_ids.includes(r.id),
                          )?.year ?? ""
                        }
                        onChange={(e) => {
                          const year = e.target.value
                            ? Number(e.target.value)
                            : null;
                          update({
                            ...v,
                            roles: v.roles.map((x) =>
                              x.id === r.id ? { ...x, hiring_year: year } : x,
                            ),
                            phase_plan: v.phase_plan.map((p) => ({
                              ...p,
                              additional_role_ids: [
                                ...p.additional_role_ids.filter(
                                  (id) => id !== r.id,
                                ),
                                ...(p.year === year ? [r.id] : []),
                              ],
                            })),
                          });
                        }}
                      >
                        <option value="">Deferred / unscheduled</option>
                        {v.phase_plan.map((p) => (
                          <option key={p.year} value={p.year}>
                            {p.year}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
              </div>
            </details>
          )}
        </>
      )}
      {tab === "roles" && (
        <div className="space-y-3">
          <p className="text-dense">
            Role groups preserve the three pillars; Leadership is
            cross-functional. Reporting lines are proposed positions,
            independent of actual person reporting. Principal Architect is
            technical lead; Deputy initially oversees SAE. CISO reports to CPO.
          </p>
          {v.roles.map((r, i) => (
            <details key={r.id} className="pc-disclosure">
              <summary className="cursor-pointer font-medium">
                {r.title} · {r.pillar} · {readable(r.status)} · baseline{" "}
                {r.current_fte} / proposed +{r.additional_fte}
                {r.conditional_fte
                  ? ` / conditional +${r.conditional_fte}`
                  : ""}
              </summary>
              <div className="mt-3 space-y-3">
                <p className="text-dense">
                  Reports to:{" "}
                  {v.roles.find((x) => x.id === r.reports_to)?.title ??
                    "External leadership / not assigned"}
                </p>
                {fields(r, (next) =>
                  update({
                    ...v,
                    roles: v.roles.map((x, j) =>
                      i === j
                        ? {
                            ...(next as typeof r),
                            target_fte:
                              (next as typeof r).current_fte +
                              (next as typeof r).additional_fte,
                          }
                        : x,
                    ),
                  }),
                )}
                <label className="block text-dense">
                  Capability drivers
                  <select
                    multiple
                    className="form-input mt-1 h-36 w-full"
                    value={r.capability_ids}
                    disabled={!canEdit || busy}
                    onChange={(e) =>
                      update({
                        ...v,
                        roles: v.roles.map((x, j) =>
                          i === j
                            ? {
                                ...x,
                                capability_ids: [
                                  ...e.target.selectedOptions,
                                ].map((o) => o.value),
                              }
                            : x,
                        ),
                      })
                    }
                  >
                    {capabilities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                {canEdit && v.roles.length > 1 && (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Remove role "${r.title}"? Save the source model to keep the change.`,
                        )
                      )
                        return;
                      update({
                        ...v,
                        roles: v.roles
                          .filter((x) => x.id !== r.id)
                          .map((x) =>
                            x.reports_to === r.id
                              ? { ...x, reports_to: r.reports_to }
                              : x,
                          ),
                        phase_plan: v.phase_plan.map((p) => ({
                          ...p,
                          additional_role_ids: p.additional_role_ids.filter(
                            (id) => id !== r.id,
                          ),
                        })),
                        scenarios: v.scenarios.map((s) => ({
                          ...s,
                          additional_role_ids: s.additional_role_ids.filter(
                            (id) => id !== r.id,
                          ),
                        })),
                      });
                    }}
                  >
                    Remove role
                  </Button>
                )}
              </div>
            </details>
          ))}
          {canEdit && (
            <Button
              variant="outline"
              onClick={() => {
                const base =
                  v.roles.find((r) => r.additional_fte > 0) ?? v.roles[0];
                update({
                  ...v,
                  roles: [
                    ...v.roles,
                    {
                      ...structuredClone(base),
                      id: crypto.randomUUID(),
                      title: "New proposed position",
                      status: "proposed_not_approved",
                      target_title: "New proposed position",
                      current_fte: 0,
                      additional_fte: 1,
                      target_fte: 1,
                      conditional_fte: 0,
                      hiring_year: null,
                      incremental_annual_salary: null,
                      justification: "",
                      responsibilities: "",
                      reports_to: null,
                      capability_ids: [],
                      management_share: 0,
                      protected_strategy_share: 0,
                    },
                  ],
                });
              }}
            >
              Add proposed role
            </Button>
          )}
        </div>
      )}
      {tab === "assumptions" && (
        <div className="space-y-3">
          {fields({ title: draft.title, active: draft.active }, (next) =>
            setDraft({ ...draft, ...(next as object) }),
          )}
          {(
            [
              "organization",
              "budget",
              "capacity",
              "governance",
              "technology_context",
              "planning_policy",
            ] as const
          ).map((key) => (
            <details key={key} className="pc-disclosure">
              <summary className="capitalize">
                {key.replaceAll("_", " ")}
              </summary>
              <div className="mt-3">
                {fields(v[key], (next) => update({ ...v, [key]: next }))}
              </div>
            </details>
          ))}
          <p className="text-dense">
            Calculated productive hours: {number(productiveHours(v.capacity))}.
            Source productive-hours figure is retained for provenance;
            deductions drive calculations. Source, period and evidence status
            apply to all assumptions unless a role or activity supplies a more
            specific source.
          </p>
          {fields(
            { source: v.source, effective_date: v.effective_date },
            (next) => update({ ...v, ...(next as object) }),
          )}
        </div>
      )}
      {tab === "demand" && (
        <div className="space-y-3">
          <p className="text-dense">
            Unique work is entered once across capabilities. Provider reductions
            require verified distinct hours and a source. Role share is a
            fraction of that role group&apos;s productive capacity; allocations
            are bounded across all work in the same year. Use a common work
            identity for shared reviews and threat models. Actual capacity
            remains in the existing dated-incumbent capacity workspace.
          </p>
          <label>
            Capacity scenario
            <select
              className="form-input mt-1 w-72"
              value={scenario.id}
              onChange={(e) => setScenarioId(e.target.value)}
            >
              {v.scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}
                </option>
              ))}
            </select>
          </label>
          <table className="pc-table">
            <thead>
              <tr>
                {[
                  "Work / evidence",
                  "Year",
                  "Gross hours",
                  "Net internal",
                  "Required FTE",
                  "Allocated hours",
                  "Gap hours",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {workload.map((w) => (
                <tr key={w.id}>
                  <th className="text-left">
                    {w.name}
                    <p className="text-meta font-normal">
                      {w.status} · {w.source}
                    </p>
                  </th>
                  <td>{w.year}</td>
                  <td>{number(w.gross)}</td>
                  <td>{number(w.net)}</td>
                  <td>{number(w.requiredFte)}</td>
                  <td>{number(w.capacity)}</td>
                  <td>{number(w.gap)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!workload.length && (
            <p>
              No measured or forecast demand entered. The preferred target has
              not been workload-validated.
            </p>
          )}
          {v.demand.map((d, i) => (
            <details key={i} className="pc-disclosure">
              <summary>{d.name}</summary>
              <div className="mt-3">
                {fields(d, (next) =>
                  update({
                    ...v,
                    demand: v.demand.map((x, j) =>
                      i === j ? (next as typeof d) : x,
                    ),
                  }),
                )}
              </div>
              {canEdit && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    update({ ...v, demand: v.demand.filter((_, j) => i !== j) })
                  }
                >
                  Remove activity
                </Button>
              )}
            </details>
          ))}
          {canEdit && (
            <Button
              variant="outline"
              onClick={() =>
                update({
                  ...v,
                  demand: [
                    ...v.demand,
                    {
                      id: crypto.randomUUID(),
                      name: "New unique activity",
                      capability_ids: [],
                      status: "forecast",
                      year: v.budget.fiscal_year,
                      volume: null,
                      hours_per_activity: null,
                      fixed_hours: null,
                      provider_hours: null,
                      provider_verified: false,
                      provider_source: "",
                      source: "Organization estimate — validation pending",
                      owner_id: null,
                      confidence: "low",
                      dependencies: "",
                      allocations: [],
                    },
                  ],
                })
              }
            >
              Add unique workload
            </Button>
          )}
          <details className="pc-disclosure">
            <summary>
              Illustrative sensitivity examples — excluded from default demand
            </summary>
            {v.workload_examples.map((w) => (
              <p key={w.capability} className="my-3 text-dense">
                {w.capability}:{" "}
                {number(
                  w.activities.reduce(
                    (s, a) =>
                      s + a.volume * a.hours_per_activity + a.fixed_hours,
                    0,
                  ),
                )}{" "}
                hours / {number(productiveHours(v.capacity))} ={" "}
                {number(
                  w.activities.reduce(
                    (s, a) =>
                      s + a.volume * a.hours_per_activity + a.fixed_hours,
                    0,
                  ) / productiveHours(v.capacity),
                )}{" "}
                FTE. {w.interpretation}
              </p>
            ))}
            {fields(
              v.workload_examples,
              (next) =>
                update({
                  ...v,
                  workload_examples: next as typeof v.workload_examples,
                }),
              false,
              "Sensitivity examples",
            )}
          </details>
          <details className="pc-disclosure">
            <summary>Reported provider-inclusive activity</summary>
            {fields(v.reported_quarterly_workload, (next) =>
              update({
                ...v,
                reported_quarterly_workload:
                  next as typeof v.reported_quarterly_workload,
              }),
            )}
            <p className="text-meta">
              Annualized alerts{" "}
              {number(v.reported_quarterly_workload.alerts * 4)}; investigations{" "}
              {number(v.reported_quarterly_workload.investigations * 4)}. Raw
              events are not manual labor; these counts do not create internal
              demand hours.
            </p>
          </details>
        </div>
      )}
      {tab === "source" && (
        <div className="space-y-3">
          <p className="text-meta break-all">
            Source SHA-256: {draft.sourceHash}
          </p>
          {fields(v.verification_notes, (next) =>
            update({ ...v, verification_notes: next as string[] }),
          )}
          <p className="text-dense">
            The original specification is retained verbatim, including SOF
            accountabilities and unverified benchmark caveats. Described GRC
            duties do not introduce GRC workflows. No external benchmark is used
            to recommend staffing. Obsolete organization defaults are superseded
            by this source; existing user scenarios and captures remain
            historical records.
          </p>
          <details className="pc-disclosure">
            <summary>
              Original specification and SOF accountabilities (verbatim)
            </summary>
            <pre className="mt-3 whitespace-pre-wrap break-words font-sans text-dense">
              {draft.sourceSpec}
            </pre>
          </details>
        </div>
      )}
    </fieldset>
  );
}
