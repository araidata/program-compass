"use client";
import { cn } from "@/lib/utils";
import { financialDepartmentLabel } from "@/lib/domain/financial-department";
import { defaultMethods } from "@/lib/domain/methods";
import {
  costLines,
  renewalPeriodSummary,
  type FinanceData,
} from "@/lib/domain/finance";
import { Prisma } from "@/generated/prisma/browser";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { FileDown, Plus } from "lucide-react";
import { MultiSelect } from "@/components/ui/multi-select";
import { Button } from "@/components/ui/button";
import { Input, BudgetCurrency } from "./worksheet-inputs";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { SaveIndicator } from "@/components/ui/states";
import {
  worksheets,
  newBudgetLine,
  requestedAmount,
  toCents,
  fromCents,
  type BudgetsData,
  type BudgetLine,
  type BudgetLineInput,
} from "@/lib/domain/budgets";
import {
  calculateAccountRollups,
  calculateBudgetTotals,
  dollarChange,
  percentageChange,
} from "@/lib/domain/budget-calculations";
import { technologyCost } from "@/lib/domain/improvements";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { RenewalsData } from "@/lib/domain/renewals";
import type * as Source from "@/types/budget";
import {
  SummaryWorksheet,
  BudgetListControls,
  EntryWorksheetGrid,
  FinancialSummaryStrip,
  BudgetRowDetail,
  DeleteBudgetRowSheet,
} from "./worksheet-presentation";

const componentLabels: Record<string, string> = {
  "resource-once": "One-time acquisition / implementation",
  "resource-license": "Annual licensing",
  "resource-operating": "Annual operating costs",
  "resource-recurring": "All recurring source costs",
  additional: "Separate recurring service",
};

