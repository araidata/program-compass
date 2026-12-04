"use client";
import { useMethods } from "@/components/planning/method-provider";
import { ScopedLink } from "@/components/scoped-link";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUrlFilters, useHydrated } from "@/components/use-url-filters";
import {
  RecordEditor,
  type RecordDraft,
  type FieldSpec,
} from "@/components/planning/record-editor";
import { Download, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, type Tone } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
import { EmptyState } from "@/components/ui/states";
import {
  DataTable,
  EmptyRow,
  RowHeader,
  Td,
  Th,
  Tr,
} from "@/components/ui/table";
import { SearchField, Toolbar, ViewTabs } from "@/components/ui/toolbar";
import { cn } from "@/lib/utils";
import { useScope } from "@/components/use-scope";
import { withScope } from "@/lib/pillars";
import {
  readiness,
  objectiveCapabilities,
  type ContextData,
  type Objective,
  type Threat,
} from "@/lib/domain/context";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { projectedLevel, type PlanningData } from "@/lib/domain/planning";
import { humanize, stateTone } from "@/lib/presentation/labels";
import { downloadCsv as saveCsv } from "@/lib/domain/csv";

const profileLabels = {
  mission: "Mission",
  sector: "Sector",
  criticalServices: "Critical services",
  dependencies: "Critical dependencies",
  publicSafetyImpact: "Public safety and operational consequences",
  regulatoryDrivers: "Regulatory and business drivers",
  complexityNotes: "Complexity and growth assumptions",
};
export function ContextWorkspace({
  initial,
  capabilities,
  planning,
  canEdit,
  synthetic,
}: {
  initial: ContextData;
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  canEdit: boolean;
  synthetic: boolean;
}) {
  const methods = useMethods();
  const ready = (ids: string[], items: CapabilityView[]) =>
    readiness(ids, items, methods.values);
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const [status, setStatus] = useState("");
  const scope = useScope();
  const router = useRouter();
  const { params, setFilters } = useUrlFilters();
  const hydrated = useHydrated();
  const view = ["objectives", "threats", "matrix", "profile"].includes(
    params.get("view") ?? "",
  )
    ? params.get("view")!
    : "objectives";
  const search = (params.get("search") ?? "").toLowerCase();
  const archived = params.get("archived") === "true";
  function filter(key: string, value: string) {
    setFilters({ [key]: value });
  }
  const inScope = (ids: string[]) =>
    !scope ||
    capabilities.some(
      (c) => ids.includes(c.id) && c.pillarKeys.includes(scope.id),
    );
  const threats = data.threats.filter(
    (t) =>
      (archived || t.active) &&
      `${t.title} ${t.scenario}`.toLowerCase().includes(search) &&
      inScope(t.capabilityIds),
  );
  const objectives = data.objectives.filter(
    (o) =>
      (archived || o.active) &&
      `${o.title} ${o.rationale}`.toLowerCase().includes(search) &&
      inScope(objectiveCapabilities(o, data.threats)),
  );
  const capOptions = capabilities.map((c) => ({
    id: c.id,
    label: `${c.code} · ${c.name}`,
  }));
  const fields: FieldSpec[] =
    draft?.kind === "profile"
      ? Object.entries(profileLabels).map(([key, label]) => ({
          key,
          label,
          type: key === "sector" ? "text" : "textarea",
        }))
      : draft?.kind === "objective"
        ? [
            { key: "title", label: "Objective", required: true },
            {
              key: "rationale",
              label: "Business rationale and planning decision",
              type: "textarea",
            },
            {
              key: "priority",
              label: "Priority (5 highest)",
              type: "number",
              min: 1,
              max: 5,
              required: true,
            },
            {
              key: "ownerId",
              label: "Business owner",
              type: "select",
              options: data.people.map((p) => ({ id: p.id, label: p.name })),
            },
            {
              key: "capabilityIds",
              label: "Capabilities this objective needs",
              type: "multi",
              options: capOptions,
            },
            { key: "active", label: "Active", type: "checkbox" },
          ]
        : [
            { key: "title", label: "Threat title", required: true },
            {
              key: "scenario",
              label: "Business threat scenario",
              type: "textarea",
            },
            {
              key: "likelihood",
              label: "Likelihood estimate (1 low – 5 high)",
              type: "number",
              min: 1,
              max: 5,
            },
            {
              key: "impact",
              label: "Business impact estimate (1 low – 5 high)",
              type: "number",
              min: 1,
              max: 5,
            },
            {
              key: "basis",
              label: "Estimate basis, source and planning consequence",
              type: "textarea",
            },
            {
              key: "objectiveIds",
              label: "Affected objectives",
              type: "multi",
              options: data.objectives.map((o) => ({
                id: o.id,
                label: o.title,
              })),
            },
            {
              key: "capabilityIds",
              label: "Defending capabilities",
              type: "multi",
              options: capOptions,
            },
            { key: "active", label: "Active", type: "checkbox" },
          ];
  function editObjective(o?: Objective) {
    const { id, revision, ...values } = o ?? {
      id: "",
      revision: "",
      title: "",
      rationale: "",
      priority: 3,
      ownerId: null,
      active: true,
      capabilityIds: [],
    };
    setDraft({ kind: "objective", id: id || undefined, revision, values });
  }
  function editThreat(t?: Threat) {
    const { id, revision, ...values } = t ?? {
      id: "",
      revision: "",
      title: "",
      scenario: "",
      likelihood: null,
      impact: null,
      basis: "",
      active: true,
      objectiveIds: [],
      capabilityIds: [],
    };
    setDraft({ kind: "threat", id: id || undefined, revision, values });
  }
  function editProfile() {
    const { id, revision, ...values } = data.profile ?? {
      id: "",
      revision: "",
      mission: null,
      sector: null,
      criticalServices: null,
      dependencies: null,
      publicSafetyImpact: null,
      regulatoryDrivers: null,
      complexityNotes: null,
    };
    setDraft({ kind: "profile", id: id || undefined, revision, values });
  }
  async function saved() {
    setDraft(null);
    setStatus("Saved");
    try {
      const response = await fetch("/api/context", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.data) throw new Error();
      setData(result.data);
      router.refresh();
    } catch {
      setStatus("Saved. Reload to refresh the workspace.");
    }
  }
  /** `via` maps a capability to the threats that added it, shown as a tooltip. */
  function links(ids: string[], via?: Map<string, string[]>) {
    const items = capabilities.filter((c) => ids.includes(c.id));
    if (!items.length)
      return <span className="text-meta text-subtle-foreground">—</span>;
    return (
      <ul className="flex flex-wrap gap-1.5">
        {items.map((c) => {
          const behind =
            c.currentLevel !== null &&
            c.targetLevel !== null &&
            c.currentLevel < c.targetLevel;
          return (
            <li key={c.id}>
              <Link
                className="inline-flex h-6 items-center gap-1.5 rounded-sm border border-hairline bg-muted/40 px-1.5 text-meta hover:border-primary/40 hover:bg-selected"
                href={withScope(`/capabilities?topic=${c.id}`, scope)}
                title={
                  via?.get(c.id)?.length
                    ? `${c.name}. Defending capability for: ${via.get(c.id)!.join("; ")}`
                    : c.name
                }
              >
                <span className="font-mono font-medium">{c.code}</span>
                <span className="max-w-[14rem] truncate">{c.name}</span>
                <span
                  className={cn(
                    "tabular",
                    behind ? "text-caution" : "text-muted-foreground",
                  )}
                >
                  {c.currentLevel ?? "?"} → {c.targetLevel ?? "?"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }
  function downloadCsv(name: string, rows: unknown[][]) {
    const [header, ...body] = rows;
    const at = new Date().toISOString();
    saveCsv(name, [
      [
        ...header,
        "Scope",
        "Exported at (UTC)",
        "Readiness method",
        "Assessment provenance",
      ],
      ...body.map((row) => [
        ...row,
        scope?.name ?? "Enterprise",
        at,
        `${methods.id} (${methods.provisional ? "provisional" : "organization approved"})`,
        synthetic
          ? "Contains synthetic demo assessments"
          : "Recorded assessments",
      ]),
    ]);
  }
  function exportView() {
    if (view === "profile")
      downloadCsv("organization-context.csv", [
        ["Field", "Value"],
        ...Object.entries(profileLabels).map(([key, label]) => [
          label,
          data.profile?.[key as keyof typeof profileLabels],
        ]),
      ]);
    else if (view === "matrix")
      downloadCsv("threat-objective-matrix.csv", [
        ["Threat", ...objectives.map((o) => o.title)],
        ...threats.map((t) => [
          t.title,
          ...objectives.map((o) =>
            t.objectiveIds.includes(o.id) ? "Linked" : "",
          ),
        ]),
      ]);
    else if (view === "threats")
      downloadCsv("business-threats.csv", [
        [
          "ID",
          "Title",
          "Scenario",
          "Likelihood",
          "Impact",
          "Basis",
          "Objectives",
          "Capabilities",
          "Readiness",
          "Missing",
        ],
        ...threats.map((t) => {
          const r = ready(t.capabilityIds, capabilities);
          return [
            t.id,
            t.title,
            t.scenario,
            t.likelihood,
            t.impact,
            t.basis,
            t.objectiveIds.join(";"),
            t.capabilityIds.join(";"),
            r.state,
            r.missing,
          ];
        }),
      ]);
    else
      downloadCsv("business-objectives.csv", [
        [
          "ID",
          "Objective",
          "Rationale",
          "Priority",
          "Owner",
          "Capabilities",
          "Readiness",
          "Weakest",
          "Mean",
          "Missing",
        ],
        ...objectives.map((o) => {
          const ids = objectiveCapabilities(o, data.threats);
          const r = ready(ids, capabilities);
          return [
            o.id,
            o.title,
            o.rationale,
            o.priority,
            data.people.find((p) => p.id === o.ownerId)?.name,
            ids.join(";"),
            r.state,
            r.minimum,
            r.mean,
            r.missing,
          ];
        }),
      ]);
  }
  const readinessTone = (state: string): Tone =>
    state === "Defended (indicative)"
      ? "positive"
      : state === "Partly defended"
        ? "caution"
        : state === "Exposed"
          ? "critical"
          : "muted";
  const needsAttention = objectives.filter(
    (o) =>
      ready(objectiveCapabilities(o, data.threats), capabilities).state !==
      "Defended (indicative)",
  ).length;
  const exposed = objectives.filter(
    (o) =>
      ready(objectiveCapabilities(o, data.threats), capabilities).state ===
      "Exposed",
  ).length;
  return (
    <fieldset
      disabled={!hydrated}
      aria-label="Context workspace"
      className="min-w-0 space-y-6 [overflow-wrap:anywhere]"
    >
      <MetricStrip columns={4} className="print-hidden">
        <Metric label="Business objectives" value={objectives.length} />
        <Metric label="Business threats" value={threats.length} />
        <Metric
          label="Objectives needing attention"
          value={needsAttention}
          detail="Not indicatively defended"
        />
        <Metric
          label="Exposed objectives"
          value={exposed}
          detail={`Weakest capability below ${methods.values.readinessPartial}`}
        />
      </MetricStrip>
      <div className="space-y-3">
        <Toolbar
          actions={
            <>
              <Button variant="outline" size="sm" onClick={exportView}>
                <Download aria-hidden="true" />
                Export CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer aria-hidden="true" />
                Print
              </Button>
              {canEdit && view !== "matrix" && (
                <Button
                  size="sm"
                  onClick={() =>
                    view === "profile"
                      ? editProfile()
                      : view === "threats"
                        ? editThreat()
                        : editObjective()
                  }
                >
                  {view === "profile" ? null : <Plus aria-hidden="true" />}
                  {view === "profile"
                    ? "Edit profile"
                    : view === "threats"
                      ? "Add threat"
                      : "Add objective"}
                </Button>
              )}
            </>
          }
        >
          <ViewTabs
            label="Context view"
            value={view}
            options={[
              { value: "objectives", label: "Objectives" },
              { value: "threats", label: "Business threats" },
              { value: "matrix", label: "Dependencies" },
              { value: "profile", label: "Organization profile" },
            ]}
            onChange={(v) => filter("view", v)}
          />
        </Toolbar>
        {view !== "profile" && (
          <Toolbar>
            <SearchField
              label="Search"
              value={params.get("search") ?? ""}
              onChange={(v) => filter("search", v)}
              placeholder="Search objectives and threats"
            />
            <label className="flex items-center gap-2 text-dense text-muted-foreground">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={archived}
                onChange={(e) =>
                  filter("archived", e.target.checked ? "true" : "")
                }
              />
              Include inactive
            </label>
            <p className="text-dense text-positive" role="status">
              {status}
            </p>
          </Toolbar>
        )}
      </div>
      <p className="print-only text-xs">
        View: {view} · Scope: {scope?.name ?? "Enterprise"} · Search:{" "}
        {params.get("search") || "All"} ·{" "}
        {archived ? "Includes inactive" : "Active records"}
      </p>
      {view === "profile" ? (
        <Section
          title="Organization profile"
          description="Enterprise context. Record sources and planning assumptions; no synthetic organizational facts are generated."
        >
          <dl className="divide-y divide-hairline rounded-lg border bg-card">
            {Object.entries(profileLabels).map(([key, label]) => {
              const value = data.profile?.[key as keyof typeof profileLabels];
              return (
                <div
                  className="grid grid-cols-[260px_1fr] gap-6 px-4 py-3"
                  key={key}
                >
                  <dt className="text-dense text-muted-foreground">{label}</dt>
                  <dd
                    className={cn(
                      "max-w-[80ch] text-body whitespace-pre-wrap",
                      !value && "text-subtle-foreground",
                    )}
                  >
                    {value ?? "Not recorded"}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>
      ) : view === "objectives" ? (
        <div className="grid grid-cols-2 gap-4 min-[1600px]:grid-cols-3">
          {objectives.map((o) => {
            const ids = objectiveCapabilities(o, data.threats);
            const r = ready(ids, capabilities);
            const linkedThreats = data.threats.filter(
              (t) => t.active && t.objectiveIds.includes(o.id),
            );
            // Capabilities the card counts only because a linked threat names them.
            const threatAdded = new Map<string, string[]>();
            for (const t of linkedThreats)
              for (const id of t.capabilityIds)
                if (!o.capabilityIds.includes(id))
                  threatAdded.set(id, [
                    ...(threatAdded.get(id) ?? []),
                    t.title,
                  ]);
            return (
              <article
                className="flex flex-col gap-3 rounded-lg border bg-card p-4"
                key={o.id}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={readinessTone(r.state)}>{r.state}</Badge>
                      <Badge tone="muted">Priority {o.priority}/5</Badge>
                      {!o.active && <Badge tone="muted">Inactive</Badge>}
                    </div>
                    <h2 className="text-section">{o.title}</h2>
                  </div>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => editObjective(o)}
                    >
                      Edit objective
                    </Button>
                  )}
                </div>
                <p className="line-clamp-4 text-dense whitespace-pre-wrap text-muted-foreground">
                  {o.rationale}
                </p>
                <dl className="grid grid-cols-3 gap-3 border-y border-hairline py-2.5 text-dense">
                  <div>
                    <dt className="text-meta text-muted-foreground">Weakest</dt>
                    <dd className="font-medium tabular">
                      {r.minimum ?? "Not assessed"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-meta text-muted-foreground">Mean</dt>
                    <dd className="font-medium tabular">
                      {r.mean?.toFixed(1) ?? "Not assessed"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-meta text-muted-foreground">
                      Unassessed
                    </dt>
                    <dd className="font-medium tabular">
                      {r.missing} of {r.total}
                    </dd>
                  </div>
                </dl>
                <div className="space-y-2">
                  <div>
                    <p className="mb-1.5 text-meta text-muted-foreground">
                      Required by this objective
                    </p>
                    {links(o.capabilityIds)}
                  </div>
                  {threatAdded.size > 0 && (
                    <div>
                      <p className="mb-1.5 text-meta text-muted-foreground">
                        Added by linked threats
                      </p>
                      {links([...threatAdded.keys()], threatAdded)}
                      <p className="mt-1.5 text-meta text-subtle-foreground">
                        Readiness and Closing the gap use both groups. Edit the
                        objective to change the first group; edit the threat to
                        change the second.
                      </p>
                    </div>
                  )}
                </div>
                <GapClosure
                  objectiveId={o.id}
                  capabilityIds={ids}
                  capabilities={capabilities}
                  planning={planning}
                />
                <div className="mt-auto space-y-1 text-meta text-muted-foreground">
                  <p>
                    Owner:{" "}
                    <span className="text-foreground">
                      {data.people.find((p) => p.id === o.ownerId)?.name ??
                        "Unassigned owner"}
                    </span>
                  </p>
                  <p>
                    Threats:{" "}
                    <span className="text-foreground">
                      {linkedThreats.map((t) => t.title).join(" · ") ||
                        "No linked business threats"}
                    </span>
                  </p>
                  {ids.length ? (
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      Planning issues:
                      {ids.map((id) => {
                        const code =
                          capabilities.find((c) => c.id === id)?.code ?? id;
                        return (
                          <ScopedLink
                            key={id}
                            href={`/capabilities/planning?view=issue&capability=${id}`}
                            className="font-mono text-primary hover:underline"
                            aria-label={`${code} planning deficiencies / responsibilities`}
                          >
                            {code}
                          </ScopedLink>
                        );
                      })}
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
          {!objectives.length && (
            <div className="col-span-full">
              <EmptyState
                title="No matching objectives"
                description="Add a business objective and the capabilities it needs to establish investment priorities."
              />
            </div>
          )}
        </div>
      ) : view === "threats" ? (
        <DataTable caption="Business threats">
          <thead>
            <tr>
              <Th className="w-[34%]">Business threat</Th>
              <Th align="center">Likelihood</Th>
              <Th align="center">Impact</Th>
              <Th>Readiness</Th>
              <Th>Defending capabilities</Th>
              <Th>Objectives</Th>
            </tr>
          </thead>
          <tbody>
            {threats.map((t) => {
              const r = ready(t.capabilityIds, capabilities);
              return (
                <Tr key={t.id}>
                  <Td>
                    <button
                      type="button"
                      disabled={!canEdit}
                      className="text-left font-medium text-foreground hover:text-primary hover:underline disabled:no-underline disabled:hover:text-foreground"
                      onClick={() => editThreat(t)}
                    >
                      {t.title}
                      {!t.active ? " · inactive" : ""}
                    </button>
                    <p className="mt-0.5 text-meta text-muted-foreground">
                      {t.scenario}
                    </p>
                    <p className="mt-1 text-meta">
                      <span className="text-muted-foreground">Basis: </span>
                      {t.basis}
                    </p>
                  </Td>
                  <Td align="center" className="font-medium">
                    {t.likelihood ?? "Unknown"}
                  </Td>
                  <Td align="center" className="font-medium">
                    {t.impact ?? "Unknown"}
                  </Td>
                  <Td>
                    <Badge tone={readinessTone(r.state)}>{r.state}</Badge>
                    <p className="mt-1 text-meta whitespace-nowrap text-muted-foreground">
                      Min {r.minimum ?? "?"} · mean {r.mean?.toFixed(1) ?? "?"}{" "}
                      · missing {r.missing}
                    </p>
                  </Td>
                  <Td className="max-w-64">{links(t.capabilityIds)}</Td>
                  <Td className="text-meta">
                    {data.objectives
                      .filter((o) => t.objectiveIds.includes(o.id))
                      .map((o) => o.title)
                      .join("; ") || (
                      <span className="text-subtle-foreground">None</span>
                    )}
                  </Td>
                </Tr>
              );
            })}
            {!threats.length && (
              <EmptyRow
                colSpan={6}
                title="No matching business threats"
                description="Link scenarios to objectives and defending capabilities to explain planning consequences."
              />
            )}
          </tbody>
        </DataTable>
      ) : (
        <Section
          title="Threat-to-objective dependencies"
          description="Which business objectives each threat scenario would affect."
        >
          <DataTable caption="Threat-to-objective dependency matrix">
            <thead>
              <tr>
                <Th className="sticky left-0 z-10 min-w-56">Business threat</Th>
                {objectives.map((o) => (
                  <Th
                    className="max-w-40 min-w-28 align-bottom whitespace-normal"
                    key={o.id}
                    align="center"
                  >
                    <span className="line-clamp-3" title={o.title}>
                      {o.title}
                    </span>
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {threats.map((t) => (
                <Tr key={t.id}>
                  <RowHeader className="sticky left-0 bg-card font-medium">
                    {t.title}
                  </RowHeader>
                  {objectives.map((o) =>
                    t.objectiveIds.includes(o.id) ? (
                      <Td
                        key={o.id}
                        align="center"
                        className="bg-selected text-meta font-medium text-primary"
                      >
                        Linked
                      </Td>
                    ) : (
                      <Td
                        key={o.id}
                        align="center"
                        className="text-subtle-foreground"
                      >
                        —
                      </Td>
                    ),
                  )}
                </Tr>
              ))}
              {(!objectives.length || !threats.length) && (
                <EmptyRow
                  colSpan={objectives.length + 1}
                  title="Nothing to compare yet"
                  description="Create objectives and linked threats to populate the matrix."
                />
              )}
            </tbody>
          </DataTable>
        </Section>
      )}
      {view !== "profile" && (
        <p className="max-w-[110ch] text-meta text-muted-foreground">
          Provisional readiness method {methods.id}: unique applicable mapped
          capabilities, weakest score {methods.values.readinessDefended}+
          indicates defended, {methods.values.readinessPartial} partly defended,
          lower exposed. Any missing assessment is incomplete. This is planning
          context, not measured threat probability or verified compliance.
          Inactive threats do not contribute to objective readiness.
        </p>
      )}
      {draft && (
        <RecordEditor
          key={`${draft.kind}-${draft.id ?? "new"}`}
          title={`${draft.id ? "Edit" : "Add"} ${draft.kind}`}
          draft={draft}
          fields={fields}
          endpoint="/api/context"
          onClose={() => setDraft(null)}
          onSaved={() => void saved()}
        />
      )}
    </fieldset>
  );
}

/**
 * What is planned to close an objective's capability gaps: initiatives linked
 * to the objective or carrying uplift for one of its capabilities, and the
 * level each lagging capability reaches once eligible initiatives complete
 * (same projection rule as the roadmap; observed maturity is unchanged).
 */
function GapClosure({
  objectiveId,
  capabilityIds,
  capabilities,
  planning,
}: {
  objectiveId: string;
  capabilityIds: string[];
  capabilities: CapabilityView[];
  planning: PlanningData | null;
}) {
  const methods = useMethods();
  const scope = useScope();
  if (!planning) return null;
  const required = capabilities.filter((c) => capabilityIds.includes(c.id));
  const initiatives = planning.rows.filter(
    (r) =>
      r.kind === "initiative" &&
      !["cancelled", "completed"].includes(String(r.values.status)) &&
      ((r.values.objectiveIds as string[] | undefined)?.includes(objectiveId) ||
        r.uplifts?.some(
          (u) => capabilityIds.includes(u.capabilityId) && u.uplift > 0,
        )),
  );
  const lagging = required.filter(
    (c) =>
      c.currentLevel !== null &&
      c.targetLevel !== null &&
      c.currentLevel < c.targetLevel,
  );
  const projections = lagging.map((c) => ({
    c,
    projected: projectedLevel(
      c.currentLevel,
      planning.rows,
      c.id,
      "9999-12-31",
      methods.values,
    ),
  }));
  const reached = projections.filter(
    (p) => p.projected !== null && p.projected >= (p.c.targetLevel ?? 0),
  ).length;
  const code = (id: string) =>
    capabilities.find((c) => c.id === id)?.code ?? id;
  return (
    <div>
      <p className="mb-1.5 text-meta text-muted-foreground">Closing the gap</p>
      {initiatives.length ? (
        <ul className="space-y-1.5">
          {initiatives.slice(0, 4).map((r) => {
            const uplifts = (r.uplifts ?? []).filter(
              (u) => capabilityIds.includes(u.capabilityId) && u.uplift > 0,
            );
            return (
              <li key={r.id} className="text-dense">
                <div className="flex flex-wrap items-center gap-1.5">
                  <ScopedLink
                    href={`/roadmap?view=initiative&search=${encodeURIComponent(String(r.values.title))}`}
                    className="font-medium text-link hover:underline"
                  >
                    {String(r.values.title)}
                  </ScopedLink>
                  <Badge tone={stateTone(r.values.investmentState)}>
                    {humanize(r.values.investmentState)}
                  </Badge>
                  <Badge tone={stateTone(r.values.status)}>
                    {humanize(r.values.status)}
                  </Badge>
                </div>
                <p className="text-meta text-muted-foreground">
                  {uplifts.length
                    ? uplifts
                        .map((u) => `${code(u.capabilityId)} +${u.uplift}`)
                        .join(" · ")
                    : "No expected uplift recorded"}
                  {typeof r.values.endDate === "string"
                    ? ` · completes ${r.values.endDate}`
                    : " · no completion date"}
                </p>
              </li>
            );
          })}
          {initiatives.length > 4 && (
            <li className="text-meta text-muted-foreground">
              +{initiatives.length - 4} more on the{" "}
              <Link
                href={withScope("/roadmap", scope)}
                className="text-link hover:underline"
              >
                roadmap
              </Link>
            </li>
          )}
        </ul>
      ) : (
        <p className="text-meta text-subtle-foreground">
          No initiative addresses these capabilities yet.{" "}
          <Link
            href={withScope("/roadmap", scope)}
            className="text-link hover:underline"
          >
            Plan one on the roadmap
          </Link>
        </p>
      )}
      {lagging.length > 0 && (
        <p className="mt-1.5 text-meta text-muted-foreground">
          Projected:{" "}
          <span className="text-foreground">
            {reached} of {lagging.length} lagging capabilities reach target
          </span>
          {projections.some((p) => p.projected !== p.c.currentLevel) && (
            <>
              {" "}
              (
              {projections
                .filter((p) => p.projected !== p.c.currentLevel)
                .map(
                  (p) =>
                    `${p.c.code} ${p.c.currentLevel} → ${p.projected} of ${p.c.targetLevel}`,
                )
                .join(" · ")}
              )
            </>
          )}
          . Same projection rule as the roadmap; assessed maturity is unchanged.
        </p>
      )}
    </div>
  );
}
