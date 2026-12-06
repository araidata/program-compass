"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Prisma } from "@/generated/prisma/browser";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Metric, MetricStrip } from "@/components/ui/metric";
import { Section } from "@/components/ui/section";
import {
  EmptyState,
  InlineNotice,
  SaveIndicator,
} from "@/components/ui/states";
import { DataTable, RowHeader, Td, Th, Tr } from "@/components/ui/table";
import {
  ViewTabs,
  SearchField,
  FilterSelect,
  Toolbar,
} from "@/components/ui/toolbar";
import { CompensationToggle } from "@/components/compensation-visibility";
import { useUrlFilters } from "@/components/use-url-filters";
import {
  scenarioReport,
  resourceIdentity,
  type FinanceData,
  type FinanceRow,
  type Scenario,
} from "@/lib/domain/finance";
import { readScenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import { startingPoints, sumMoney } from "@/lib/domain/scenario-workspace";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { formatMoney } from "@/lib/domain/report-presentation";
import { downloadCsv } from "@/lib/domain/csv";
import { humanize } from "@/lib/presentation/labels";
import { useMethods } from "./method-provider";
import { useHistorical } from "./historical-provider";
import { RecordEditor, type RecordDraft } from "./record-editor";
import { financeFields, newFinanceDraft } from "./finance-fields";
import { InvestmentChooser, type InvestmentMember } from "./investment-chooser";
import {
  scenarioSchedule,
  type ScenarioSchedule,
} from "@/lib/domain/scenario-schedule";
import { ScheduleResults } from "./schedule-results";
import { SchedulingAssumptions } from "./scheduling-assumptions";
import { MaturityResults } from "./maturity-results";
type Props = {
  initial: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  capabilities: CapabilityView[];
  canEdit: boolean;
};
type Report = ReturnType<typeof scenarioReport>;
const tabs = ["Summary", "Investments", "Outcomes", "Compare"].map((label) => ({
  value: label.toLowerCase(),
  label,
}));
const delta = (a: string, b: string) =>
  new Prisma.Decimal(a).minus(b).toFixed(2);
const total = (r: Report, n = 5) =>
  sumMoney(r.annual.slice(0, n).map((a) => a.total));
async function send(url: string, method: string, body: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok)
    throw new Error(payload.error?.message ?? "Could not save scenario");
  return payload.data as { id: string };
}
export function ScenarioWorkspace(props: Props) {
  const [data, setData] = useState(props.initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setBusy] = useState(false);
  const [reloadRequired, setReloadRequired] = useState(false);
  const busy = saving || reloadRequired;
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<"create" | "rename" | null>(null);
  const [name, setName] = useState("");
  const [start, setStart] =
    useState<(typeof startingPoints)[number]>("Custom Selection");
  const [sourceId, setSourceId] = useState("");
  const [year, setYear] = useState(
    props.initial.methods[0]?.values.planStartYear ??
      new Date().getUTCFullYear(),
  );
  const [confirm, setConfirm] = useState(false);
  const [advanced, setAdvanced] = useState<RecordDraft | null>(null);
  const methods = useMethods();
  const historical = useHistorical();
  const { params, setFilters } = useUrlFilters();
  const scenarios = data.rows.filter((r) => r.kind === "scenario");
  const selected =
    scenarios.find((r) => r.id === params.get("scenario")) ??
    scenarios.find((r) => r.values.active && r.values.isDefault) ??
    scenarios.find((r) => r.values.active) ??
    scenarios[0];
  const editable = props.canEdit && !historical;
  async function refresh() {
    setReloadRequired(true);
    const r = await fetch("/api/finance", { cache: "no-store" });
    if (!r.ok)
      throw new Error(
        "Saved records could not be refreshed. Reload before editing again.",
      );
    setData((await r.json()).data);
    setReloadRequired(false);
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setBusy(false);
    }
  }
  const update = (patch: FinanceRow["values"]) =>
    run(async () => {
      await send(`/api/finance/${selected.id}`, "PATCH", {
        kind: "scenario",
        revision: selected.revision,
        values: { ...selected.values, ...patch },
      });
      await refresh();
      setSheet(null);
      setMessage("Scenario saved.");
    });
  return (
    <div className="space-y-5">
      <Toolbar
        actions={
          editable && (
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy || dirty}
                onClick={() => {
                  setName("");
                  setStart("Custom Selection");
                  setSheet("create");
                }}
              >
                Create scenario
              </Button>
              {selected && (
                <>
                  <Button
                    variant="outline"
                    disabled={busy || dirty}
                    onClick={() => {
                      setName(`${selected.values.title} copy`);
                      setSourceId(selected.id);
                      setStart("Duplicate Existing Scenario");
                      setSheet("create");
                    }}
                  >
                    Duplicate
                  </Button>
                  <Menu>
                    <MenuTrigger
                      disabled={busy || dirty}
                      render={<Button variant="outline" />}
                    >
                      Manage scenario
                    </MenuTrigger>
                    <MenuContent>
                      <MenuItem
                        disabled={busy || dirty}
                        onClick={() => {
                          setName(String(selected.values.title));
                          setSheet("rename");
                        }}
                      >
                        Rename
                      </MenuItem>
                      <MenuItem
                        disabled={busy || dirty}
                        onClick={() =>
                          setAdvanced({
                            kind: "scenario",
                            id: selected.id,
                            revision: selected.revision,
                            values: selected.values,
                          })
                        }
                      >
                        Advanced assumptions
                      </MenuItem>
                      <MenuItem
                        disabled={busy || dirty}
                        onClick={() =>
                          void update({
                            active: !selected.values.active,
                            ...(selected.values.active
                              ? { isDefault: false }
                              : {}),
                          })
                        }
                      >
                        {selected.values.active ? "Archive" : "Restore"}
                      </MenuItem>
                      <MenuItem
                        disabled={busy || dirty || !selected.values.active}
                        onClick={() => void update({ isDefault: true })}
                      >
                        Set as default
                      </MenuItem>
                      <MenuItem
                        className="text-critical"
                        disabled={busy || dirty}
                        onClick={() => setConfirm(true)}
                      >
                        Delete
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </>
              )}
            </div>
          )
        }
      >
        <div className="w-80">
          <MultiSelect
            label="Working scenario"
            selectionMode="single"
            options={scenarios.map((s) => ({
              id: s.id,
              label: `${s.values.title}${s.values.isDefault ? " · Default" : ""}${s.values.active ? "" : " · Archived"}`,
            }))}
            value={selected ? [selected.id] : []}
            disabled={busy || dirty}
            onChange={(ids) => {
              if (ids[0]) setFilters({ scenario: ids[0], step: "" });
            }}
          />
        </div>
      </Toolbar>
      {reloadRequired && (
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload saved workspace
        </Button>
      )}
      <SaveIndicator
        state={busy ? "saving" : error ? "error" : message ? "saved" : "idle"}
        message={error || message}
      />
      {selected ? (
        <ScenarioEditor
          key={selected.id}
          {...props}
          initial={data}
          selected={selected}
          editable={editable}
          dirty={dirty}
          setDirty={setDirty}
          busy={busy}
          run={run}
          refresh={refresh}
          setMessage={setMessage}
        />
      ) : (
        <EmptyState
          title="No scenarios yet"
          description="Create a scenario to evaluate investments, funding and planned outcomes."
        />
      )}
      <Sheet
        open={sheet !== null}
        onOpenChange={(open) => {
          if (!busy && !open) setSheet(null);
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>
              {sheet === "rename" ? "Rename scenario" : "Create scenario"}
            </SheetTitle>
          </SheetHeader>
          <form
            className="space-y-5 overflow-auto px-4 pb-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (sheet === "rename") {
                void update({ title: name });
                return;
              }
              void run(async () => {
                const created = await send("/api/finance/scenarios", "POST", {
                  title: name,
                  startingPoint: start,
                  startYear: year,
                  sourceId: sourceId || null,
                });
                await refresh();
                setFilters({ scenario: created.id, view: "summary", step: "" });
                setSheet(null);
                setMessage("Scenario created.");
              });
            }}
          >
            <label className="block text-dense">
              Scenario name
              <input
                required
                maxLength={150}
                className="form-input mt-1 w-full"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {sheet === "create" && (
              <>
                <label className="block text-dense">
                  Starting point
                  <select
                    className="form-input mt-1 w-full"
                    value={start}
                    onChange={(e) => setStart(e.target.value as typeof start)}
                  >
                    {startingPoints.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {start === "Duplicate Existing Scenario" ? (
                  <MultiSelect
                    label="Source scenario"
                    selectionMode="single"
                    options={scenarios.map((s) => ({
                      id: s.id,
                      label: String(s.values.title),
                    }))}
                    value={sourceId ? [sourceId] : []}
                    onChange={(ids) => setSourceId(ids[0] ?? "")}
                  />
                ) : (
                  <label className="block text-dense">
                    Starting fiscal year
                    <input
                      type="number"
                      required
                      min={2000}
                      max={2196}
                      className="form-input mt-1 w-full"
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                    />
                  </label>
                )}
                <p className="text-meta text-muted-foreground">
                  Inherits fiscal month {methods.values.fiscalStartMonth},{" "}
                  {methods.values.currency}, compensation and workforce
                  assumptions. Five-year horizon.
                </p>
                <p className="text-meta text-muted-foreground">
                  Current Staffing and Funding includes baseline obligations and
                  authorized positions. Funded investment flags are unavailable.
                  Approved Investments adds approved improvements and recorded
                  budget approvals; Technology has no approval flag. Approval
                  does not establish funding or delivery feasibility.
                </p>
              </>
            )}
            <Button
              type="submit"
              disabled={
                busy ||
                !name.trim() ||
                (sheet === "create" &&
                  start === "Duplicate Existing Scenario" &&
                  !sourceId)
              }
            >
              Save scenario
            </Button>
          </form>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Delete scenario?"
        description="Deletes this scenario's decisions, annual targets and funding limits. Shared records and historical captures remain intact."
        confirmLabel="Delete scenario"
        destructive
        onConfirm={() =>
          void run(async () => {
            await send(`/api/finance/${selected.id}`, "DELETE", {
              kind: "scenario",
              revision: selected.revision,
            });
            await refresh();
            setFilters({ scenario: "" });
            setMessage("Scenario deleted.");
          })
        }
      />
      {advanced && (
        <RecordEditor
          draft={advanced}
          fields={financeFields(
            "scenario",
            data,
            props.planning,
            props.workforce,
          )}
          title="Advanced scenario assumptions"
          endpoint="/api/finance"
          deletable={false}
          onClose={() => setAdvanced(null)}
          onSaved={() => {
            setAdvanced(null);
            void run(refresh);
          }}
        />
      )}
    </div>
  );
}
function ScenarioEditor({
  initial: data,
  selected,
  planning,
  workforce,
  capabilities,
  editable,
  dirty,
  setDirty,
  busy,
  run,
  refresh,
  setMessage,
}: Props & {
  selected: FinanceRow;
  editable: boolean;
  dirty: boolean;
  setDirty: (v: boolean) => void;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<void>;
  setMessage: (s: string) => void;
}) {
  const { params, setFilters } = useUrlFilters();
  const historical = useHistorical();
  const router = useRouter();
  const tab = tabs.some((t) => t.value === params.get("view"))
    ? params.get("view")!
    : params.get("view") === "resources"
      ? "investments"
      : "summary";
  const [members, setMembers] = useState<Record<string, InvestmentMember>>({});
  const [funding, setFunding] = useState<Record<string, string>>({});
  const [assumptions, setAssumptions] = useState(() =>
    readScenarioAssumptions(selected.values.assumptions),
  );
  const [showCompensation, setShowCompensation] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([selected.id]);
  const [budgetQuery, setBudgetQuery] = useState("");
  const [targetDraft, setTargetDraft] = useState<RecordDraft | null>(null);
  const scenario = selected.values as Scenario;
  const currentMembers = Object.fromEntries(
    data.rows
      .filter((r) => r.kind === "item" && r.values.scenarioId === selected.id)
      .map((r) => [
        resourceIdentity(r.values),
        {
          included: Boolean(r.values.included),
          startDate: String(r.values.startDate ?? ""),
          endDate: String(r.values.endDate ?? ""),
          deferral: String(r.values.deferral ?? ""),
        },
      ]),
  );
  const merged = { ...currentMembers, ...members };
  const resources = [
    ...planning.rows
      .filter((r) => r.kind === "initiative" || r.kind === "technology")
      .map((r) => ({
        id: r.id,
        key: `${r.kind}:${r.id}`,
        kind: r.kind === "initiative" ? "initiativeId" : "technologyId",
        title: String(r.values.title),
        detail: `${r.values.investmentState ?? r.values.state} · ${r.values.status ?? r.values.decision}`,
        drivers: (r.values.capabilityIds as string[])
          .map((id) => capabilities.find((c) => c.id === id)?.code ?? id)
          .join(", "),
      })),
    ...workforce.positions.map((p) => ({
      id: p.id,
      key: `position:${p.id}`,
      kind: "positionId",
      title: p.title,
      detail: humanize(p.status),
      drivers: p.justification,
    })),
  ];
  const rows = data.rows.filter(
    (r) =>
      !(
        r.kind === "item" &&
        r.values.scenarioId === selected.id &&
        members[resourceIdentity(r.values)!]
      ) &&
      !(
        r.kind === "budget" &&
        r.values.scenarioId === selected.id &&
        String(r.values.year) in funding
      ),
  );
  for (const [key, m] of Object.entries(members)) {
    const resource = resources.find((r) => r.key === key)!;
    rows.push({
      id: `draft:${key}`,
      revision: "",
      kind: "item",
      values: {
        title: resource.title,
        scenarioId: selected.id,
        initiativeId: resource.kind === "initiativeId" ? resource.id : null,
        technologyId: resource.kind === "technologyId" ? resource.id : null,
        positionId: resource.kind === "positionId" ? resource.id : null,
        included: m.included,
        startDate: m.startDate || null,
        endDate: m.endDate || null,
        source: "Scenario workspace",
        deferral: m.deferral,
      },
    });
  }
  for (const [year, amount] of Object.entries(funding))
    rows.push({
      id: `draft:funding:${year}`,
      revision: "",
      kind: "budget",
      values: {
        title: `FY ${year} funding`,
        scenarioId: selected.id,
        year: Number(year),
        amount: /^\d{1,12}(\.\d{1,2})?$/.test(amount) ? amount : null,
        source: "Scenario funding limit",
      },
    });
  const draftScenario = {
    ...selected,
    values: { ...selected.values, assumptions: JSON.stringify(assumptions) },
  };
  const draftData = {
    ...data,
    rows: rows.map((r) => (r.id === selected.id ? draftScenario : r)),
  };
  const calculate = (
    row: FinanceRow,
    source: FinanceData = data,
  ): { report: Report | null; error: string } => {
    try {
      return {
        report:
          historical?.dataset?.scenarioResults?.[row.id] ??
          scenarioReport(source, planning, workforce, capabilities, row),
        error: "",
      };
    } catch (e) {
      return {
        report: null,
        error:
          e instanceof Error ? e.message : "Cannot reconcile financial sources",
      };
    }
  };
  const result = calculate(draftScenario, draftData),
    report = result.report;
  const schedule = report
    ? historical
      ? (historical.dataset?.scenarioSchedules?.[selected.id] ?? null)
      : scenarioSchedule(
          draftData,
          planning,
          workforce,
          capabilities,
          draftScenario,
          report,
        )
    : null;
  const comparisons = new Map<
    string,
    { report: Report | null; error: string; schedule: ScenarioSchedule | null }
  >();
  if (tab === "compare")
    for (const id of compareIds) {
      const row = data.rows.find((r) => r.id === id && r.kind === "scenario");
      if (!row) continue;
      const result =
        id === selected.id ? { report, error: "" } : calculate(row);
      comparisons.set(id, {
        ...result,
        schedule:
          id === selected.id
            ? schedule
            : !result.report
              ? null
              : historical
                ? (historical.dataset?.scenarioSchedules?.[id] ?? null)
                : scenarioSchedule(
                    data,
                    planning,
                    workforce,
                    capabilities,
                    row,
                    result.report,
                  ),
      });
    }
  const money = (v: string | null) =>
    v === null ? "Unknown" : formatMoney(v, scenario.currency);
  function changeMany(keys: string[], patch: Partial<InvestmentMember>) {
    setMembers((previous) => {
      const next = { ...previous };
      for (const key of keys)
        next[key] = {
          ...(next[key] ??
            currentMembers[key] ?? {
              included:
                report?.lines.some(
                  (l) => resourceIdentity(l) === key && l.baseline,
                ) ?? false,
              startDate: "",
              endDate: "",
              deferral: "",
            }),
          ...patch,
        };
      return next;
    });
    setDirty(true);
  }
  const improvements = planning.rows.filter((r) => r.kind === "initiative");
  const included = new Set(
    report?.planningRows
      .filter((r) => r.kind === "initiative")
      .map((r) => r.id),
  );
  const positions = workforce.positions.filter(
    (p) => p.status === "proposed" && merged[`position:${p.id}`]?.included,
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewTabs
          label="Scenario workspace"
          options={tabs}
          value={tab}
          onChange={(view) => setFilters({ view, step: "" })}
        />
        <div className="flex items-center gap-2">
          <CompensationToggle
            visible={showCompensation}
            onChange={setShowCompensation}
          />
          {editable && (
            <>
              <Button
                variant="outline"
                disabled={busy || !dirty}
                onClick={() => {
                  setMembers({});
                  setFunding({});
                  setAssumptions(
                    readScenarioAssumptions(selected.values.assumptions),
                  );
                  setDirty(false);
                }}
              >
                Discard changes
              </Button>
              <Button
                disabled={busy || !dirty}
                onClick={() =>
                  void run(async () => {
                    await send(
                      `/api/finance/scenarios/${selected.id}/decisions`,
                      "PATCH",
                      {
                        revision: selected.revision,
                        assumptions: JSON.stringify(assumptions),
                        items: rows
                          .filter(
                            (r) =>
                              r.kind === "item" &&
                              r.values.scenarioId === selected.id,
                          )
                          .map((r) => r.values),
                        budgets: rows
                          .filter(
                            (r) =>
                              r.kind === "budget" &&
                              r.values.scenarioId === selected.id,
                          )
                          .map((r) => r.values),
                      },
                    );
                    await refresh();
                    setMembers({});
                    setFunding({});
                    setDirty(false);
                    setMessage(
                      "Scenario decisions saved. Shared records are unchanged.",
                    );
                  })
                }
              >
                Save changes
              </Button>
              <Button
                variant="outline"
                disabled={busy || dirty || !report}
                onClick={() =>
                  void run(async () => {
                    const capture = await send("/api/cycles", "POST", {
                      name: `${scenario.title} · ${new Date().toISOString().slice(0, 10)}`.slice(
                        0,
                        150,
                      ),
                      notes: `Scenario ${selected.id}; frozen financial and planned outcome results.`,
                    });
                    const url = new URL(window.location.href);
                    url.searchParams.set("cycle", capture.id);
                    router.push(url.pathname + url.search);
                  })
                }
              >
                Save snapshot
              </Button>
            </>
          )}
        </div>
      </div>
      {dirty && (
        <InlineNotice>
          Unsaved scenario changes · results are a preview. Save before
          switching scenarios or capturing a snapshot.
        </InlineNotice>
      )}
      {result.error && (
        <InlineNotice tone="caution">
          {result.error}. Review Annual Budget coverage, fiscal periods and
          currencies.
        </InlineNotice>
      )}
      {historical && (
        <InlineNotice>
          {historical.dataset?.scenarioResults?.[selected.id]
            ? "Saved historical results · read only"
            : "Historical inputs preserved; this older capture has no frozen calculated results."}
        </InlineNotice>
      )}
      {report && (
        <MetricStrip columns={4}>
          <Metric
            label="Three-year program cost"
            value={money(total(report, 3))}
            detail={
              report.complete ? "Known costs" : "Incomplete · known subtotal"
            }
          />
          <Metric
            label="Five-year program cost"
            value={money(report.cumulative)}
            detail={`${scenario.startYear}–${scenario.startYear + 4} · ${scenario.currency}`}
          />
          <Metric
            label="Incremental investment"
            value={
              report.annual.some((a) => a.baselineComplete === false)
                ? "Unknown"
                : money(sumMoney(report.annual.map((a) => a.incremental)))
            }
            detail="Change from baseline"
          />
          <Metric
            label="Additional proposed positions"
            value={positions.length}
            detail={`${positions.reduce((s, p) => s + p.fte, 0)} FTE · capacity requires a dated scenario hire`}
          />
        </MetricStrip>
      )}
      {tab === "summary" && report && (
        <>
          <MaturityResults projection={schedule?.maturity} summaryOnly />
          <SchedulingAssumptions
            value={assumptions.scheduling}
            planning={planning}
            workforce={workforce}
            disabled={!editable || busy}
            onChange={(scheduling) => {
              setAssumptions((a) => ({ ...a, scheduling }));
              setDirty(true);
            }}
          />
          {schedule && (
            <ScheduleResults
              schedule={schedule}
              planning={planning}
              workforce={workforce}
            />
          )}
          {historical && !schedule && (
            <InlineNotice>
              This capture predates frozen capacity schedules. Its historical
              financial and planned outcomes are retained; no current schedule
              is substituted.
            </InlineNotice>
          )}
          {report.constraints
            .filter((c) => c.type === "Budget period not included")
            .map((c) => (
              <InlineNotice key={c.recordId} tone="caution">
                {c.message}
              </InlineNotice>
            ))}
          <Section
            title="Annual financial outlook"
            description="Fiscal keys use starting years. Expenses and funding limits are separate; blank funding remains unknown."
          >
            <FinancialTable
              report={report}
              showCompensation={showCompensation}
              funding={funding}
              editable={editable && !busy}
              onFunding={(year, value) => {
                setFunding((v) => ({ ...v, [year]: value }));
                setDirty(true);
              }}
            />
            {editable && (
              <Button
                variant="outline"
                className="mt-3"
                disabled={busy}
                onClick={() => {
                  const amount =
                    funding[scenario.startYear] ??
                    String(report.annual[0].budget ?? "");
                  setFunding(
                    Object.fromEntries(
                      report.annual.map((a) => [a.year, amount]),
                    ),
                  );
                  setDirty(true);
                }}
              >
                Apply first-year funding to all five years
              </Button>
            )}
          </Section>
          {!report.complete && (
            <InlineNotice tone="caution">
              Cost inputs are incomplete. Totals show known amounts; funding
              conclusions are provisional.
            </InlineNotice>
          )}
          <details className="pc-disclosure">
            <summary>Financial details and sources</summary>
            <div className="space-y-4 p-4">
              {report.annual.map((a) => (
                <div key={a.year}>
                  <h3 className="mb-2 font-medium">
                    FY {a.year} · through {a.end}
                  </h3>
                  <DataTable>
                    <thead>
                      <tr>
                        <Th>Expense</Th>
                        <Th>Amount</Th>
                        <Th>Basis</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.details.map((d) => (
                        <Tr key={d.identity}>
                          <RowHeader>
                            {d.title}
                            <p className="text-meta font-normal text-muted-foreground">
                              {d.source}
                            </p>
                          </RowHeader>
                          <Td>
                            {d.personnel && !showCompensation
                              ? "Hidden"
                              : money(d.total)}
                          </Td>
                          <Td>{d.basis}</Td>
                        </Tr>
                      ))}
                    </tbody>
                  </DataTable>
                </div>
              ))}
            </div>
          </details>
          <div className="flex gap-4 text-dense">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv(`scenario-${selected.id}.csv`, [
                  ["Scenario", scenario.title, "Currency", scenario.currency],
                  [
                    "Fiscal start year",
                    "Baseline",
                    "Incremental",
                    "Known total",
                    "Funding limit",
                    "Incomplete lines",
                  ],
                  ...report.annual.map((a) => [
                    a.year,
                    a.baseline,
                    a.baselineComplete === false ? null : a.incremental,
                    a.total,
                    a.budget,
                    a.missing.length,
                  ]),
                ])
              }
            >
              Export planning CSV
            </Button>
            <Link
              className="text-link underline"
              href={`/roadmap?scenario=${selected.id}${historical ? `&cycle=${historical.cycleId}` : ""}`}
            >
              Calculated scenario Roadmap
            </Link>
            <Link
              className="text-link underline"
              href={`/roadmap${historical ? `?cycle=${historical.cycleId}` : ""}`}
            >
              Enterprise Roadmap
            </Link>
            <Link
              className="text-link underline"
              href={`/reports?scenario=${selected.id}${historical ? `&cycle=${historical.cycleId}` : ""}`}
            >
              Reports
            </Link>
          </div>
        </>
      )}
      {tab === "investments" && (
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          <InvestmentChooser
            resources={resources}
            members={merged}
            onChange={(key, patch) => changeMany([key], patch)}
            onMany={editable ? changeMany : undefined}
            readOnly={!editable}
            data={draftData}
            planning={planning}
            workforce={workforce}
            scenario={scenario}
            showCompensation={showCompensation}
          />
          <Section
            title="Annual Budget requests"
            description="Exact fiscal-year expenses replace covered source estimates. Approval is not available funding."
          >
            <Toolbar>
              <SearchField
                label="Search budget requests"
                value={budgetQuery}
                onChange={setBudgetQuery}
              />
              <fieldset disabled={!editable}>
                <FilterSelect
                  label="Budget expense basis"
                  value={assumptions.perspective}
                  onChange={(v) => {
                    setAssumptions((a) => ({
                      ...a,
                      perspective: v as "requested" | "approved",
                    }));
                    setDirty(true);
                  }}
                >
                  <option value="requested">Requested amounts</option>
                  <option value="approved">Approved amounts</option>
                </FilterSelect>
              </fieldset>
            </Toolbar>
            <BudgetInvestments
              data={data}
              assumptions={assumptions}
              query={budgetQuery}
              scenario={scenario}
              onYear={(id, year) => {
                setAssumptions((a) => {
                  const budgetYears = { ...a.budgetYears };
                  if (year === null) delete budgetYears[id];
                  else budgetYears[id] = year;
                  return { ...a, budgetYears };
                });
                setDirty(true);
              }}
              readOnly={!editable}
              onChange={(ids) => {
                setAssumptions((a) => ({ ...a, budgetIds: ids }));
                setDirty(true);
              }}
            />
          </Section>
          <details className="pc-disclosure">
            <summary>Baseline renewal exclusions</summary>
            <p className="p-4 text-meta text-muted-foreground">
              Exclusions affect this scenario only. Confirmed service periods
              remain recorded; excluding an obligation does not cancel it.
            </p>
            <MultiSelect
              label="Excluded renewal obligations"
              disabled={!editable}
              options={
                data.renewals?.obligations.map((o) => ({
                  id: o.id,
                  label:
                    data.renewals?.cycles.find((c) => c.obligationId === o.id)
                      ?.productOrService ?? o.id,
                })) ?? []
              }
              value={assumptions.excludedRenewalIds}
              onChange={(ids) => {
                setAssumptions((a) => ({ ...a, excludedRenewalIds: ids }));
                setDirty(true);
              }}
            />
          </details>
        </fieldset>
      )}
      {tab === "outcomes" && report && (
        <>
          <MaturityResults
            projection={schedule?.maturity}
            title="Capability outcomes"
          />
          <InlineNotice>
            {schedule
              ? "Resource-constrained projected contribution under stated scenario assumptions. Current assessed maturity and verified achievement remain unchanged."
              : "Historical planned contribution; this capture has no frozen resource-constrained schedule."}
          </InlineNotice>
          {!schedule?.maturity && (
            <Section
              title="Capability outcomes"
              description="Targets are inherited; saved annual overrides remain effective. Existing strongest eligible uplift method, Level 0–6 (Pioneering)."
            >
              <DataTable>
                <thead>
                  <tr>
                    <Th>Capability</Th>
                    <Th>Actual</Th>
                    <Th>Target</Th>
                    <Th>Three-year planned</Th>
                    <Th>Five-year planned</Th>
                    <Th>Remaining gap</Th>
                  </tr>
                </thead>
                <tbody>
                  {(schedule?.annual[4].gaps ?? report.annual[4].gaps).map(
                    (g) => (
                      <Tr key={g.id}>
                        <RowHeader>
                          {g.code} · {g.name}
                        </RowHeader>
                        <Td>{g.actual ?? "Not assessed"}</Td>
                        <Td>{g.target ?? "Unknown"}</Td>
                        <Td>
                          {(
                            schedule?.annual[2].gaps ?? report.annual[2].gaps
                          ).find((c) => c.id === g.id)?.projected ?? "Unknown"}
                        </Td>
                        <Td>
                          {g.projected === 6
                            ? "6 · Pioneering"
                            : (g.projected ?? "Unknown")}
                        </Td>
                        <Td>
                          {g.projected === null || g.target === null
                            ? "Unknown"
                            : Math.max(0, g.target - g.projected)}
                        </Td>
                      </Tr>
                    ),
                  )}
                </tbody>
              </DataTable>
            </Section>
          )}
          <details className="pc-disclosure">
            <summary>Optional annual target overrides</summary>
            <div className="space-y-2 p-4">
              <p className="text-meta text-muted-foreground">
                Capability targets are inherited unless an annual scenario
                override exists. Overrides do not change assessments or
                enterprise targets.
              </p>
              {data.rows
                .filter(
                  (r) =>
                    r.kind === "target" && r.values.scenarioId === selected.id,
                )
                .map((r) => (
                  <Button
                    key={r.id}
                    variant="outline"
                    disabled={!editable || dirty || busy}
                    onClick={() =>
                      setTargetDraft({
                        kind: r.kind,
                        id: r.id,
                        revision: r.revision,
                        values: r.values,
                      })
                    }
                  >
                    {r.values.title} · {r.values.year} · Level {r.values.level}
                  </Button>
                ))}
              {editable && (
                <Button
                  variant="outline"
                  disabled={dirty || busy}
                  onClick={() => {
                    const draft = newFinanceDraft(
                      "target",
                      report.methods,
                      selected.id,
                    );
                    draft.values.year = scenario.startYear;
                    setTargetDraft(draft);
                  }}
                >
                  Add annual target override
                </Button>
              )}
            </div>
          </details>
          <Section title="Improvement selection">
            <DataTable>
              <thead>
                <tr>
                  <Th>Improvement</Th>
                  <Th>Selection / timing</Th>
                  <Th>Direct objective contribution</Th>
                </tr>
              </thead>
              <tbody>
                {improvements.map((i) => (
                  <Tr key={i.id}>
                    <RowHeader>
                      <Link
                        className="text-link underline"
                        href={`/roadmap?initiative=${i.id}`}
                      >
                        {String(i.values.title)}
                      </Link>
                    </RowHeader>
                    <Td>
                      {included.has(i.id) ? "Included" : "Excluded"} ·{" "}
                      {merged[`initiative:${i.id}`]?.startDate
                        ? "Scenario timing"
                        : "Inherited timing"}
                      <p>
                        {merged[`initiative:${i.id}`]?.startDate ||
                          String(
                            i.values.startDate ??
                              i.values.targetPeriod ??
                              "Unknown",
                          )}{" "}
                        →{" "}
                        {merged[`initiative:${i.id}`]?.endDate ||
                          String(i.values.endDate ?? "Unknown")}
                      </p>
                    </Td>
                    <Td>
                      {(i.values.objectiveIds as string[])
                        .map(
                          (id) =>
                            planning.options.objectives.find((o) => o.id === id)
                              ?.label ?? id,
                        )
                        .join(", ") || "None recorded"}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          </Section>
          <Section
            title="Deficiency planned coverage"
            description="Selection does not establish remediation or objective achievement."
          >
            <DataTable>
              <thead>
                <tr>
                  <Th>Deficiency</Th>
                  <Th>Selected remediation</Th>
                </tr>
              </thead>
              <tbody>
                {planning.rows
                  .filter(
                    (r) => r.kind === "issue" && r.values.status !== "resolved",
                  )
                  .map((issue) => {
                    const covering = improvements.filter(
                      (i) =>
                        included.has(i.id) &&
                        ((i.values.issueIds as string[]).includes(issue.id) ||
                          (issue.values.initiativeIds as string[]).includes(
                            i.id,
                          )),
                    );
                    return (
                      <Tr key={issue.id}>
                        <RowHeader>{String(issue.values.title)}</RowHeader>
                        <Td>
                          {covering
                            .map((i) => String(i.values.title))
                            .join(", ") || "No included remediation"}
                        </Td>
                      </Tr>
                    );
                  })}
              </tbody>
            </DataTable>
          </Section>
          <Section title="Known constraints">
            <ul className="space-y-2 text-dense">
              {report.constraints.length ? (
                report.constraints.map((c, i) => (
                  <li key={i}>
                    <strong>{c.type}</strong> · {c.message}
                  </li>
                ))
              ) : (
                <li>
                  No recorded constraints. Delivery feasibility remains
                  unvalidated.
                </li>
              )}
            </ul>
          </Section>
        </>
      )}
      {tab === "compare" && (
        <Section
          title="Compare investment strategies"
          description="Known costs and projected maturity; fiscal start years, currencies and horizons remain explicit."
        >
          <Link
            className="text-dense text-link hover:underline"
            href={`/reports?pack=strategic&preset=comparison&scenario=${selected.id}${historical ? `&cycle=${historical.cycleId}` : ""}`}
          >
            Prepare executive scenario trade-offs report (working scenario is
            the baseline)
          </Link>
          <MultiSelect
            label="Scenarios to compare"
            options={data.rows
              .filter((r) => r.kind === "scenario")
              .map((r) => ({ id: r.id, label: String(r.values.title) }))}
            value={compareIds}
            onChange={setCompareIds}
          />
          <DataTable className="mt-4">
            <thead>
              <tr>
                <Th>Scenario</Th>
                <Th>Three / five-year cost</Th>
                <Th>Investment / expense mix</Th>
                <Th>Known funding shortfall</Th>
                <Th>Investments / workforce</Th>
                <Th>Strategic outcomes</Th>
              </tr>
            </thead>
            <tbody>
              {compareIds.map((id) => {
                const row = data.rows.find((r) => r.id === id);
                if (!row) return null;
                const result = comparisons.get(id) ?? {
                  report: null,
                  error: "Projection unavailable",
                  schedule: null,
                };
                const r = result.report;
                if (!r)
                  return (
                    <Tr key={id}>
                      <RowHeader>{String(row.values.title)}</RowHeader>
                      <Td colSpan={5}>{result.error}</Td>
                    </Tr>
                  );
                const m = (v: string | null) =>
                  v === null ? "Unknown" : formatMoney(v, r.scenario.currency);
                const expense = (personnel: boolean) => {
                  const values = r.annual.flatMap((a) =>
                    a.details
                      .filter((d) => d.personnel === personnel)
                      .map((d) => d.total),
                  );
                  return r.scenario.baselineAnnualCost != null ||
                    values.some((v) => v === null)
                    ? null
                    : sumMoney(values);
                };
                const positions = workforce.positions.filter(
                  (p) =>
                    p.status === "proposed" &&
                    r.members.some((i) => i.positionId === p.id && i.included),
                );
                const comparedSchedule = result.schedule;
                const gaps =
                  comparedSchedule?.annual[4].gaps ?? r.annual[4].gaps;
                const work = r.planningRows.filter(
                  (i) => i.kind === "initiative",
                );
                return (
                  <Tr key={id}>
                    <RowHeader>
                      {r.scenario.title}
                      <p className="text-meta font-normal">
                        {r.scenario.startYear}–{r.scenario.startYear + 4} ·{" "}
                        {r.scenario.currency}
                        <br />
                        {r.complete
                          ? "Complete known costs"
                          : "Incomplete · known subtotal"}
                      </p>
                    </RowHeader>
                    <Td>
                      {m(total(r, 3))}
                      <br />
                      {m(r.cumulative)}
                    </Td>
                    <Td>
                      Incremental{" "}
                      {r.annual.some((a) => a.baselineComplete === false)
                        ? "Unknown"
                        : m(sumMoney(r.annual.map((a) => a.incremental)))}
                      <br />
                      Non-personnel {m(expense(false))}
                      <br />
                      {showCompensation
                        ? `Personnel ${m(expense(true))}`
                        : "Personnel hidden"}
                      <br />
                      Separate savings{" "}
                      {m(
                        sumMoney(
                          r.annual.flatMap((a) =>
                            a.details
                              .filter((d) => d.category === "savings")
                              .map((d) => d.total),
                          ),
                        ),
                      )}
                    </Td>
                    <Td>
                      {r.annual.some((a) => a.budget === null)
                        ? "Funding unknown"
                        : m(
                            sumMoney(
                              r.annual.map((a) =>
                                Prisma.Decimal.max(
                                  0,
                                  new Prisma.Decimal(a.total).minus(a.budget!),
                                ).toFixed(2),
                              ),
                            ),
                          )}
                      {r.annual.map((a) => (
                        <p className="text-meta" key={a.year}>
                          {a.year}:{" "}
                          {a.budget === null
                            ? "Unknown"
                            : m(
                                Prisma.Decimal.max(
                                  0,
                                  new Prisma.Decimal(a.total).minus(a.budget),
                                ).toFixed(2),
                              )}
                        </p>
                      ))}
                    </Td>
                    <Td>
                      {comparedSchedule?.maturity && (
                        <p className="mb-2 text-meta">
                          Projected program maturity (1 / 3 / 5 years):{" "}
                          {comparedSchedule.maturity.program
                            .filter((_, n) => [0, 2, 4].includes(n))
                            .map((p) => p.projected?.toFixed(2) ?? "Unknown")
                            .join(" / ")}
                          <br />
                          {comparedSchedule.maturity.program[4].atTarget}{" "}
                          at/above target ·{" "}
                          {comparedSchedule.maturity.program[4].aboveTarget}{" "}
                          exceed target ·{" "}
                          {comparedSchedule.maturity.program[4].insufficient}{" "}
                          with unavailable/outstanding information. Baselines
                          included; unknown assessments excluded.
                        </p>
                      )}
                      {work.length} included /{" "}
                      {improvements.length - work.length} excluded improvements
                      <br />
                      {
                        planning.rows.filter(
                          (p) =>
                            p.kind === "technology" &&
                            p.values.state !== "retired" &&
                            (r.members.find((i) => i.technologyId === p.id)
                              ?.included ??
                              p.values.state === "existing"),
                        ).length
                      }{" "}
                      technology
                      <br />
                      {positions.length} proposed positions ·{" "}
                      {positions.reduce((s, p) => s + p.fte, 0)} FTE
                      <br />
                      {
                        r.members.filter((i) => i.startDate || i.endDate).length
                      }{" "}
                      timing overrides
                      <br />
                      {
                        r.members.filter(
                          (member) =>
                            member.included &&
                            member.startDate &&
                            r.lines.some(
                              (line) =>
                                resourceIdentity(line) ===
                                  resourceIdentity(member) &&
                                line.startDate &&
                                member.startDate! > line.startDate,
                            ),
                        ).length
                      }{" "}
                      deferred resource starts
                      <br />
                      {
                        r.constraints.filter(
                          (c) =>
                            c.type === "Unfunded resource" ||
                            c.type === "Dependency omitted",
                        ).length
                      }{" "}
                      missing requirements
                      {comparedSchedule && (
                        <p className="mt-2 text-meta">
                          Year 1: {comparedSchedule.annual[0].fte.toFixed(2)}{" "}
                          available FTE ·{" "}
                          {Math.round(
                            comparedSchedule.annual[0].productive,
                          ).toLocaleString()}{" "}
                          productive h −{" "}
                          {Math.round(
                            comparedSchedule.annual[0].operational,
                          ).toLocaleString()}{" "}
                          operational h ={" "}
                          {Math.round(
                            comparedSchedule.annual[0].strategic,
                          ).toLocaleString()}{" "}
                          strategic h.
                          <br />
                          Year 3 / 5 completions:{" "}
                          {comparedSchedule.annual[2].completed} /{" "}
                          {comparedSchedule.annual[4].completed}.<br />
                          {
                            comparedSchedule.improvements.filter(
                              (i) =>
                                i.state === "unscheduled" ||
                                i.state === "deferred",
                            ).length
                          }{" "}
                          unscheduled/deferred ·{" "}
                          {
                            comparedSchedule.improvements.filter((i) =>
                              i.constraints.some((c) => c.type === "capacity"),
                            ).length
                          }{" "}
                          resource bottlenecks.
                          <br />
                          {
                            comparedSchedule.improvements.filter((i) => i.late)
                              .length
                          }{" "}
                          miss requested completion.
                          <br />
                          {id !== selected.id && schedule
                            ? comparedSchedule.improvements.filter(
                                (i) =>
                                  i.end !==
                                  schedule.improvements.find(
                                    (s) => s.id === i.id,
                                  )?.end,
                              ).length
                            : 0}{" "}
                          completion dates differ from working scenario.
                        </p>
                      )}
                    </Td>
                    <Td>
                      {
                        gaps.filter(
                          (g) =>
                            g.target !== null &&
                            g.projected !== null &&
                            g.projected >= g.target,
                        ).length
                      }{" "}
                      at target
                      <br />
                      {gaps.filter((g) => g.projected === 6).length} Pioneering
                      <br />
                      {
                        gaps.filter(
                          (g) =>
                            g.target !== null &&
                            (g.projected === null || g.projected < g.target),
                        ).length
                      }{" "}
                      maturity gaps
                      <br />
                      {
                        gaps.filter(
                          (g) => g.projected === null || g.target === null,
                        ).length
                      }{" "}
                      unknown
                      <br />
                      {
                        new Set(
                          work.flatMap(
                            (i) => i.values.objectiveIds as string[],
                          ),
                        ).size
                      }{" "}
                      objectives supported
                      <br />
                      {
                        planning.rows.filter(
                          (i) =>
                            i.kind === "issue" &&
                            i.values.status !== "resolved" &&
                            work.some(
                              (w) =>
                                (w.values.issueIds as string[]).includes(
                                  i.id,
                                ) ||
                                (i.values.initiativeIds as string[]).includes(
                                  w.id,
                                ),
                            ),
                        ).length
                      }{" "}
                      deficiencies with planned coverage
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </DataTable>
          <details className="pc-disclosure mt-4">
            <summary>Capability maturity by scenario</summary>
            <div className="p-3">
              <DataTable caption="Projected capability maturity comparison">
                <thead>
                  <tr>
                    <Th>Capability</Th>
                    <Th>Assessed / target</Th>
                    {compareIds.map((id) => (
                      <Th key={id}>
                        {String(
                          data.rows.find((r) => r.id === id)?.values.title ??
                            id,
                        )}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {capabilities
                    .filter((c) => c.applicable)
                    .map((c) => (
                      <Tr key={c.id}>
                        <RowHeader>
                          {c.code} · {c.name}
                        </RowHeader>
                        <Td>
                          {c.currentLevel ?? "Not assessed"} /{" "}
                          {c.targetLevel ?? "Not set"}
                        </Td>
                        {compareIds.map((id) => {
                          const p = comparisons
                            .get(id)
                            ?.schedule?.maturity?.capabilities.find(
                              (p) => p.id === c.id,
                            );
                          return (
                            <Td key={id}>
                              {p ? (
                                <>
                                  {p.years[2].year}:{" "}
                                  {p.years[2].projected ?? "Unknown"} ·{" "}
                                  {p.years[4].year}:{" "}
                                  {p.years[4].projected ?? "Unknown"}
                                  <br />
                                  Target date:{" "}
                                  {p.targetDate ?? "Not established"}
                                  <br />
                                  {p.outcomes.length} mapped outcomes ·{" "}
                                  {p.unmapped} unmapped improvements
                                  {p.outcomes.some((o) => !o.date)
                                    ? " · Outstanding constraints"
                                    : ""}
                                </>
                              ) : (
                                "Maturity mappings unavailable in this capture"
                              )}
                            </Td>
                          );
                        })}
                      </Tr>
                    ))}
                </tbody>
              </DataTable>
            </div>
          </details>
        </Section>
      )}
      {targetDraft && (
        <RecordEditor
          draft={targetDraft}
          fields={financeFields("target", data, planning, workforce)}
          title="Annual scenario target override"
          endpoint="/api/finance"
          onClose={() => setTargetDraft(null)}
          onSaved={() => {
            setTargetDraft(null);
            void run(refresh);
          }}
        />
      )}
    </div>
  );
}
function FinancialTable({
  report,
  showCompensation,
  funding,
  onFunding,
  editable,
}: {
  report: Report;
  showCompensation: boolean;
  funding: Record<string, string>;
  onFunding: (year: number, value: string) => void;
  editable: boolean;
}) {
  const money = (v: string | null) =>
    v === null ? "Unknown" : formatMoney(v, report.scenario.currency);
  const subtotal = (
    a: Report["annual"][number],
    predicate: (d: Report["annual"][number]["details"][number]) => boolean,
    requireAllocation = false,
  ) => {
    if (
      requireAllocation &&
      a.details.some((d) => d.category === "reported-baseline")
    )
      return null;
    const values = a.details.filter(predicate).map((d) => d.total);
    return values.some((v) => v === null) ? null : sumMoney(values);
  };
  const categories = [
    {
      label: "Existing non-personnel expenses",
      values: report.annual.map((a) =>
        subtotal(
          a,
          (d) =>
            !d.personnel && d.existing && d.category !== "reported-baseline",
          true,
        ),
      ),
    },
    {
      label: "New non-personnel investments",
      values: report.annual.map((a) =>
        subtotal(a, (d) => !d.personnel && !d.existing),
      ),
    },
    {
      label: "Authorized personnel",
      personnel: true,
      values: report.annual.map((a) =>
        subtotal(a, (d) => d.personnel && d.existing, true),
      ),
    },
    {
      label: "Proposed personnel",
      personnel: true,
      values: report.annual.map((a) =>
        subtotal(a, (d) => d.personnel && !d.existing),
      ),
    },
    ...(report.scenario.baselineAnnualCost != null
      ? [
          {
            label: "Unallocated reported baseline",
            values: report.annual.map((a) =>
              subtotal(a, (d) => d.category === "reported-baseline"),
            ),
          },
        ]
      : []),
    {
      label: "Non-personnel budget",
      values: report.annual.map((a) =>
        subtotal(
          a,
          (d) => !d.personnel && d.category !== "reported-baseline",
          true,
        ),
      ),
    },
    {
      label: "Personnel budget (fully burdened)",
      personnel: true,
      values: report.annual.map((a) => subtotal(a, (d) => d.personnel, true)),
    },
    {
      label: "Total program budget (known)",
      values: report.annual.map((a) => a.total),
    },
    {
      label: "Incremental investment / reduction",
      values: report.annual.map((a) =>
        a.baselineComplete === false ? null : a.incremental,
      ),
    },
    {
      label: "Applicable separate savings",
      values: report.annual.map((a) =>
        subtotal(a, (d) => d.category === "savings"),
      ),
    },
    {
      label: "Funding surplus / (shortfall) · known costs",
      values: report.annual.map((a) =>
        a.budget === null ||
        (a.missing.length > 0 &&
          !new Prisma.Decimal(a.total).greaterThan(a.budget))
          ? null
          : delta(a.budget, a.total),
      ),
    },
  ];
  return (
    <DataTable tableClassName="table-fixed">
      <thead>
        <tr>
          <Th className="w-[24%]">Financial category</Th>
          {report.annual.map((a) => (
            <Th key={a.year}>
              FY {a.year}
              <span className="block text-meta">{a.detail}</span>
            </Th>
          ))}
          <Th>Cumulative</Th>
        </tr>
      </thead>
      <tbody>
        {categories.map((row) => (
          <Tr key={row.label}>
            <RowHeader>{row.label}</RowHeader>
            {row.values.map((v, i) => (
              <Td key={i}>
                {row.personnel && !showCompensation ? "Hidden" : money(v)}
              </Td>
            ))}
            <Td>
              {row.personnel && !showCompensation
                ? "Hidden"
                : row.values.some((v) => v === null)
                  ? "Unknown"
                  : money(sumMoney(row.values))}
            </Td>
          </Tr>
        ))}
        <Tr>
          <RowHeader>Available funding limit</RowHeader>
          {report.annual.map((a) => (
            <Td key={a.year}>
              {editable ? (
                <input
                  aria-label={`Funding limit FY ${a.year}`}
                  className="form-input w-full min-w-0"
                  inputMode="decimal"
                  value={funding[a.year] ?? a.budget ?? ""}
                  placeholder="Unknown"
                  onChange={(e) => onFunding(a.year, e.target.value)}
                />
              ) : (
                money(a.budget)
              )}
            </Td>
          ))}
          <Td>
            {report.annual.some((a) => a.budget === null)
              ? "Unknown"
              : money(sumMoney(report.annual.map((a) => a.budget)))}
          </Td>
        </Tr>
        <Tr>
          <RowHeader>Incomplete cost lines</RowHeader>
          {report.annual.map((a) => (
            <Td key={a.year}>{a.missing.length}</Td>
          ))}
          <Td>{report.complete ? "Complete" : "Incomplete"}</Td>
        </Tr>
      </tbody>
    </DataTable>
  );
}
function BudgetInvestments({
  data,
  assumptions,
  query,
  onChange,
  readOnly,
  scenario,
  onYear,
}: {
  scenario: Scenario;
  onYear: (id: string, year: number | null) => void;
  readOnly: boolean;
  data: FinanceData;
  assumptions: ReturnType<typeof readScenarioAssumptions>;
  query: string;
  onChange: (ids: string[]) => void;
}) {
  const [selection, setSelection] = useState("");
  const matches =
    data.annualBudgets?.lines.filter(
      (l) =>
        `${l.title} ${l.worksheet} ${data.annualBudgets?.plans.find((p) => p.id === l.planId)?.label}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (!selection ||
          assumptions.budgetIds.includes(l.id) === (selection === "included")),
    ) ?? [];
  return (
    <div className="space-y-3">
      <Toolbar>
        <FilterSelect
          label="Budget selection"
          value={selection}
          onChange={setSelection}
        >
          <option value="">All requests</option>
          <option value="included">Included</option>
          <option value="excluded">Excluded</option>
        </FilterSelect>
        <Button
          variant="outline"
          size="sm"
          disabled={readOnly}
          onClick={() =>
            onChange([
              ...new Set([
                ...assumptions.budgetIds,
                ...matches.map((l) => l.id),
              ]),
            ])
          }
        >
          Include matching requests
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={readOnly}
          onClick={() =>
            onChange(
              assumptions.budgetIds.filter(
                (id) => !matches.some((l) => l.id === id),
              ),
            )
          }
        >
          Exclude matching requests
        </Button>
      </Toolbar>
      <DataTable className="max-h-96 overflow-auto">
        <thead>
          <tr>
            <Th>Included</Th>
            <Th>Request</Th>
            <Th>Fiscal year</Th>
            <Th>Requested</Th>
            <Th>Approved</Th>
            <Th>Source relationship</Th>
          </tr>
        </thead>
        <tbody>
          {matches.map((l) => {
            const plan = data.annualBudgets!.plans.find(
              (p) => p.id === l.planId,
            )!;
            const m = (v: string | null) =>
              v === null ? "Unknown" : formatMoney(v, plan.currency);
            return (
              <Tr key={l.id}>
                <Td>
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    aria-label={`Include request ${l.title}`}
                    checked={assumptions.budgetIds.includes(l.id)}
                    onChange={(e) =>
                      onChange(
                        e.target.checked
                          ? [...assumptions.budgetIds, l.id]
                          : assumptions.budgetIds.filter((id) => id !== l.id),
                      )
                    }
                  />
                </Td>
                <RowHeader>
                  {l.title}
                  <p className="text-meta font-normal">
                    {l.worksheet} · {l.recurrence}
                  </p>
                </RowHeader>
                <Td>
                  {plan.label}
                  <p className="text-meta">
                    {plan.periodStart} – {plan.periodEnd}
                  </p>
                  <details>
                    <summary className="cursor-pointer text-meta text-link">
                      {assumptions.budgetYears[l.id]
                        ? `Scenario FY ${assumptions.budgetYears[l.id]}`
                        : "Inherited fiscal period"}
                    </summary>
                    <label className="block text-meta">
                      Scenario fiscal year
                      <select
                        aria-label={`Scenario fiscal year for ${l.title}`}
                        disabled={readOnly}
                        className="form-input mt-1 w-full"
                        value={assumptions.budgetYears[l.id] ?? ""}
                        onChange={(e) =>
                          onYear(
                            l.id,
                            e.target.value ? Number(e.target.value) : null,
                          )
                        }
                      >
                        <option value="">Inherited</option>
                        {Array.from(
                          { length: 5 },
                          (_, i) => scenario.startYear + i,
                        ).map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="text-meta text-muted-foreground">
                      Financial timing only. Original request and release stay
                      intact.
                    </p>
                  </details>
                </Td>
                <Td>{m(l.requested)}</Td>
                <Td>{m(l.revisedApproved ?? l.approved)}</Td>
                <Td>
                  {l.additionalExpense
                    ? "Separate additional expense"
                    : l.technologyId
                      ? "Replaces covered Technology estimate"
                      : l.obligationId
                        ? "Replaces covered renewal"
                        : l.initiativeId
                          ? "Replaces covered Improvement expense"
                          : "Standalone expense"}
                  <p className="text-meta">
                    {plan.status} ·{" "}
                    {humanize(l.component.replace("resource-", ""))}
                  </p>
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </DataTable>
      {!matches.length && (
        <p className="text-dense text-muted-foreground">
          No matching budget requests.
        </p>
      )}
    </div>
  );
}