// Presentation adapter only. Native nullable Decimal values remain authoritative.
function presentation(
  line: BudgetLine,
  label: string,
): Source.BudgetAnnualFinancial {
  return {
    id: line.id,
    budgetPlanId: line.planId,
    scenarioId: "",
    fiscalYear: label,
    budgetItemId: line.id,
    accountId: line.accountId,
    accountOverrideId: line.accountOverrideId ?? undefined,
    worksheet: line.worksheet,
    sortOrder: line.sortOrder,
    proposedAmountCents:
      line.requested === null ? NaN : toCents(line.requested),
    requestedAmountCents:
      line.requested === null ? NaN : toCents(line.requested),
    approvedAmountCents: line.approved === null ? NaN : toCents(line.approved),
    revisedApprovedAmountCents:
      line.revisedApproved === null ? NaN : toCents(line.revisedApproved),
    priorApprovedAmountCents: 0,
    currentApprovedAmountCents: 0,
    baseAmountCents: 0,
    forecastAmountCents: 0,
    encumberedAmountCents: 0,
    actualAmountCents: 0,
    unitCostCents: 0,
    quantity: 1,
    oneTimeAmountCents: 0,
    recurringAmountCents: 0,
    savingsAmountCents: 0,
    costAvoidanceAmountCents: 0,
    fundingStatus: "Requested",
    recurrence: line.recurrence,
    reviewState: "Updated",
    isNewRequest: !line.obligationId,
    isRecurring: line.recurrence === "Recurring",
    isOneTime: line.recurrence === "One-Time",
    isRetired: false,
    comments: line.notes,
    businessJustification: line.justification,
    riskIfNotFunded: line.risk,
    owner: "",
  };
}
function item(
  line: BudgetLine,
  financialDepartment?: { id: string; name: string },
): Source.BudgetItem {
  return {
    id: line.id,
    name: line.title,
    departmentName: financialDepartmentLabel(
      line.financialDepartmentId,
      financialDepartment as BudgetsData["financialDepartment"],
    ),
    description: line.description,
    vendorId: line.vendor,
    owner: "",
    strategicProgramArea: "",
    active: true,
  };
}
export function BudgetWorkspace({
  initial,
  finance,
  planning,
  workforce,
  renewals,
  canEdit,
}: {
  initial: BudgetsData;
  finance: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  renewals: RenewalsData;
  canEdit: boolean;
}) {
  const params = useSearchParams(),
    router = useRouter();
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState(
    params.get("fy") ?? initial.plans[0]?.id ?? "",
  );
  const initialTab = params.get("worksheet");
  const [tab, setTab] = useState<(typeof worksheets)[number]>(
    worksheets.find((w) => w === initialTab) ?? "Summary",
  );
  const department = data.financialDepartment?.id ?? "";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("order");
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<BudgetLine | null>(null);
  useEffect(() => {
    if (!draft) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BudgetLine | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false),
    [startYear, setStartYear] = useState(String(new Date().getFullYear() + 1));
  const plan = data.plans.find((p) => p.id === selected);
  const editable = canEdit && plan?.status === "Draft";
  const all = selected === "all";
  const prior =
    plan &&
    data.plans.find(
      (p) =>
        p.periodEnd ===
        new Date(new Date(plan.periodStart + "T00:00:00Z").getTime() - 86400000)
          .toISOString()
          .slice(0, 10),
    );
  const displayLines = data.lines.map((l) => (draft?.id === l.id ? draft : l));
  if (draft && !data.lines.some((l) => l.id === draft.id))
    displayLines.push(draft);
  const scoped = displayLines.filter(
    (l) =>
      (all || l.planId === selected) &&
      (!data.financialDepartment ||
        !l.financialDepartmentId ||
        l.financialDepartmentId === department),
  );
  const scopeCurrencies = [
    ...new Set(
      scoped.map((l) => data.plans.find((p) => p.id === l.planId)!.currency),
    ),
  ];
  const mixedCurrencies = scopeCurrencies.length > 1;
  const priorLines = data.lines.filter(
    (l) =>
      l.planId === prior?.id &&
      (!data.financialDepartment ||
        !l.financialDepartmentId ||
        l.financialDepartmentId === department),
  );
  const annuals = scoped.map((l) =>
    presentation(l, data.plans.find((p) => p.id === l.planId)!.label),
  );
  const priors = priorLines.map((l) => presentation(l, prior!.label));
  const accounts: Source.BudgetAccount[] = data.accounts.map((a) => ({
    ...a,
    defaultWorksheet: a.worksheet as Source.BudgetWorksheetType,
  }));
  const comparisonRows = worksheets.slice(1).map((worksheet) => {
    const current = annuals.filter((l) => l.worksheet === worksheet),
      previous = priors.filter((l) => l.worksheet === worksheet);
    const currentTotal = calculateBudgetTotals(current).totalProposedCents,
      priorTotal = calculateBudgetTotals(previous).totalProposedCents;
    return {
      worksheet,
      currentTotal,
      priorTotal,
      change: dollarChange(priorTotal, currentTotal),
      percentChange: percentageChange(priorTotal, currentTotal),
      lineCount: current.length,
    };
  });
  const activeComparison = comparisonRows.find((r) => r.worksheet === tab);
  const filtered = scoped
    .filter(
      (l) =>
        l.worksheet === tab &&
        (!search ||
          [
            l.title,
            l.description,
            l.vendor,
            l.notes,
            ...Object.values(l.details),
          ]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.title.localeCompare(b.title)
        : sort === "amount"
          ? Number(b.requested ?? -1) - Number(a.requested ?? -1)
          : a.sortOrder - b.sortOrder,
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 25));
  const shown = filtered.slice(
    (Math.min(page, pages) - 1) * 25,
    Math.min(page, pages) * 25,
  );
  function context(fy: string, worksheet: typeof tab) {
    const next = new URLSearchParams(params.toString());
    next.set("fy", fy);
    next.set("worksheet", worksheet);
    next.set("department", department);
    router.replace(`/budgets?${next}`, { scroll: false });
  }
  function leave() {
    if (draft && !window.confirm("Discard unsaved budget edits?")) return false;
    setDraft(null);
    setDetailId(null);
    setError("");
    return true;
  }
  async function mutate(body: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Budget could not be saved");
      setData(result.data);
      setDraft(null);
      setDetailId(null);
      setPendingDelete(null);
      return result.data as BudgetsData & { id?: string };
    } catch (e) {
      setError(e instanceof Error ? e.message : "Budget could not be saved");
      return null;
    } finally {
      setBusy(false);
    }
  }
  function update(patch: Partial<BudgetLine>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }
  function updateDetails(_id: string, field: string, value: string) {
    if (!draft) return;
    const current = draft.details[field];
    const next =
      typeof current === "number" || field.endsWith("Cents")
        ? value === "" && field.endsWith("Cents")
          ? null
          : field.endsWith("Cents")
            ? toCents(value || "0")
            : Number(value || "0")
        : value;
    const details = { ...draft.details, [field]: next };
    update({
      ...(field === "notes" ? { notes: value } : {}),
      ...([
        "training",
        "equipment",
        "conference",
        "conferenceOrTrip",
        "organization",
        "productOrEmployee",
      ].includes(field)
        ? { title: value || draft.title }
        : {}),
      details,
      requested: requestedAmount(draft.worksheet, details, draft.requested),
    });
  }
  function begin(line: BudgetLine) {
    if (!editable || busy) return;
    if (draft?.id !== line.id && !leave()) return;
    setDraft(structuredClone(line));
  }
  async function save() {
    if (!draft || busy) return;
    const invalid = document.querySelector<HTMLInputElement>(
      "[data-budget-workspace] input:invalid",
    );
    if (invalid) {
      invalid.reportValidity();
      return;
    }
    const values = Object.fromEntries(
      Object.entries(draft).filter(
        ([key]) => !["expenditureId", "attribution"].includes(key),
      ),
    ) as BudgetLineInput;
    if (!data.lines.some((l) => l.id === draft.id)) {
      delete (values as Partial<BudgetLineInput>).id;
      delete (values as Partial<BudgetLineInput>).revision;
    }
    await mutate({ operation: "save", values });
  }
  function create() {
    if (!plan || tab === "Summary" || !editable || !leave()) return;
    const account = accounts.find(
      (a) => a.active && a.defaultWorksheet === tab,
    );
    if (!account) return;
    setDraft({
      ...newBudgetLine(plan.id, tab, account.id),
      financialDepartmentId: data.financialDepartment?.id ?? null,
      id: crypto.randomUUID(),
      revision: "",
      expenditureId: "",
      attribution: {},
    });
  }
  function duplicate(line: Source.BudgetAnnualFinancial) {
    if (!editable || !leave()) return;
    const original = data.lines.find((l) => l.id === line.id)!;
    const linked =
      original.technologyId || original.obligationId || original.initiativeId;
    if (
      linked &&
      !window.confirm(
        "Create a distinct additional expense? This copy will have its own expenditure identity and no source cost reference. Supporting initiatives are retained.",
      )
    )
      return;
    setDraft({
      ...structuredClone(original),
      additionalExpense: true,
      id: crypto.randomUUID(),
      revision: "",
      expenditureId: "",
      technologyId: null,
      initiativeId: null,
      obligationId: null,
      title: `${original.title.slice(0, 140)} (copy)`,
      approved: null,
      revisedApproved: null,
    });
  }
  const mapDetails = <T,>(worksheet: typeof tab) =>
    new Map(
      shown
        .filter((l) => l.worksheet === worksheet)
        .map((l) => [
          l.id,
          {
            annualFinancialId: l.id,
            ...Object.fromEntries(
              Object.entries(l.details).map(([k, v]) => [
                k,
                v === null ? NaN : v,
              ]),
            ),
          } as T,
        ]),
    );
  const detailLine = detailId
    ? displayLines.find((l) => l.id === detailId)
    : null;
  const teams = workforce.teams ?? [];
  const technologies = planning.rows.filter(
    (r) => r.kind === "technology" && r.values.state === "proposed",
  );
  function sourceEstimate(
    resourceId: string,
    component: BudgetLine["component"],
  ): string | null {
    if (!plan) return null;
    const resolved = costLines(
      { ...finance, renewals: undefined },
      planning,
      workforce,
      {
        title: "Annual request source basis",
        kind: "minimum-requirements",
        source: "Native authoritative source estimates",
        methodVersionId: finance.methods[0]?.id ?? "default",
        startYear: Number(plan.periodStart.slice(0, 4)),
        fiscalStartMonth: Number(plan.periodStart.slice(5, 7)),
        currency: plan.currency,
        active: true,
      },
    );
    const matches = resolved.filter(
      (l) =>
        (l.technologyId === resourceId || l.initiativeId === resourceId) &&
        (l.component === component ||
          (component === "resource-recurring" &&
            [
              "resource-license",
              "resource-operating",
              "resource-recurring",
            ].includes(l.component))),
    );
    if (
      !matches.length ||
      matches.some((l) => l.amount === null || l.currency !== plan.currency)
    )
      return null;
    return matches
      .reduce((total, l) => total.plus(l.amount!), new Prisma.Decimal(0))
      .toFixed(2);
  }
  function referenceObligation(id: string) {
    if (!draft || !plan) return;
    const obligation = renewals.obligations.find((o) => o.id === id);
    if (!obligation) {
      update({ obligationId: null });
      return;
    }
    const cycles = renewals.cycles.filter(
      (c) =>
        c.obligationId === id &&
        c.serviceStart <= plan.periodEnd &&
        c.serviceEnd >= plan.periodStart,
    );
    const cycle = cycles.at(-1);
    const summary = renewalPeriodSummary(
      { ...renewals, obligations: [obligation], cycles },
      plan.periodStart,
      finance.methods[0] ?? defaultMethods,
      plan.currency,
    );
    const requested =
      cycles.length &&
      obligation.currency === plan.currency &&
      !summary.forecast.unknown
        ? summary.forecast.amount
        : null;
    const details = { ...draft.details };
    for (const [quantity, price] of [
      ["quantity", "costCents"],
      ["quantity", "unitCostCents"],
      ["amount", "rateCents"],
      ["peopleCount", "annualFeeCents"],
    ])
      if (price in details) {
        details[quantity] = 1;
        details[price] = requested == null ? null : toCents(requested);
      }
    if (draft.worksheet === "Software and SaaS" && cycle)
      details.reseller = cycle.reseller;
    update({
      obligationId: id,
      technologyId: null,
      initiativeId: null,
      component: obligation.coverage as BudgetLine["component"],
      recurrence: "Recurring",
      title: cycle?.productOrService ?? draft.title,
      vendor: cycle?.vendor ?? draft.vendor,
      details,
      requested: requestedAmount(draft.worksheet, details, requested),
    });
  }
  function referenceTechnology(id: string) {
    if (!draft) return;
    const record = technologies.find((r) => r.id === id);
    if (!record) {
      update({ technologyId: null });
      return;
    }
    const cost = technologyCost(record.values);
    const component =
      draft.component !== "resource-once" && cost.basis === "selected-option"
        ? "resource-recurring"
        : draft.component;
    const amount = sourceEstimate(id, component);
    const requested = amount == null ? null : String(amount);
    const details = { ...draft.details };
    if ("unitCostCents" in details) {
      details.quantity = 1;
      details.unitCostCents = amount == null ? null : toCents(String(amount));
    }
    if ("rateCents" in details) {
      details.amount = 1;
      details.rateCents = amount == null ? null : toCents(String(amount));
    }
    update({
      component,
      technologyId: id,
      initiativeId: null,
      obligationId: null,
      title: String(cost.product ?? record.values.title),
      description: String(record.values.description ?? ""),
      vendor: String(record.values.vendor ?? ""),
      justification: String(
        record.values.rationale ?? record.values.description ?? "",
      ),
      requested: requestedAmount(draft.worksheet, details, requested),
      details,
    });
  }
  const compact = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: plan?.currency ?? scopeCurrencies[0] ?? "USD",
    notation: "compact",
    maximumFractionDigits: 2,
  });
  const tabTotal = (w: (typeof worksheets)[number]) => {
    if (w === "Summary" || mixedCurrencies || (!plan && !all)) return null;
    const row = comparisonRows.find((r) => r.worksheet === w);
    return row && row.lineCount ? compact.format(row.currentTotal / 100) : null;
  };
  return (
    <BudgetCurrency.Provider
      value={plan?.currency ?? scopeCurrencies[0] ?? "USD"}
    >
      <div data-budget-workspace className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="text-title">
            {all ? "All Fiscal Years" : (plan?.label ?? "Annual")} Cybersecurity
            Budget
          </h1>
          {plan ? (
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-meta font-medium",
                plan.status === "Approved"
                  ? "bg-positive-subtle text-positive"
                  : plan.status === "Submitted"
                    ? "bg-accent text-accent-foreground"
                    : "bg-caution-subtle text-caution",
              )}
            >
              {plan.status}
            </span>
          ) : null}
          <label className="sr-only" htmlFor="budget-department">
            Department
          </label>
          <select
            id="budget-department"
            aria-label="Department"
            className="h-8 rounded-md border border-input bg-card px-2 text-dense"
            value={department}
            onChange={() => undefined}
          >
            <option value={department}>
              {data.financialDepartment?.name ?? "Not recorded"}
            </option>
          </select>
          <select
            aria-label="Fiscal Year"
            className="h-8 rounded-md border border-input bg-card px-2 text-dense text-foreground"
            value={selected}
            onChange={(e) => {
              if (leave()) {
                setSelected(e.target.value);
                setPage(1);
                context(e.target.value, tab);
              }
            }}
          >
            <option value="">Select fiscal year</option>
            <option value="all">All Fiscal Years</option>
            {data.plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          {plan ? (
            <span className="text-meta text-muted-foreground tabular">
              {plan.periodStart} – {plan.periodEnd} · {plan.currency}
            </span>
          ) : null}
          {draft && (
            <span className="text-meta text-caution">
              Unsaved local changes
            </span>
          )}
          <div className="ml-auto flex items-center gap-2 whitespace-nowrap">
            {editable && tab !== "Summary" && (
              <Button
                size="sm"
                variant="secondary"
                onClick={create}
                disabled={busy || !!draft}
              >
                <Plus />
                Add Row
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={!plan || !!draft}
              onClick={() => {
                const link = document.createElement("a");
                link.href = `/api/budgets/export?plan=${plan!.id}${params.get("release") ? `&release=${params.get("release")}` : params.get("cycle") ? `&cycle=${params.get("cycle")}` : ""}`;
                link.download = "";
                link.click();
              }}
            >
              <FileDown />
              Export
            </Button>
            {canEdit && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCreateOpen(true)}
                disabled={!!draft}
              >
                New Fiscal Year
              </Button>
            )}
            {canEdit && plan && plan.status !== "Approved" && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !!draft}
                onClick={() =>
                  void mutate({
                    operation: "release",
                    id: plan.id,
                    revision: plan.revision,
                    status: "Approved",
                  })
                }
              >
                Approve Budget
              </Button>
            )}
            {canEdit && plan && (
              <Button
                size="sm"
                variant={plan.status === "Draft" ? "default" : "outline"}
                disabled={busy || !!draft}
                onClick={() =>
                  void mutate({
                    operation: "release",
                    id: plan.id,
                    revision: plan.revision,
                    status: plan.status === "Draft" ? "Submitted" : "Draft",
                  })
                }
              >
                {plan.status === "Draft" ? "Submit Budget" : "Reopen Draft"}
              </Button>
            )}
          </div>
        </div>
        {data.releases?.length || params.get("release") ? (
          <label className="block text-meta">
            Saved budget release{" "}
            <select
              aria-label="Saved budget release"
              value={params.get("release") ?? ""}
              onChange={(e) => {
                if (leave())
                  router.push(
                    e.target.value
                      ? `/budgets?fy=${selected}&release=${e.target.value}`
                      : `/budgets?fy=${selected}`,
                  );
              }}
            >
              <option value="">Current budget</option>
              {data.releases
                ?.filter((r) => r.planId === selected)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.status} · {r.createdAt}
                  </option>
                ))}
              {params.get("release") && !data.releases?.length && (
                <option value={params.get("release")!}>
                  Historical frozen release
                </option>
              )}
            </select>
          </label>
        ) : null}
        <div
          role="tablist"
          aria-label="Budget worksheets"
          className="flex overflow-x-auto overflow-y-hidden rounded-lg border bg-card px-2"
        >
          {worksheets.map((w, i) => (
            <button
              key={w}
              role="tab"
              aria-selected={tab === w}
              tabIndex={tab === w ? 0 : -1}
              className={cn(
                "flex items-baseline gap-1.5 border-b-2 px-3 py-2.5 text-dense font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tab === w
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              onKeyDown={(e) => {
                const direction =
                  e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (direction) {
                  e.preventDefault();
                  const next = worksheets[(i + direction + 8) % 8];
                  if (leave()) {
                    setTab(next);
                    setPage(1);
                    context(selected, next);
                    (
                      e.currentTarget.parentElement?.children[
                        (i + direction + 8) % 8
                      ] as HTMLElement
                    ).focus();
                  }
                }
              }}
              onClick={() => {
                if (leave()) {
                  setTab(w);
                  setPage(1);
                  context(selected, w);
                }
              }}
            >
              {w === "Software and SaaS" ? "Software" : w}
              {tabTotal(w) ? (
                <span
                  aria-hidden="true"
                  className="text-meta font-normal text-subtle-foreground tabular"
                >
                  {tabTotal(w)}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-critical">
            {error}
          </p>
        )}
        {scoped.some((l) => l.requested === null) && (
          <p className="text-meta text-caution">
            Unknown amounts are shown as —. Totals include known amounts only
            and remain incomplete.
          </p>
        )}
        {mixedCurrencies ? (
          <p role="status" className="rounded-md border bg-card p-4 text-body">
            These fiscal years contain multiple currencies. Select one fiscal
            year to view financial amounts; no currency conversion is inferred.
          </p>
        ) : tab === "Summary" ? (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <SummaryWorksheet
              totals={calculateBudgetTotals(annuals)}
              priorTotals={calculateBudgetTotals(priors)}
              comparisonRows={comparisonRows}
              rollups={calculateAccountRollups(accounts, annuals)}
            />
            {plan ? (
              <SummaryRail
                status={plan.status}
                lines={scoped.filter((l) => l.planId === plan.id)}
                planning={planning}
                onOpen={(worksheet) => {
                  if (leave()) {
                    setTab(worksheet);
                    setPage(1);
                    context(selected, worksheet);
                  }
                }}
              />
            ) : null}
          </div>
        ) : (
          <div
            className={cn(
              draft &&
                "grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]",
            )}
          >
            <div className="min-w-0 space-y-3">
              {activeComparison && (
                <FinancialSummaryStrip
                  currentBudget={activeComparison.currentTotal}
                  priorYear={activeComparison.priorTotal}
                  lineItems={activeComparison.lineCount}
                />
              )}
              <BudgetListControls
                state={{
                  page: Math.min(page, pages),
                  pageSize: 25,
                  totalItems: filtered.length,
                  totalPages: pages,
                  search,
                  sort: sort as "order" | "name" | "amount",
                }}
                disabled={!!draft}
                onNavigate={(changes) => {
                  if (changes.q !== undefined || "q" in changes)
                    setSearch(changes.q ?? "");
                  if (changes.sort) setSort(changes.sort);
                  setPage(changes.page ? Number(changes.page) : 1);
                }}
              />
              <EntryWorksheetGrid
                canEdit={!!editable}
                worksheet={tab}
                lines={shown.map((l) => presentation(l, plan?.label ?? ""))}
                items={shown.map((l) => item(l, data.financialDepartment))}
                editingLineId={editable ? (draft?.id ?? null) : null}
                softwareDetailsByLine={mapDetails<Source.SoftwareBudgetDetail>(
                  "Software and SaaS",
                )}
                resellerOptions={[
                  ...new Set([
                    "Direct",
                    ...data.lines.map((l) =>
                      String(l.details.reseller ?? "Direct"),
                    ),
                  ]),
                ]}
                trainingDetailsByLine={mapDetails<Source.TrainingBudgetDetail>(
                  "Training",
                )}
                hardwareDetailsByLine={mapDetails<Source.HardwareBudgetDetail>(
                  "Hardware",
                )}
                conferenceDetailsByLine={mapDetails<Source.ConferenceBudgetDetail>(
                  "Conferences",
                )}
                travelDetailsByLine={mapDetails<Source.TravelBudgetDetail>(
                  "Travel",
                )}
                membershipDetailsByLine={mapDetails<Source.MembershipBudgetDetail>(
                  "Organizational Dues",
                )}
                professionalDetailsByLine={mapDetails<Source.ProfessionalServicesBudgetDetail>(
                  "Professional Services",
                )}
                onEditToggle={(id) => {
                  if (draft?.id === id) void save();
                  else begin(displayLines.find((l) => l.id === id)!);
                }}
                onItemChange={(_id, field, value) =>
                  update(field === "name" ? { title: value } : {})
                }
                onSoftwareDetailChange={updateDetails}
                onTrainingDetailChange={updateDetails}
                onHardwareDetailChange={updateDetails}
                onConferenceDetailChange={updateDetails}
                onTravelDetailChange={updateDetails}
                onMembershipDetailChange={updateDetails}
                onProfessionalDetailChange={updateDetails}
                onAnnualAmountChange={(_id, value) =>
                  update({
                    requested: Number.isFinite(value) ? fromCents(value) : null,
                  })
                }
                onLineNotesChange={(_id, value) => update({ notes: value })}
                onOpenDetail={(id) => {
                  const line = displayLines.find((l) => l.id === id)!;
                  if (editable) begin(line);
                  setDetailId(id);
                }}
                onDuplicate={duplicate}
                onDelete={(id) => {
                  if (editable)
                    setPendingDelete(
                      data.lines.find((l) => l.id === id) ?? null,
                    );
                }}
              />
            </div>
            {draft && (
              <aside
                className="min-w-0 space-y-3 rounded-lg border bg-card p-4 xl:sticky xl:top-16 [&_select]:h-8 [&_select]:w-full [&_select]:min-w-0 [&_select]:rounded-md [&_select]:border [&_select]:border-input [&_select]:bg-card [&_select]:px-2 [&_select]:text-dense"
                aria-label="Budget row references"
              >
                <div>
                  <p className="text-meta text-muted-foreground">
                    {draft.title || "New row"}
                  </p>
                  <h2 className="text-section">
                    Budget row references and fiscal amounts
                  </h2>
                </div>
                <label className="flex items-center gap-2 text-meta">
                  <input
                    type="checkbox"
                    checked={draft.additionalExpense}
                    onChange={(e) =>
                      update({ additionalExpense: e.target.checked })
                    }
                  />
                  Distinct incremental expense (reference supports this expense;
                  do not replace its source estimate)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 text-meta">
                    Expenditure component
                    <select
                      value={draft.component}
                      onChange={(e) =>
                        update({
                          component: e.target.value as BudgetLine["component"],
                          recurrence:
                            e.target.value === "resource-once"
                              ? "One-Time"
                              : "Recurring",
                        })
                      }
                    >
                      {[
                        "resource-once",
                        "resource-license",
                        "resource-operating",
                        "resource-recurring",
                        "additional",
                      ].map((v) => (
                        <option key={v} value={v}>
                          {componentLabels[v]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-meta">
                    Proposed Technology
                    <select
                      value={draft.technologyId ?? ""}
                      onChange={(e) => referenceTechnology(e.target.value)}
                    >
                      <option value="">Standalone expenditure</option>
                      {technologies.map((t) => (
                        <option key={t.id} value={t.id}>
                          {String(t.values.title)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-meta">
                    Existing obligation reference
                    <select
                      value={draft.obligationId ?? ""}
                      onChange={(e) => referenceObligation(e.target.value)}
                    >
                      <option value="">No recurring obligation</option>
                      {renewals.obligations
                        .filter(
                          (o) =>
                            o.id === draft.obligationId ||
                            renewals.cycles.some(
                              (c) => c.obligationId === o.id,
                            ),
                        )
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {renewals.cycles.find(
                              (c) => c.obligationId === o.id,
                            )?.productOrService ?? o.id}{" "}
                            · {componentLabels[o.coverage]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-meta">
                    Vendor
                    <Input
                      value={draft.vendor}
                      onChange={(e) => update({ vendor: e.target.value })}
                    />
                  </label>
                  {draft.worksheet === "Software and SaaS" && (
                    <label className="grid gap-1 text-meta">
                      Reseller
                      <Input
                        value={String(draft.details.reseller ?? "")}
                        onChange={(e) =>
                          updateDetails(draft.id, "reseller", e.target.value)
                        }
                      />
                    </label>
                  )}
                  <label className="grid gap-1 text-meta">
                    Paying department
                    <select
                      aria-label="Paying department"
                      value={data.financialDepartment?.id ?? ""}
                      onChange={() => undefined}
                    >
                      <option value={data.financialDepartment?.id ?? ""}>
                        {data.financialDepartment?.name ?? "Not recorded"}
                      </option>
                    </select>
                  </label>
                  {draft.departmentId && (
                    <p className="text-meta">
                      Historical operating team:{" "}
                      {teams.find((t) => t.id === draft.departmentId)?.name ??
                        draft.departmentId}
                    </p>
                  )}
                  <label className="grid gap-1 text-meta">
                    Approved amount
                    <Input
                      inputMode="decimal"
                      value={draft.approved ?? ""}
                      onChange={(e) =>
                        update({ approved: e.target.value || null })
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-meta">
                    Revised approved amount
                    <Input
                      inputMode="decimal"
                      value={draft.revisedApproved ?? ""}
                      onChange={(e) =>
                        update({ revisedApproved: e.target.value || null })
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-meta">
                    Description
                    <Input
                      value={draft.description}
                      onChange={(e) => update({ description: e.target.value })}
                    />
                  </label>
                </div>
                <div className="grid gap-1 text-meta">
                  <span>Initiative cost authority (optional)</span>
                  <MultiSelect
                    label="Initiative cost authority (optional)"
                    selectionMode="single"
                    options={planning.rows
                      .filter((r) => r.kind === "initiative")
                      .map((r) => ({
                        id: r.id,
                        label: String(r.values.title),
                      }))}
                    value={draft.initiativeId ? [draft.initiativeId] : []}
                    placeholder="Distinct incremental expenditure"
                    onChange={(selectedIds) => {
                      const record = planning.rows.find(
                        (r) =>
                          r.id === (selectedIds[0] ?? "") &&
                          r.kind === "initiative",
                      );
                      if (!record) {
                        update({ initiativeId: null });
                        return;
                      }
                      const recurring = draft.component !== "resource-once";
                      const amount = sourceEstimate(
                        record.id,
                        recurring ? "resource-recurring" : "resource-once",
                      );
                      const details = { ...draft.details };
                      if ("rateCents" in details) {
                        details.amount = 1;
                        details.rateCents =
                          amount == null ? null : toCents(String(amount));
                      }
                      update({
                        initiativeId: record.id,
                        technologyId: null,
                        obligationId: null,
                        component: recurring
                          ? "resource-recurring"
                          : "resource-once",
                        title: String(record.values.title),
                        description: String(record.values.description ?? ""),
                        justification: String(
                          record.values.justification ?? "",
                        ),
                        details,
                        requested: requestedAmount(
                          draft.worksheet,
                          details,
                          amount == null ? null : String(amount),
                        ),
                      });
                    }}
                  />
                </div>
                <div className="grid gap-1 text-meta">
                  <span id="supporting-improvements-description">
                    Supporting initiatives (optional; one expense regardless of
                    associations)
                  </span>
                  <MultiSelect
                    label="Supporting initiatives"
                    describedBy="supporting-improvements-description"
                    options={planning.rows
                      .filter((r) => r.kind === "initiative")
                      .map((r) => ({
                        id: r.id,
                        label: String(r.values.title),
                      }))}
                    value={draft.improvementIds}
                    onChange={(improvementIds) => update({ improvementIds })}
                    placeholder="Search initiatives…"
                  />
                </div>
                <p className="text-meta text-muted-foreground">
                  Source information seeds this request once. Save Row preserves
                  these fiscal-year amounts independently. Budget inclusion does
                  not confirm a purchase or recurring service.
                </p>
              </aside>
            )}
          </div>
        )}
        {draft && (
          <div className="flex items-center justify-end gap-2 rounded-md border bg-card p-3">
            <SaveIndicator state={busy ? "saving" : error ? "error" : "idle"} />
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setDraft(null);
                setDetailId(null);
                setError("");
              }}
            >
              Cancel
            </Button>
            <Button disabled={busy} onClick={() => void save()}>
              Save Row
            </Button>
          </div>
        )}
        <BudgetRowDetail
          financialDepartmentName={
            detailLine
              ? financialDepartmentLabel(
                  detailLine.financialDepartmentId,
                  data.financialDepartment,
                )
              : undefined
          }
          legacyTeamName={
            detailLine?.departmentId
              ? (teams.find((t) => t.id === detailLine.departmentId)?.name ??
                detailLine.departmentId)
              : undefined
          }
          readOnly={!editable}
          line={detailLine ? presentation(detailLine, plan?.label ?? "") : null}
          item={detailLine ? item(detailLine, data.financialDepartment) : null}
          defaultAccount={
            accounts.find((a) => a.id === detailLine?.accountId) ?? null
          }
          accounts={accounts}
          onOpenChange={(open) => {
            if (!open) setDetailId(null);
          }}
          onOverrideChange={(_id, value) =>
            update({
              accountOverrideId: value === "default" ? null : value || null,
            })
          }
          onTextChange={(_id, field, value) =>
            update({
              [field === "businessJustification"
                ? "justification"
                : field === "riskIfNotFunded"
                  ? "risk"
                  : "notes"]: value,
            })
          }
        />
        <DeleteBudgetRowSheet
          target={
            pendingDelete
              ? {
                  line: presentation(pendingDelete, plan?.label ?? ""),
                  item: item(pendingDelete, data.financialDepartment),
                }
              : null
          }
          onOpenChange={(open) => {
            if (!open) setPendingDelete(null);
          }}
          onConfirm={() => {
            if (pendingDelete)
              void mutate({
                operation: "delete",
                id: pendingDelete.id,
                revision: pendingDelete.revision,
              });
          }}
        />
        <Sheet open={createOpen} onOpenChange={setCreateOpen}>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>New Fiscal Year Budget</SheetTitle>
              <SheetDescription>
                Uses the current planning method’s fiscal start month and
                currency. Prior budgets stay unchanged.
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-4 p-4">
              <label className="grid gap-1">
                Fiscal start year
                <Input
                  type="number"
                  min={2000}
                  max={2199}
                  value={startYear}
                  onChange={(e) => setStartYear(e.target.value)}
                />
              </label>
              <Button
                disabled={busy}
                onClick={async () => {
                  const next = await mutate({
                    operation: "plan",
                    startYear: Number(startYear),
                  });
                  if (next?.id) {
                    setSelected(next.id);
                    setCreateOpen(false);
                    context(next.id, tab);
                  }
                }}
              >
                Create Budget
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </BudgetCurrency.Provider>
  );
}

const approvalSteps = ["Draft", "Submitted", "Approved"] as const;
const INACTIVE_WORK = new Set(["completed", "cancelled", "deferred"]);

/** Approval progress and checks drawn only from recorded rows and improvements. */
function SummaryRail({
  status,
  lines,
  planning,
  onOpen,
}: {
  status: string;
  lines: BudgetLine[];
  planning: PlanningData;
  onOpen: (worksheet: (typeof worksheets)[number]) => void;
}) {
  const reached = approvalSteps.indexOf(
    status as (typeof approvalSteps)[number],
  );
  const unknown = lines.filter((l) => l.requested === null);
  const unjustified = lines.filter((l) => !l.justification?.trim());
  const referenced = new Set(
    lines.flatMap((l) => [l.initiativeId, ...l.improvementIds]),
  );
  const unbudgeted = planning.rows.filter(
    (r) =>
      r.kind === "initiative" &&
      r.values.investmentState === "approved" &&
      !INACTIVE_WORK.has(String(r.values.status)) &&
      !referenced.has(r.id),
  );
  const checks = [
    unknown.length && {
      tone: "bg-critical",
      title: `${unknown.length} row${unknown.length === 1 ? " has" : "s have"} no amount`,
      detail: "Totals include known amounts only until these are entered.",
      worksheet: unknown[0].worksheet,
    },
    unbudgeted.length && {
      tone: "bg-caution",
      title: `${unbudgeted.length} approved initiative${unbudgeted.length === 1 ? " has" : "s have"} no budget line`,
      detail: unbudgeted
        .slice(0, 3)
        .map((r) => String(r.values.title))
        .join(", "),
      worksheet: null,
    },
    unjustified.length && {
      tone: "bg-caution",
      title: `${unjustified.length} row${unjustified.length === 1 ? " has" : "s have"} no business justification`,
      detail: "Approvers see the justification with each request.",
      worksheet: unjustified[0].worksheet,
    },
  ].filter(Boolean) as {
    tone: string;
    title: string;
    detail: string;
    worksheet: (typeof worksheets)[number] | null;
  }[];
  return (
    <div className="space-y-4">
      <section aria-label="Approval" className="rounded-lg border bg-card p-4">
        <h2 className="text-sm font-semibold">Approval</h2>
        <ol className="mt-3 flex items-start">
          {approvalSteps.map((step, i) => (
            <li
              key={step}
              className="flex flex-1 flex-col items-center gap-1.5"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-5 rounded-full border-2",
                  i < reached
                    ? "border-primary bg-primary"
                    : i === reached
                      ? "border-primary"
                      : "border-input",
                )}
              />
              <span
                className={cn(
                  "text-meta",
                  i === reached
                    ? "font-medium text-foreground"
                    : "text-muted-foreground",
                )}
                aria-current={i === reached ? "step" : undefined}
              >
                {step}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-meta text-muted-foreground">
          Submitting saves a frozen release of this version. Earlier releases
          stay unchanged.
        </p>
      </section>
      <section
        aria-labelledby="budget-checks"
        className="rounded-lg border bg-card"
      >
        <h2
          id="budget-checks"
          className="flex items-center gap-2 border-b border-hairline px-4 py-3 text-sm font-semibold"
        >
          Before you submit
          <span className="rounded bg-muted px-1.5 text-meta font-normal tabular text-muted-foreground">
            {checks.length}
          </span>
        </h2>
        {checks.length ? (
          <ul className="divide-y divide-hairline">
            {checks.map((c) => (
              <li key={c.title} className="flex gap-2.5 px-4 py-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 size-1.5 shrink-0 rounded-full",
                    c.tone,
                  )}
                />
                <span className="min-w-0">
                  <span className="block text-dense font-medium">
                    {c.title}
                  </span>
                  <span className="block text-meta text-muted-foreground">
                    {c.detail}
                  </span>
                  {c.worksheet ? (
                    <button
                      type="button"
                      onClick={() => onOpen(c.worksheet!)}
                      className="mt-1 text-meta text-link hover:underline"
                    >
                      Open{" "}
                      {c.worksheet === "Software and SaaS"
                        ? "Software"
                        : c.worksheet}
                    </button>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-3 text-dense text-muted-foreground">
            No open items.
          </p>
        )}
      </section>
    </div>
  );
}
