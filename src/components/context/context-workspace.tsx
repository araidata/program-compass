"use client";
import { useMethods } from "@/components/planning/method-provider";
import {
  ObjectivesTable,
  closingInitiatives,
  initiativeHours,
  objectiveDeficiencies,
} from "./objectives-table";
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
import { RowActions } from "@/components/ui/row-actions";
import { Badge, type Tone } from "@/components/ui/badge";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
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
import type { PlanningData } from "@/lib/domain/planning";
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
  const capOptions = capabilities.map((c) => ({ id: c.id, label: c.name }));
  const capName = new Map(capabilities.map((c) => [c.id, c.name]));
  const deficiencyOptions = (planning?.rows ?? [])
    .filter((r) => r.kind === "issue")
    .map((r) => {
      const names = (r.values.capabilityIds as string[])
        .map((id) => capName.get(id))
        .filter(Boolean);
      return {
        id: r.id,
        label: names.length
          ? `${names.join(", ")} — ${String(r.values.title)}`
          : String(r.values.title),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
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
            {
              key: "deficiencyIds",
              label: "Capability deficiencies this objective addresses",
              type: "multi",
              options: deficiencyOptions,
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
      deficiencyIds: [],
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
  async function saved(message = "Saved") {
    setDraft(null);
    setStatus(message);
    try {
      const response = await fetch("/api/context", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.data) throw new Error();
      setData(result.data);
      router.refresh();
    } catch {
      setStatus(`${message}. Reload to refresh the workspace.`);
    }
  }
  /** Plain list of capability names with current → target; `via` names the threats that added each one. */
  function links(ids: string[], via?: Map<string, string[]>) {
    const items = capabilities.filter((c) => ids.includes(c.id));
    if (!items.length)
      return <span className="text-meta text-subtle-foreground">—</span>;
    return (
      <ul className="space-y-0.5 text-dense">
        {items.map((c) => {
          const behind =
            c.currentLevel !== null &&
            c.targetLevel !== null &&
            c.currentLevel < c.targetLevel;
          return (
            <li key={c.id} className="flex items-baseline gap-2">
              <Link
                className="min-w-0 hover:text-primary hover:underline"
                href={withScope(`/capabilities?topic=${c.id}`, scope)}
                title={
                  via?.get(c.id)?.length
                    ? `Defends against: ${via.get(c.id)!.join("; ")}`
                    : undefined
                }
              >
                {c.name}
              </Link>
              <span
                className={cn(
                  "shrink-0 text-meta tabular",
                  behind ? "text-caution" : "text-muted-foreground",
                )}
              >
                {c.currentLevel ?? "?"} → {c.targetLevel ?? "?"}
              </span>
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
            data.objectives
              .filter((o) => t.objectiveIds.includes(o.id))
              .map((o) => o.title)
              .join("; "),
            capabilities
              .filter((c) => t.capabilityIds.includes(c.id))
              .map((c) => c.name)
              .join("; "),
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
          "Closing initiatives",
          "Effort hours",
          "Teams",
        ],
        ...objectives.map((o) => {
          const ids = objectiveCapabilities(o, data.threats);
          const r = ready(ids, capabilities);
          const work = closingInitiatives(
            planning,
            o.id,
            ids,
            objectiveDeficiencies(planning, o, ids).map((d) => d.id),
          );
          return [
            o.id,
            o.title,
            o.rationale,
            o.priority,
            data.people.find((p) => p.id === o.ownerId)?.name,
            capabilities
              .filter((c) => ids.includes(c.id))
              .map((c) => c.name)
              .join("; "),
            r.state,
            r.minimum,
            r.mean,
            r.missing,
            work.map((w) => String(w.values.title)).join("; "),
            work.reduce((s, w) => s + (initiativeHours(w) ?? 0), 0),
            [
              ...new Set(
                work.flatMap((w) =>
                  (w.teamEfforts ?? []).map(
                    (e) =>
                      planning?.options.teams?.find((t) => t.id === e.teamId)
                        ?.label ?? e.teamId,
                  ),
                ),
              ),
            ].join("; "),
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
      aria-label="Objectives workspace"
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
            label="Objectives view"
            value={view}
            options={[
              { value: "objectives", label: "Objectives" },
              { value: "threats", label: "Business threats" },
              { value: "matrix", label: "Threat × objective matrix" },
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
        <ObjectivesTable
          objectives={objectives}
          threats={data.threats}
          people={data.people}
          capabilities={capabilities}
          planning={planning}
          canEdit={canEdit}
          ready={ready}
          readinessTone={readinessTone}
          onEdit={editObjective}
          onDeleted={() => void saved("Deleted")}
        />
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
              {canEdit && (
                <Th className="w-16" align="right">
                  <span className="sr-only">Actions</span>
                </Th>
              )}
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
                  {canEdit && (
                    <Td align="right">
                      <RowActions
                        name={t.title}
                        onEdit={() => editThreat(t)}
                        url={`/api/context/${t.id}`}
                        body={{ kind: "threat", revision: t.revision }}
                        onDeleted={() => void saved("Deleted")}
                      />
                    </Td>
                  )}
                </Tr>
              );
            })}
            {!threats.length && (
              <EmptyRow
                colSpan={canEdit ? 7 : 6}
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
          deletable={draft.kind !== "profile"}
          onDeleted={() => void saved("Deleted")}
          onClose={() => setDraft(null)}
          onSaved={() => void saved()}
        />
      )}
    </fieldset>
  );
}
