"use client";
import { financialDepartmentLabel } from "@/lib/domain/financial-department";
// Register columns, presets, table/cell rendering and menus extracted from FinSec Ops 969497d.
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns3,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { RenewalProductsSection } from "./renewal-products-section";
import { renewalPeriodSummary } from "@/lib/domain/finance";
import { Dialog } from "@base-ui/react/dialog";
import { useMethods } from "@/components/planning/method-provider";
import { useEffect, useRef, useState } from "react";
import { useHydrated } from "@/components/use-url-filters";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import {
  coOpExpirationState,
  renewalAmount,
  renewalAmountChange,
  renewalTotals,
  renewalRegisterMetrics,
  titleCaseEnum,
  renewalRegisterStatuses,
  type RenewalsData,
  type RenewalCycle,
} from "@/lib/domain/renewals";
import {
  MaintenanceRenewalComments,
  MaintenanceRenewalHistory,
} from "./maintenance-renewal-detail-tabs";
type Company = { id: string; name: string; active: boolean };
type TeamMember = { id: string; fullName: string };
type Note = { id: string; body: string };
type Renewal = Omit<RenewalCycle, "notes"> & {
  vendorCompany: Company | null;
  product: { name: string } | null;
  renewalName: string;
  sellerCompany: Company | null;
  departmentRef: { name: string } | null;
  ownerTeamMember: { fullName: string } | null;
  renewalOwner: null;
  updatedAt: string;
  currency: string;
  asOf: string;
  approvedAmount: string | null;
  basis: string;
  notes: Note[];
  narrative: string;
};
// Source presentation calls comments notes; the native narrative remains a separate field.

export type ColumnId =
  | "vendor"
  | "product"
  | "department"
  | "reseller"
  | "coOpAgreement"
  | "coOpContractNumber"
  | "coOpExpiration"
  | "renewalDate"
  | "daysRemaining"
  | "currentCost"
  | "renewalAmount"
  | "change"
  | "status"
  | "owner"
  | "comments"
  | "lastUpdated";

type Density = "comfortable" | "dense";
type Tab = "overview" | "financial" | "coop" | "comments" | "history";

type Preset = "standard" | "financial" | "tracking";

type ColumnDefinition = {
  id: ColumnId;
  label: string;
  defaultWidth: number;
  min: number;
  max: number;
  align?: "right";
};

const columns: ColumnDefinition[] = [
  { id: "vendor", label: "Vendor", defaultWidth: 190, min: 160, max: 220 },
  { id: "product", label: "Product", defaultWidth: 260, min: 220, max: 320 },
  {
    id: "renewalDate",
    label: "Renewal Date",
    defaultWidth: 130,
    min: 120,
    max: 140,
  },
  {
    id: "daysRemaining",
    label: "Days Remaining",
    defaultWidth: 105,
    min: 90,
    max: 110,
    align: "right",
  },
  {
    id: "status",
    label: "Renewal Status",
    defaultWidth: 165,
    min: 140,
    max: 180,
  },
  {
    id: "currentCost",
    label: "Current Annual Cost",
    defaultWidth: 145,
    min: 125,
    max: 150,
    align: "right",
  },
  {
    id: "renewalAmount",
    label: "Renewal Amount",
    defaultWidth: 145,
    min: 125,
    max: 150,
    align: "right",
  },
  {
    id: "change",
    label: "Increase / Decrease",
    defaultWidth: 155,
    min: 135,
    max: 170,
    align: "right",
  },
  { id: "owner", label: "Owner", defaultWidth: 155, min: 130, max: 180 },
  { id: "reseller", label: "Reseller", defaultWidth: 165, min: 140, max: 190 },
  {
    id: "coOpAgreement",
    label: "Co-Op Agreement",
    defaultWidth: 140,
    min: 120,
    max: 160,
  },
  {
    id: "coOpContractNumber",
    label: "Co-Op Contract Number",
    defaultWidth: 170,
    min: 145,
    max: 190,
  },
  {
    id: "coOpExpiration",
    label: "Co-Op Agreement Exp. Date",
    defaultWidth: 150,
    min: 130,
    max: 165,
  },
  { id: "comments", label: "Comments", defaultWidth: 280, min: 220, max: 340 },
  {
    id: "department",
    label: "Department",
    defaultWidth: 150,
    min: 120,
    max: 190,
  },
  {
    id: "lastUpdated",
    label: "Last Updated",
    defaultWidth: 150,
    min: 130,
    max: 165,
  },
];

const presetColumns: Record<Preset, ColumnId[]> = {
  standard: columns.map((column) => column.id),
  financial: [
    "vendor",
    "product",
    "renewalDate",
    "currentCost",
    "renewalAmount",
    "change",
    "status",
    "owner",
  ],
  tracking: [
    "vendor",
    "product",
    "coOpAgreement",
    "coOpContractNumber",
    "coOpExpiration",
    "renewalDate",
    "daysRemaining",
    "status",
    "owner",
    "comments",
  ],
};

const preferenceKey = "program-compass:maintenance-renewals:columns:v1";
const anchoredColumnIds: ColumnId[] = ["vendor", "product"];

export function normalizeMaintenanceRenewalColumnOrder(
  candidate: readonly ColumnId[],
) {
  const knownColumnIds = new Set(columns.map((column) => column.id));
  const movableColumns = candidate.filter(
    (id, index) =>
      knownColumnIds.has(id) &&
      !anchoredColumnIds.includes(id) &&
      candidate.indexOf(id) === index,
  );
  for (const column of columns) {
    if (
      !anchoredColumnIds.includes(column.id) &&
      !movableColumns.includes(column.id)
    )
      movableColumns.push(column.id);
  }
  return [...anchoredColumnIds, ...movableColumns];
}

export function moveMaintenanceRenewalColumn(
  candidate: readonly ColumnId[],
  id: ColumnId,
  direction: -1 | 1,
) {
  const order = normalizeMaintenanceRenewalColumnOrder(candidate);
  if (anchoredColumnIds.includes(id)) return order;
  const index = order.indexOf(id);
  const target = index + direction;
  if (
    index < anchoredColumnIds.length ||
    target < anchoredColumnIds.length ||
    target >= order.length
  )
    return order;
  [order[index], order[target]] = [order[target], order[index]];
  return order;
}

function money(value: number | string | null | undefined, currency = "USD") {
  if (value == null || value === "") return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function shortDate(value?: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

/** The server cannot know the viewer's time zone, so the server render and
 * hydration use UTC (labelled); the browser then switches to local time. */
function dateTime(value: string | null | undefined, local: boolean) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(local ? {} : { timeZone: "UTC", timeZoneName: "short" }),
  }).format(new Date(value));
}

function daysRemaining(
  value?: string | null,
  today = new Date().toISOString().slice(0, 10),
) {
  return value
    ? Math.ceil((Date.parse(value.slice(0, 10)) - Date.parse(today)) / 86400000)
    : null;
}
function coOpValues(renewal: Renewal) {
  return {
    agreement: renewal.coOpAgreement,
    contractNumber: renewal.coOpContractNumber,
    expiration: renewal.coOpAgreementExpirationDate,
  };
}
function statusTone(status: string) {
  if (["COMPLETE", "RENEWED"].includes(status))
    return "border-positive/35 bg-positive-subtle text-positive";
  if (status === "REPLACE") return "border-primary/35 bg-accent text-primary";
  if (["DECOMMISSION", "RETIRED", "NON_RENEWAL_PLANNED"].includes(status))
    return "border-border bg-neutral-subtle text-muted-foreground";
  if (
    ["QUOTE_REQUESTED", "NEGOTIATING", "PURCHASE_REQUEST_SUBMITTED"].includes(
      status,
    )
  )
    return "border-caution/35 bg-caution-subtle text-caution";
  if (
    [
      "PLANNING",
      "QUOTE_RECEIVED",
      "BUDGET_CONFIRMED",
      "APPROVED",
      "ORDERED",
    ].includes(status)
  )
    return "border-primary/35 bg-accent text-primary";
  return "border-border bg-neutral-subtle text-muted-foreground";
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      className={`${statusTone(status)} rounded-md px-2 py-0.5 text-xs font-medium`}
    >
      {titleCaseEnum(status)}
    </Badge>
  );
}

export function MaintenanceRenewalsWorkspace({
  initial,
  planning,
  workforce,
  canEdit,
}: {
  initial: RenewalsData;
  planning: PlanningData;
  workforce: WorkforceData;
  canEdit: boolean;
}) {
  const [raw, setRaw] = useState(initial);
  const router = useRouter(),
    searchParams = useSearchParams();
  const [selectedId, setSelectedId] = useState(
    searchParams.get("renewal") ?? "",
  );
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [preset, setPreset] = useState<Preset>("standard"),
    [density, setDensity] = useState<Density>("dense");
  const [visible, setVisible] = useState<ColumnId[]>(presetColumns.standard),
    [order, setOrder] = useState<ColumnId[]>(columns.map((c) => c.id));
  const [widths, setWidths] = useState(
    Object.fromEntries(columns.map((c) => [c.id, c.defaultWidth])) as Record<
      ColumnId,
      number
    >,
  );
  const [columnMenuOpen, setColumnMenuOpen] = useState(false),
    [filterMenuOpen, setFilterMenuOpen] = useState(false),
    [createOpen, setCreateOpen] = useState(false),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null),
    rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const statusFilter = searchParams.get("status") ?? "all",
    ownerFilter = searchParams.get("owner") ?? "all",
    vendorFilter = searchParams.get("vendor") ?? "all",
    resellerFilter = searchParams.get("reseller") ?? "all",
    coOpFilter = searchParams.get("coop") ?? "all",
    windowFilter = searchParams.get("window") ?? "all",
    fy = searchParams.get("fy") ?? "all",
    departmentFilter = raw.financialDepartment?.id ?? "all";
  const data = {
    ...raw,
    optionSets: { registerStatuses: renewalRegisterStatuses },
    query: { sort: searchParams.get("sort") ?? "renewalDateAsc" },
  };
  const renewals: Renewal[] = raw.cycles.map((c) => ({
    ...c,
    asOf: raw.asOf,
    currency: raw.obligations.find((o) => o.id === c.obligationId)!.currency,
    narrative: c.notes,
    notes: raw.comments.filter((n) => n.cycleId === c.id),
    vendorCompany: c.vendor
      ? { id: c.vendor, name: c.vendor, active: true }
      : null,
    product: null,
    renewalName: c.productOrService,
    sellerCompany: c.reseller
      ? { id: c.reseller, name: c.reseller, active: true }
      : null,
    departmentRef:
      c.financialDepartmentId &&
      raw.financialDepartment?.id === c.financialDepartmentId
        ? raw.financialDepartment
        : null,
    ownerTeamMember: (() => {
      const p = workforce.positions.find((p) => p.id === c.ownerId);
      return p ? { fullName: p.title } : null;
    })(),
    renewalOwner: null,
    updatedAt: c.revision,
    approvedAmount: (raw.resolved?.[c.id] ?? renewalAmount(c, raw.asOf)).amount,
    basis: (raw.resolved?.[c.id] ?? renewalAmount(c, raw.asOf)).basis,
  }));
  const unique = (values: string[]) =>
    Array.from(new Set(values.filter(Boolean))).sort();
  const vendors = unique(renewals.map((c) => c.vendor)).map((name) => ({
      id: name,
      name,
      active: true,
    })),
    resellers = unique(renewals.map((c) => c.reseller)).map((name) => ({
      id: name,
      name,
      active: true,
    })),
    owners = workforce.positions.map((p) => ({ id: p.id, fullName: p.title })),
    coOps = unique(renewals.map((c) => c.coOpAgreement));
  const periods = raw.cycles
    .filter(
      (c, i, all) =>
        all.findIndex((p) => p.periodStart === c.periodStart) === i,
    )
    .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const matching = renewals
    .filter(
      (c) =>
        (fy === "all" || c.periodStart === fy) &&
        (departmentFilter === "all" ||
          !c.financialDepartmentId ||
          c.financialDepartmentId === departmentFilter) &&
        (statusFilter === "all" || c.renewalStatus === statusFilter) &&
        (ownerFilter === "all" || c.ownerId === ownerFilter) &&
        (vendorFilter === "all" || c.vendor === vendorFilter) &&
        (resellerFilter === "all" || c.reseller === resellerFilter) &&
        (coOpFilter === "all" || c.coOpAgreement === coOpFilter) &&
        (windowFilter === "all" ||
          ((daysRemaining(c.renewalDate, c.asOf) ?? -1) >= 0 &&
            (daysRemaining(c.renewalDate, c.asOf) ?? Infinity) <=
              Number(windowFilter))) &&
        [
          c.vendor,
          c.productOrService,
          c.reseller,
          c.coOpAgreement,
          c.coOpContractNumber,
          c.ownerTeamMember?.fullName,
          c.narrative,
          ...c.notes.map((n) => n.body),
        ]
          .join(" ")
          .toLowerCase()
          .includes((searchParams.get("q") ?? "").toLowerCase()),
    )
    .sort((a, b) =>
      data.query.sort === "updatedAtDesc"
        ? b.revision.localeCompare(a.revision)
        : data.query.sort === "renewalDateDesc"
          ? b.renewalDate.localeCompare(a.renewalDate)
          : a.renewalDate.localeCompare(b.renewalDate),
    );
  const pageSize = searchParams.get("pageSize") === "100" ? 100 : 50,
    totalPages = Math.max(1, Math.ceil(matching.length / pageSize)),
    page = Math.min(
      totalPages,
      Math.max(1, Number(searchParams.get("page")) || 1),
    );
  const filtered = matching.slice((page - 1) * pageSize, page * pageSize);
  const registerData = {
    renewals: matching,
    pagination: { page, pageSize, totalPages, totalCount: matching.length },
  };
  const selected = renewals.find((c) => c.id === selectedId) ?? null;
  const activeColumns = order
    .filter((id) => visible.includes(id))
    .map((id) => columns.find((c) => c.id === id)!)
    .filter(Boolean);
  const activeFilterCount = [
    statusFilter,
    ownerFilter,
    vendorFilter,
    resellerFilter,
    coOpFilter,
    windowFilter,
    fy,
    departmentFilter,
  ].filter((v) => v !== "all").length;
  function navigateWithQuery(
    updates: Record<string, string | number | null | undefined>,
    resetPage = true,
  ) {
    const p = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v == null || v === "all" || v === "") p.delete(k);
      else p.set(k, String(v));
    }
    if (resetPage) p.delete("page");
    router.replace(`/renewals?${p}`, { scroll: false });
  }
  function selectRenewal(id: string, tab?: Tab) {
    if (id !== selectedId) setEditing(false);
    setSelectedId(id);
    navigateWithQuery({ renewal: id }, false);
    if (tab) setActiveTab(tab);
    if (tab === "comments")
      workspaceRef.current?.scrollIntoView({ block: "start" });
  }
  function resetFilters() {
    setQuery("");
    navigateWithQuery({
      q: null,
      status: null,
      owner: null,
      vendor: null,
      reseller: null,
      coop: null,
      window: null,
      fy: null,
      department: null,
    });
  }
  function applyPreset(p: Preset) {
    setPreset(p);
    setVisible(presetColumns[p]);
  }
  function resetColumns() {
    applyPreset("standard");
    setOrder(columns.map((c) => c.id));
    setWidths(
      Object.fromEntries(columns.map((c) => [c.id, c.defaultWidth])) as Record<
        ColumnId,
        number
      >,
    );
    setDensity("dense");
  }
  async function reload(selectedCycleId?: string) {
    try {
      const r = await fetch("/api/renewals");
      const result = await r.json();
      if (!r.ok) throw new Error(result.error?.message ?? "Reload failed");
      setRaw(result.data);
      if (selectedCycleId) {
        setSelectedId(selectedCycleId);
        navigateWithQuery({ renewal: selectedCycleId }, false);
      }
      setError("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const p = JSON.parse(localStorage.getItem(preferenceKey) ?? "null");
        if (p) {
          if (Array.isArray(p.order))
            setOrder(normalizeMaintenanceRenewalColumnOrder(p.order));
          if (Array.isArray(p.visible))
            setVisible([
              ...new Set([
                ...anchoredColumnIds,
                ...p.visible.filter((id: ColumnId) =>
                  columns.some((c) => c.id === id),
                ),
              ]),
            ]);
          if (p.widths)
            setWidths(
              Object.fromEntries(
                columns.map((c) => [
                  c.id,
                  Math.max(
                    c.min,
                    Math.min(c.max, Number(p.widths[c.id]) || c.defaultWidth),
                  ),
                ]),
              ) as Record<ColumnId, number>,
            );
          if (p.density === "comfortable") setDensity("comfortable");
        }
      } catch {}
      setLoaded(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (loaded) {
      try {
        localStorage.setItem(
          preferenceKey,
          JSON.stringify({ visible, order, widths, density }),
        );
      } catch {}
    }
  }, [loaded, visible, order, widths, density]);
  return (
    <div>
      <div className="space-y-4 font-sans">
        <SummaryMetrics renewals={registerData.renewals} asOf={raw.asOf} />

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="min-w-0 overflow-visible rounded-lg border bg-card">
            <div className="border-b border-border/70 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <form
                  className="relative flex w-full items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    navigateWithQuery({ q: query.trim() });
                  }}
                >
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    aria-label="Search maintenance renewals"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search vendor, product, reseller, agreement, owner, or comments"
                    className="h-8 min-w-0 flex-1 rounded-md border bg-card pr-3 pl-9 text-dense"
                  />
                  <Button type="submit" variant="outline" size="sm">
                    Search
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!canEdit}
                    onClick={() => setCreateOpen(true)}
                  >
                    <Plus data-icon="inline-start" /> Add Renewal
                  </Button>
                </form>
                <select
                  aria-label="Fiscal year filter"
                  value={fy}
                  onChange={(e) => navigateWithQuery({ fy: e.target.value })}
                  className="h-8 rounded-md border bg-card px-2 text-dense"
                >
                  <option value="all">All fiscal years</option>
                  {periods.map((p) => (
                    <option key={p.periodStart} value={p.periodStart}>
                      {p.periodLabel} ({p.periodStart}–{p.periodEnd})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Table view preset"
                  value={preset}
                  onChange={(event) =>
                    applyPreset(event.target.value as Preset)
                  }
                  className="h-8 rounded-md border bg-card px-2 text-dense"
                >
                  <option value="standard">Standard</option>
                  <option value="financial">Financial</option>
                  <option value="tracking">Renewal Tracking</option>
                </select>
                <select
                  aria-label="Renewal date window"
                  value={windowFilter}
                  onChange={(event) => {
                    navigateWithQuery({ window: event.target.value });
                  }}
                  className="h-8 rounded-md border bg-card px-2 text-dense"
                >
                  <option value="all">All renewal dates</option>
                  <option value="30">Next 30 days</option>
                  <option value="60">Next 60 days</option>
                  <option value="90">Next 90 days</option>
                </select>
                <select
                  aria-label="Renewal status filter"
                  value={statusFilter}
                  onChange={(event) => {
                    navigateWithQuery({ status: event.target.value });
                  }}
                  className="h-8 rounded-md border bg-card px-2 text-dense"
                >
                  <option value="all">All statuses</option>
                  {data.optionSets.registerStatuses.map((status) => (
                    <option key={status} value={status}>
                      {titleCaseEnum(status)}
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFilterMenuOpen((open) => !open)}
                    aria-expanded={filterMenuOpen}
                  >
                    <SlidersHorizontal data-icon="inline-start" /> Filters{" "}
                    {activeFilterCount ? `(${activeFilterCount})` : ""}
                  </Button>
                  {filterMenuOpen ? (
                    <FilterMenu
                      ownerFilter={ownerFilter}
                      setOwnerFilter={(value) => {
                        navigateWithQuery({ owner: value });
                      }}
                      vendorFilter={vendorFilter}
                      setVendorFilter={(value) => {
                        navigateWithQuery({ vendor: value });
                      }}
                      resellerFilter={resellerFilter}
                      setResellerFilter={(value) => {
                        navigateWithQuery({ reseller: value });
                      }}
                      coOpFilter={coOpFilter}
                      setCoOpFilter={(value) => {
                        navigateWithQuery({ coop: value });
                      }}
                      departments={
                        raw.financialDepartment ? [raw.financialDepartment] : []
                      }
                      departmentFilter={departmentFilter}
                      setDepartmentFilter={(v) =>
                        navigateWithQuery({ department: v })
                      }
                      owners={owners}
                      vendors={vendors}
                      resellers={resellers}
                      coOps={coOps}
                      onReset={resetFilters}
                    />
                  ) : null}
                </div>

                <select
                  aria-label="Table density"
                  value={density}
                  onChange={(event) =>
                    setDensity(event.target.value as Density)
                  }
                  className="h-8 rounded-md border bg-card px-2 text-dense"
                >
                  <option value="dense">Dense</option>
                  <option value="comfortable">Comfortable</option>
                </select>
                <select
                  aria-label="Renewal sort"
                  value={data.query.sort}
                  onChange={(event) =>
                    navigateWithQuery({ sort: event.target.value })
                  }
                  className="h-8 rounded-md border bg-card px-2 text-dense"
                >
                  <option value="renewalDateAsc">Renewal date (soonest)</option>
                  <option value="renewalDateDesc">Renewal date (latest)</option>
                  <option value="updatedAtDesc">Recently updated</option>
                </select>

                <div className="relative">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setColumnMenuOpen((open) => !open)}
                    aria-expanded={columnMenuOpen}
                  >
                    <Columns3 data-icon="inline-start" /> Columns
                  </Button>
                  {columnMenuOpen ? (
                    <ColumnMenu
                      visible={visible}
                      setVisible={setVisible}
                      order={order}
                      setOrder={setOrder}
                      widths={widths}
                      setWidths={setWidths}
                      onReset={resetColumns}
                    />
                  ) : null}
                </div>
              </div>

              {error ? (
                <p role="alert" className="mt-2 text-xs text-critical">
                  {error}
                </p>
              ) : null}
              {activeFilterCount || query ? (
                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>
                    {filtered.length} of {registerData.pagination.totalCount}{" "}
                    renewals shown
                  </span>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded px-1.5 py-1 text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Reset filters
                  </button>
                </div>
              ) : null}
            </div>

            <div
              className="overflow-auto"
              tabIndex={0}
              aria-label="Maintenance renewals register"
            >
              <table
                className="border-separate border-spacing-0 text-left text-sm"
                style={{
                  width: activeColumns.reduce(
                    (total, column) => total + widths[column.id],
                    0,
                  ),
                }}
              >
                <colgroup>
                  {activeColumns.map((column) => (
                    <col key={column.id} style={{ width: widths[column.id] }} />
                  ))}
                </colgroup>
                <thead className="sticky top-0 z-30">
                  <tr>
                    {activeColumns.map((column) => (
                      <th
                        key={column.id}
                        scope="col"
                        className={`${pinnedClass(column.id)} border-b border-r border-border/70 bg-card px-3 py-2.5 text-xs font-semibold text-muted-foreground ${column.align === "right" ? "text-right" : ""}`}
                        style={{
                          minWidth: widths[column.id],
                          maxWidth: widths[column.id],
                          left:
                            column.id === "product" ? widths.vendor : undefined,
                        }}
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((renewal) => (
                    <RenewalRow
                      key={renewal.id}
                      renewal={renewal}
                      columns={activeColumns}
                      widths={widths}
                      density={density}
                      selected={renewal.id === selectedId}
                      onSelect={(tab) => selectRenewal(renewal.id, tab)}
                      rowRef={(node) => {
                        rowRefs.current[renewal.id] = node;
                      }}
                    />
                  ))}
                </tbody>
              </table>
              {!filtered.length ? (
                <div className="grid min-h-48 place-items-center px-6 text-center">
                  <div>
                    <Search className="mx-auto mb-3 size-6 text-muted-foreground" />
                    <p className="font-medium">No renewals match this view</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Adjust the search or reset the active filters.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Page {registerData.pagination.page} of{" "}
                {registerData.pagination.totalPages} ·{" "}
                {registerData.pagination.totalCount} renewals
              </span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Rows
                  <select
                    aria-label="Rows per page"
                    value={registerData.pagination.pageSize}
                    onChange={(event) =>
                      navigateWithQuery({ pageSize: event.target.value })
                    }
                    className="h-8 rounded-md border bg-card px-2 text-sm text-foreground"
                  >
                    <option value="50">50</option>
                    <option value="100">100</option>
                  </select>
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={registerData.pagination.page <= 1}
                  onClick={() =>
                    navigateWithQuery(
                      { page: registerData.pagination.page - 1 },
                      false,
                    )
                  }
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    registerData.pagination.page >=
                    registerData.pagination.totalPages
                  }
                  onClick={() =>
                    navigateWithQuery(
                      { page: registerData.pagination.page + 1 },
                      false,
                    )
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          </section>
          <RenewalDecisionPanel
            renewal={selected}
            data={data}
            planning={planning}
            canEdit={canEdit}
            onComment={() => selected && selectRenewal(selected.id, "comments")}
            onUpdate={() => {
              setActiveTab("overview");
              setEditing(true);
              workspaceRef.current?.scrollIntoView({ block: "start" });
            }}
          />
        </div>

        <div ref={workspaceRef} className="scroll-mt-16">
          <SelectedWorkspace
            key={selected?.id ?? "empty"}
            renewal={selected}
            data={data}
            planning={planning}
            workforce={workforce}
            canEdit={canEdit}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            editing={editing}
            setEditing={setEditing}
            onReturnToRow={() =>
              selected &&
              rowRefs.current[selected.id]?.scrollIntoView({
                behavior: "smooth",
                block: "center",
              })
            }
            onSave={reload}
          />
          {selected ? (
            <RenewalProductsSection
              cycleId={selected.id}
              products={raw.products ?? []}
              planning={planning}
              canEdit={
                canEdit &&
                !raw.cycles.some((c) => c.priorCycleId === selected.id)
              }
              onSave={reload}
            />
          ) : null}
        </div>
      </div>

      {createOpen ? (
        <Dialog.Root open onOpenChange={setCreateOpen}>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/20" />
            <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 max-h-[90vh] w-[900px] overflow-auto rounded-xl border bg-popover p-5 shadow-float">
              <Dialog.Title className="text-lg font-semibold">
                Add Maintenance Renewal
              </Dialog.Title>
              <RenewalForm
                data={data}
                planning={planning}
                workforce={workforce}
                onCancel={() => setCreateOpen(false)}
                onSaved={async (id) => {
                  setCreateOpen(false);
                  setSelectedId(id);
                  await reload();
                }}
              />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}
    </div>
  );
}

function RenewalRow({
  renewal,
  columns: activeColumns,
  widths,
  density,
  selected,
  onSelect,
  rowRef,
}: {
  renewal: Renewal;
  columns: ColumnDefinition[];
  widths: Record<ColumnId, number>;
  density: Density;
  selected: boolean;
  onSelect: (tab?: Tab) => void;
  rowRef: (node: HTMLTableRowElement | null) => void;
}) {
  const hydrated = useHydrated();
  const coop = coOpValues(renewal);
  const coopState = coOpExpirationState({
    expirationDate: coop.expiration,
    renewalDate: renewal.renewalDate,
    today: renewal.asOf,
  });
  const days = daysRemaining(renewal.renewalDate, renewal.asOf);
  const change = renewalAmountChange(
    renewal.currentAnnualCost,
    renewal.approvedAmount,
  );
  const latestComment = renewal.notes[0];
  const textByColumn: Partial<Record<ColumnId, string>> = {
    vendor: renewal.vendor,
    product: productLabel(renewal),
    owner: renewal.ownerTeamMember?.fullName ?? "Unassigned",
    department: renewal.departmentRef?.name ?? "Not recorded",
    reseller: renewal.sellerCompany?.name ?? "Direct",
    coOpAgreement: coop.agreement || "None",
    coOpContractNumber: coop.contractNumber || "—",
    lastUpdated: dateTime(renewal.updatedAt, hydrated),
  };

  return (
    <tr
      ref={rowRef}
      tabIndex={0}
      aria-selected={selected}
      onClick={() => onSelect()}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      className={`group cursor-pointer outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selected ? "bg-selected" : "bg-card hover:bg-hover"}`}
    >
      {activeColumns.map((column) => (
        <td
          key={column.id}
          className={`${pinnedClass(column.id)} border-b border-r border-border/55 px-3 ${density === "dense" ? "py-2" : "py-3.5"} ${selected ? "bg-selected" : column.id === "vendor" || column.id === "product" ? "bg-card group-hover:bg-hover" : ""} ${column.align === "right" ? "text-right" : ""}`}
          style={{
            minWidth: widths[column.id],
            maxWidth: widths[column.id],
            left: column.id === "product" ? widths.vendor : undefined,
          }}
        >
          <div
            className={
              density === "dense" && textByColumn[column.id]
                ? "line-clamp-2"
                : undefined
            }
            title={density === "dense" ? textByColumn[column.id] : undefined}
          >
            <Cell
              column={column.id}
              renewal={renewal}
              coop={coop}
              coopState={coopState}
              days={days}
              change={change}
              latestComment={latestComment}
              onComments={() => onSelect("comments")}
            />
          </div>
        </td>
      ))}
    </tr>
  );
}

function productLabel(renewal: Renewal) {
  return (
    (renewal.product?.name ?? renewal.productOrService) ||
    renewal.renewalName ||
    "—"
  );
}

function Cell({
  column,
  renewal,
  coop,
  coopState,
  days,
  change,
  latestComment,
  onComments,
}: {
  column: ColumnId;
  renewal: Renewal;
  coop: ReturnType<typeof coOpValues>;
  coopState: ReturnType<typeof coOpExpirationState>;
  days: number | null;
  change: ReturnType<typeof renewalAmountChange>;
  latestComment?: Note;
  onComments: () => void;
}) {
  const hydrated = useHydrated();
  if (column === "vendor")
    return (
      <div className="font-medium text-foreground">
        {renewal.vendorCompany?.name ?? "—"}
        {renewal.vendorCompany && !renewal.vendorCompany.active ? (
          <span className="ml-1.5 rounded bg-caution-subtle px-1.5 py-0.5 text-[11px] text-caution">
            Inactive
          </span>
        ) : null}
      </div>
    );
  if (column === "product")
    return (
      <div className="font-medium text-foreground">{productLabel(renewal)}</div>
    );
  if (column === "department")
    return <span>{renewal.departmentRef?.name ?? "Not recorded"}</span>;
  if (column === "reseller")
    return <span>{renewal.sellerCompany?.name ?? "Direct"}</span>;
  if (column === "coOpAgreement")
    return <span>{coop.agreement || "None"}</span>;
  if (column === "coOpContractNumber")
    return <span className="tabular-nums">{coop.contractNumber || "—"}</span>;
  if (column === "coOpExpiration")
    return <CoOpWarning state={coopState} date={coop.expiration} />;
  if (column === "renewalDate")
    return (
      <span className="tabular-nums">{shortDate(renewal.renewalDate)}</span>
    );
  if (column === "daysRemaining")
    return (
      <span
        className={`tabular-nums ${days !== null && days < 0 ? "text-critical" : days !== null && days <= 90 ? "text-caution" : ""}`}
      >
        {days == null ? "—" : days}
      </span>
    );
  if (column === "currentCost")
    return (
      <span className="tabular-nums">
        {money(renewal.currentAnnualCost, renewal.currency)}
      </span>
    );
  if (column === "renewalAmount")
    return (
      <span className="tabular-nums">
        {money(renewal.approvedAmount, renewal.currency)}
        <span className="block text-xs text-muted-foreground">
          {renewal.basis}
        </span>
      </span>
    );
  if (column === "change")
    return <ChangeValue change={change} currency={renewal.currency} />;
  if (column === "status")
    return <StatusBadge status={renewal.renewalStatus} />;
  if (column === "owner")
    return (
      <span>
        {renewal.ownerTeamMember?.fullName ??
          renewal.renewalOwner ??
          "Unassigned"}
      </span>
    );
  if (column === "comments")
    return (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onComments();
        }}
        className="block w-full rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={latestComment?.body ?? "No comments"}
      >
        <span className="line-clamp-2 text-muted-foreground">
          {latestComment?.body ?? "No comments"}
        </span>
        {renewal.notes.length > 1 ? (
          <span className="mt-1 inline-flex items-center gap-1 text-xs text-primary">
            <MessageSquare className="size-3" /> {renewal.notes.length} comments
          </span>
        ) : null}
      </button>
    );
  return (
    <span className="tabular-nums text-muted-foreground">
      {dateTime(renewal.updatedAt, hydrated)}
    </span>
  );
}

function ChangeValue({
  change,
  currency = "USD",
}: {
  change: ReturnType<typeof renewalAmountChange>;
  currency?: string;
}) {
  if (change.amount == null) return <span>—</span>;
  const positive = change.amount > 0;
  return (
    <div
      className={`tabular-nums ${positive ? "text-caution" : change.amount < 0 ? "text-positive" : "text-muted-foreground"}`}
    >
      <div>
        {positive ? "+" : ""}
        {money(change.amount, currency)}
      </div>
      <div className="text-xs opacity-75">
        {change.percentage == null
          ? "—"
          : `${positive ? "+" : ""}${(change.percentage * 100).toFixed(1)}%`}
      </div>
    </div>
  );
}

function CoOpWarning({
  state,
  date,
}: {
  state: ReturnType<typeof coOpExpirationState>;
  date?: string | null;
}) {
  const labels = {
    EXPIRED: "Expired",
    EXPIRING_SOON: "Within 90 days",
    BEFORE_RENEWAL: "Before renewal",
  } as const;
  const attention = state in labels;
  return (
    <div className="tabular-nums">
      <div>{shortDate(date)}</div>
      {attention ? (
        <div
          className={`mt-0.5 text-[11px] ${state === "EXPIRED" ? "text-critical" : "text-caution"}`}
        >
          {labels[state as keyof typeof labels]}
        </div>
      ) : null}
    </div>
  );
}

function pinnedClass(id: ColumnId) {
  if (id === "vendor")
    return "sticky left-0 z-20 shadow-[5px_0_9px_-8px_rgba(0,0,0,0.9)]";
  if (id === "product")
    return "sticky z-20 shadow-[7px_0_10px_-8px_rgba(0,0,0,0.95)]";
  return "";
}

function FilterMenu(props: {
  departments: { id: string; name: string }[];
  departmentFilter: string;
  setDepartmentFilter: (v: string) => void;
  ownerFilter: string;
  setOwnerFilter: (value: string) => void;
  vendorFilter: string;
  setVendorFilter: (value: string) => void;
  resellerFilter: string;
  setResellerFilter: (value: string) => void;
  coOpFilter: string;
  setCoOpFilter: (value: string) => void;
  owners: TeamMember[];
  vendors: Company[];
  resellers: Company[];
  coOps: string[];
  onReset: () => void;
}) {
  return (
    <div className="absolute right-0 top-11 z-50 grid w-80 gap-3 rounded-lg border bg-popover p-4 shadow-float">
      <p className="text-sm font-semibold">Additional filters</p>
      <Select
        allowAll={false}
        label="Department"
        value={props.departmentFilter}
        onChange={props.setDepartmentFilter}
        options={props.departments.map((t) => [t.id, t.name])}
      />
      <Select
        label="Owner"
        value={props.ownerFilter}
        onChange={props.setOwnerFilter}
        options={props.owners.map((owner) => [owner.id, owner.fullName])}
      />
      <Select
        label="Vendor"
        value={props.vendorFilter}
        onChange={props.setVendorFilter}
        options={props.vendors.map((company) => [company.id, company.name])}
      />
      <Select
        label="Reseller"
        value={props.resellerFilter}
        onChange={props.setResellerFilter}
        options={props.resellers.map((company) => [company.id, company.name])}
      />
      <Select
        label="Co-Op Agreement"
        value={props.coOpFilter}
        onChange={props.setCoOpFilter}
        options={props.coOps.map((name) => [name, name])}
      />
      <Button type="button" variant="outline" size="sm" onClick={props.onReset}>
        <RotateCcw data-icon="inline-start" /> Reset filters
      </Button>
    </div>
  );
}

function ColumnMenu({
  visible,
  setVisible,
  order,
  setOrder,
  widths,
  setWidths,
  onReset,
}: {
  visible: ColumnId[];
  setVisible: (value: ColumnId[]) => void;
  order: ColumnId[];
  setOrder: (value: ColumnId[]) => void;
  widths: Record<ColumnId, number>;
  setWidths: (value: Record<ColumnId, number>) => void;
  onReset: () => void;
}) {
  const normalizedOrder = normalizeMaintenanceRenewalColumnOrder(order);
  function move(id: ColumnId, direction: -1 | 1) {
    setOrder(moveMaintenanceRenewalColumn(normalizedOrder, id, direction));
  }
  return (
    <div className="absolute right-0 top-11 z-50 max-h-[70vh] w-[420px] overflow-auto rounded-lg border bg-popover p-3 shadow-float">
      <div className="mb-2 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Table columns</p>
          <p className="text-xs text-muted-foreground">
            Vendor and Product stay pinned first. Move every other column left
            or right.
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw data-icon="inline-start" /> Reset
        </Button>
      </div>
      <div className="space-y-1">
        {normalizedOrder.map((id, index) => {
          const column = columns.find((item) => item.id === id)!;
          const anchored = anchoredColumnIds.includes(id);
          return (
            <div
              key={id}
              className="grid grid-cols-[24px_1fr_105px_58px] items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/45"
            >
              <input
                type="checkbox"
                aria-label={`Show ${column.label}`}
                checked={visible.includes(id)}
                disabled={anchored}
                onChange={(event) =>
                  setVisible(
                    event.target.checked
                      ? [...visible, id]
                      : visible.filter((value) => value !== id),
                  )
                }
              />
              <span className="text-xs">
                {column.label}
                {anchored ? (
                  <span className="ml-1 text-meta text-muted-foreground">
                    Pinned
                  </span>
                ) : null}
              </span>
              <input
                type="range"
                aria-label={`${column.label} width`}
                min={column.min}
                max={column.max}
                value={widths[id]}
                onChange={(event) =>
                  setWidths({ ...widths, [id]: Number(event.target.value) })
                }
              />
              <span className="flex gap-0.5">
                <button
                  type="button"
                  aria-label={`Move ${column.label} left`}
                  disabled={anchored || index === anchoredColumnIds.length}
                  onClick={() => move(id, -1)}
                  className="rounded p-1 hover:bg-secondary disabled:opacity-30"
                >
                  <ArrowUp className="size-3.5 -rotate-90" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${column.label} right`}
                  disabled={anchored || index === normalizedOrder.length - 1}
                  onClick={() => move(id, 1)}
                  className="rounded p-1 hover:bg-secondary disabled:opacity-30"
                >
                  <ArrowDown className="size-3.5 -rotate-90" />
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Select({
  allowAll = true,
  label,
  value,
  onChange,
  options,
}: {
  allowAll?: boolean;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[][];
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full min-w-0 rounded-md border bg-card px-2 text-sm text-foreground"
      >
        {allowAll ? (
          <option value="all">All</option>
        ) : !options.length ? (
          <option value="all">Not recorded</option>
        ) : null}
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
function FormSelect({
  allowEmpty = true,
  label,
  name,
  options,
  value,
  defaultValue,
  onChange,
  required,
  error,
}: {
  allowEmpty?: boolean;
  label: string;
  name: string;
  options: [string, string][];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  error?: string;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      <select
        name={name}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        onChange={
          onChange ? (event) => onChange(event.target.value) : undefined
        }
        required={required}
        aria-invalid={Boolean(error)}
        className="h-10 w-full min-w-0 rounded-md border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
      >
        {allowEmpty && <option value="">Select</option>}
        {options.map(([id, name]) => (
          <option key={`${name}-${id}`} value={id}>
            {name}
          </option>
        ))}
      </select>
      {error ? (
        <span className="text-xs font-normal text-critical">{error}</span>
      ) : null}
    </label>
  );
}
function FormInput({
  label,
  name,
  type = "text",
  defaultValue,
  placeholder,
  required,
  error,
  ...inputProps
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  placeholder?: string;
  required?: boolean;
  error?: string;
  step?: string;
  min?: string;
  readOnly?: boolean;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        required={required}
        aria-invalid={Boolean(error)}
        {...inputProps}
        className="h-10 w-full min-w-0 rounded-md border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
      />
      {error ? (
        <span className="text-xs font-normal text-critical">{error}</span>
      ) : null}
    </label>
  );
}

function SummaryMetrics({
  renewals,
  asOf,
}: {
  renewals: Renewal[];
  asOf: string;
}) {
  const { current, open, upcoming, coOpAttention } = renewalRegisterMetrics(
    renewals,
    asOf,
  );
  const currencyTotals = Array.from(
    new Set(current.map((c) => c.currency)),
  ).map((currency) => ({
    currency,
    ...renewalTotals(
      current
        .filter((c) => c.currency === currency)
        .map((c) => ({ ...c, notes: c.narrative })),
      asOf,
    ).current,
  }));
  const currentValue =
    currencyTotals.length === 1
      ? currencyTotals[0].unknown === current.length
        ? "—"
        : money(currencyTotals[0].amount, currencyTotals[0].currency)
      : currencyTotals.length
        ? "Multiple currencies"
        : "—";
  const currentDetail = currencyTotals
    .map((t) =>
      t.unknown
        ? `${t.unknown} unknown${currencyTotals.length > 1 ? ` (${t.currency})` : ""}`
        : "",
    )
    .filter(Boolean)
    .join(" / ");
  const metrics = [
    ["Next 90 days", String(upcoming), "Renewals approaching"],
    [
      "Current annual cost",
      currentValue,
      `${currentDetail ? currentDetail + " · " : ""}Current service terms`,
    ],
    ["Not yet complete", String(open), "Open current cycles"],
    ["Co-op attention", String(coOpAttention), "Expired or timing conflict"],
  ];
  return (
    <section
      aria-label="Renewal summary"
      className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]"
    >
      <div className="grid grid-cols-4 divide-x divide-hairline overflow-hidden rounded-lg border bg-card">
        {metrics.map(([label, value, detail]) => (
          <div key={label} className="px-5 py-3.5">
            <p className="text-meta text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
            <p className="text-meta text-muted-foreground">{detail}</p>
          </div>
        ))}
      </div>
      <RenewalCalendar renewals={renewals} asOf={asOf} />
    </section>
  );
}

/**
 * Renewal amounts by month for the next twelve months (one currency only);
 * months inside the 90-day decision window are amber. Counts are shown when
 * the register mixes currencies, so amounts are never summed across them.
 */
function RenewalCalendar({
  renewals,
  asOf,
}: {
  renewals: Renewal[];
  asOf: string;
}) {
  const start = new Date(`${asOf.slice(0, 7)}-01T00:00:00Z`);
  const windowEnd = new Date(Date.parse(asOf) + 90 * 86400000)
    .toISOString()
    .slice(0, 10);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1),
    );
    return d.toISOString().slice(0, 7);
  });
  const due = renewals.filter(
    (r) =>
      r.renewalStatus !== "RETIRED" &&
      r.renewalDate >= asOf &&
      months.includes(r.renewalDate.slice(0, 7)),
  );
  const currencies = new Set(due.map((r) => r.currency));
  const byAmount = currencies.size <= 1;
  const currency = [...currencies][0] ?? "USD";
  const bars = months.map((m) => {
    const items = due.filter((r) => r.renewalDate.startsWith(m));
    const amount = items.reduce(
      (sum, r) => sum + Number(r.approvedAmount ?? r.currentAnnualCost ?? 0),
      0,
    );
    return {
      month: m,
      count: items.length,
      value: byAmount ? amount : items.length,
      urgent: `${m}-01` <= windowEnd,
      label: new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        timeZone: "UTC",
      }),
    };
  });
  const max = Math.max(1, ...bars.map((b) => b.value));
  const compact = (v: number) =>
    byAmount
      ? new Intl.NumberFormat("en-US", {
          style: "currency",
          currency,
          notation: "compact",
          maximumFractionDigits: 0,
        }).format(v)
      : String(v);
  const describe = bars
    .filter((b) => b.count)
    .map((b) => `${b.label} ${compact(b.value)} (${b.count})`)
    .join(", ");
  return (
    <div className="rounded-lg border bg-card px-4 pt-3 pb-2">
      <p className="text-meta text-muted-foreground">
        Renewing by month{byAmount ? "" : " (count, mixed currencies)"}
      </p>
      <div
        role="img"
        aria-label={`Renewals in the next 12 months: ${describe || "none"}`}
        className="mt-2 flex h-20 items-end gap-1.5"
      >
        {bars.map((b) => (
          <div
            key={b.month}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            title={
              b.count
                ? `${b.label}: ${compact(b.value)} · ${b.count}`
                : undefined
            }
          >
            <div
              className={cn(
                "w-full rounded-t-[2px]",
                !b.count
                  ? "h-px bg-track"
                  : b.urgent
                    ? "bg-caution"
                    : "bg-primary",
              )}
              style={
                b.count
                  ? { height: `${Math.max(6, (b.value / max) * 64)}px` }
                  : undefined
              }
            />
            <span
              aria-hidden="true"
              className="text-[10px] text-subtle-foreground"
            >
              {b.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Docked summary of the selected renewal: dates, amounts, ownership by
 * position title, linked technology and recent comments. Edits open the full
 * workspace below; no decision is recorded here that the form would not record.
 */
function RenewalDecisionPanel({
  renewal,
  data,
  planning,
  canEdit,
  onComment,
  onUpdate,
}: {
  renewal: Renewal | null;
  data: RenewalsData;
  planning: PlanningData;
  canEdit: boolean;
  onComment: () => void;
  onUpdate: () => void;
}) {
  if (!renewal)
    return (
      <aside
        aria-label="Renewal decision"
        className="grid min-h-64 place-items-center rounded-lg border border-dashed p-6 text-center xl:sticky xl:top-16"
      >
        <div>
          <Settings2 className="mx-auto mb-3 size-6 text-primary" />
          <p className="font-semibold">Select a renewal</p>
          <p className="mt-1 text-meta text-muted-foreground">
            Choose a row to see dates, amounts and ownership here, then review
            details, update financials or add a comment.
          </p>
        </div>
      </aside>
    );
  const obligation = data.obligations.find(
    (o) => o.id === renewal.obligationId,
  );
  const tech = planning.rows.find(
    (t) => t.kind === "technology" && t.id === obligation?.technologyId,
  );
  const supports = tech ? (tech.values.capabilityIds as string[]).length : 0;
  const days = daysRemaining(renewal.renewalDate, renewal.asOf);
  const noticeDays = daysRemaining(renewal.noticeDate, renewal.asOf);
  const change = renewalAmountChange(
    renewal.currentAnnualCost,
    renewal.approvedAmount,
  );
  const historical = data.cycles.some((c) => c.priorCycleId === renewal.id);
  const products = (data.products ?? []).filter(
    (p) => p.cycleId === renewal.id,
  ).length;
  const coopState = coOpExpirationState({
    expirationDate: renewal.coOpAgreementExpirationDate,
    renewalDate: renewal.renewalDate,
    today: renewal.asOf,
  });
  const recent = renewal.notes.slice(0, 2) as unknown as {
    id: string;
    body: string;
    createdAt?: string;
  }[];
  return (
    <aside
      aria-label="Renewal decision"
      className="flex flex-col rounded-lg border bg-card xl:sticky xl:top-16"
    >
      <div className="space-y-4 p-4">
        <div>
          <p className="text-meta text-muted-foreground">
            Renewal · due {shortDate(renewal.renewalDate)}
            {days == null
              ? ""
              : ` · ${days < 0 ? `${-days} days overdue` : `${days} days`}`}
          </p>
          <p className="mt-0.5 text-section font-semibold leading-snug">
            {productLabel(renewal)}
          </p>
          <p className="text-meta text-muted-foreground">
            {renewal.vendor || "Vendor not assigned"} ·{" "}
            {renewal.reseller || "Direct"}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadge status={renewal.renewalStatus} />
            <Badge tone="neutral" className="rounded-md px-2 py-0.5 text-xs">
              {renewal.ownerTeamMember?.fullName ?? "Owner unassigned"}
            </Badge>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <div>
            <dt className="text-meta text-muted-foreground">Current term</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {money(renewal.currentAnnualCost, renewal.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">Renewal amount</dt>
            <dd
              className={cn(
                "text-lg font-semibold tabular-nums",
                (change.amount ?? 0) > 0 && "text-caution",
              )}
            >
              {money(renewal.approvedAmount, renewal.currency)}
            </dd>
            <dd className="text-meta text-muted-foreground">{renewal.basis}</dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">Change</dt>
            <dd>
              <ChangeValue change={change} currency={renewal.currency} />
            </dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">Notice deadline</dt>
            <dd
              className={cn(
                "tabular-nums",
                noticeDays != null &&
                  noticeDays >= 0 &&
                  noticeDays <= 30 &&
                  "text-caution",
                noticeDays != null && noticeDays < 0 && "text-muted-foreground",
              )}
            >
              {shortDate(renewal.noticeDate)}
            </dd>
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">Technology</dt>
            <dd className="break-words">
              {tech ? String(tech.values.title) : "Standalone obligation"}
            </dd>
            {tech ? (
              <dd className="text-meta text-muted-foreground">
                Supports {supports}{" "}
                {supports === 1 ? "capability" : "capabilities"}
              </dd>
            ) : null}
          </div>
          <div>
            <dt className="text-meta text-muted-foreground">Co-op agreement</dt>
            <dd>{renewal.coOpAgreement || "None"}</dd>
            {renewal.coOpAgreement && renewal.coOpAgreementExpirationDate ? (
              <dd>
                <CoOpWarning
                  state={coopState}
                  date={renewal.coOpAgreementExpirationDate}
                />
              </dd>
            ) : null}
          </div>
        </dl>
        <p className="text-meta text-muted-foreground">
          {products} product{products === 1 ? "" : "s"} or components recorded
          {historical ? " · superseded by a newer cycle" : ""}
        </p>
        <div>
          <p className="text-dense font-semibold">Recent comments</p>
          {recent.length ? (
            <ul className="mt-1.5 space-y-2">
              {recent.map((n) => (
                <li key={n.id} className="text-dense">
                  <span className="line-clamp-2">{n.body}</span>
                  {n.createdAt ? (
                    <span className="text-meta text-muted-foreground">
                      {shortDate(n.createdAt)}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-meta text-muted-foreground">
              No comments yet.
            </p>
          )}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2 border-t p-3">
        <Button variant="outline" onClick={onComment}>
          <MessageSquare data-icon="inline-start" />
          Comment
        </Button>
        <Button disabled={!canEdit || historical} onClick={onUpdate}>
          <Pencil data-icon="inline-start" />
          Update renewal
        </Button>
      </div>
    </aside>
  );
}
function FactGrid({ facts }: { facts: string[][] }) {
  return (
    <dl className="grid grid-cols-4 gap-x-8 gap-y-5">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1.5 break-words text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function SelectedWorkspace({
  renewal,
  data,
  planning,
  workforce,
  canEdit,
  activeTab,
  setActiveTab,
  editing,
  setEditing,
  onReturnToRow,
  onSave,
}: {
  renewal: Renewal | null;
  data: RenewalsData;
  planning: PlanningData;
  workforce: WorkforceData;
  canEdit: boolean;
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  editing: boolean;
  setEditing: (editing: boolean) => void;
  onReturnToRow: () => void;
  onSave: (id?: string) => Promise<void>;
}) {
  const methods = useMethods();
  const [nextCycle, setNextCycle] = useState(false);
  const hydrated = useHydrated();
  if (!renewal) return null;
  const original = data.cycles.find((c) => c.id === renewal.id)!,
    obligation = data.obligations.find((o) => o.id === renewal.obligationId)!;
  const exposure = renewalPeriodSummary(
    data,
    renewal.periodStart,
    methods,
    obligation.currency,
  );
  const historical = data.cycles.some((c) => c.priorCycleId === renewal.id);
  const tech = planning.rows.find(
    (t) => t.kind === "technology" && t.id === obligation.technologyId,
  );
  const tabs: { value: Tab; label: string }[] = [
    { value: "overview", label: "Overview" },
    { value: "financial", label: "Financial" },
    { value: "coop", label: "Co-Op Agreement" },
    { value: "comments", label: `Comments (${renewal.notes.length})` },
    { value: "history", label: "History" },
  ];
  const formatMoney = (v: string | number | null) =>
    money(v, obligation.currency);
  const change = renewalAmountChange(
    renewal.currentAnnualCost,
    renewal.approvedAmount,
  );
  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">{productLabel(renewal)}</h2>
            <StatusBadge status={renewal.renewalStatus} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {renewal.vendor || "Vendor not assigned"} · Renewal{" "}
            {shortDate(renewal.renewalDate)}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onReturnToRow}>
            Return to row
          </Button>
          {canEdit &&
          !editing &&
          !nextCycle &&
          activeTab !== "comments" &&
          activeTab !== "history" ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={historical}
                onClick={() => setEditing(true)}
              >
                <Pencil />
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={historical}
                onClick={() => setNextCycle(true)}
              >
                New renewal cycle
              </Button>
            </>
          ) : null}
        </div>
      </header>
      <div className="border-b px-3">
        <div
          role="tablist"
          aria-label="Selected renewal sections"
          className="flex overflow-x-auto"
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
            e.preventDefault();
            const i = tabs.findIndex((t) => t.value === activeTab),
              next =
                (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) %
                tabs.length;
            setActiveTab(tabs[next].value);
            setEditing(false);
            setNextCycle(false);
            (
              e.currentTarget.querySelectorAll("button")[
                next
              ] as HTMLButtonElement
            )?.focus();
          }}
        >
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={activeTab === t.value}
              tabIndex={activeTab === t.value ? 0 : -1}
              onClick={() => {
                setActiveTab(t.value);
                setEditing(false);
                setNextCycle(false);
              }}
              className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${activeTab === t.value ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div
        className="p-5"
        role="tabpanel"
        aria-label={tabs.find((t) => t.value === activeTab)?.label}
      >
        {editing || nextCycle ? (
          <RenewalForm
            key={`${renewal.id}-${nextCycle}`}
            renewal={original}
            nextCycle={nextCycle}
            data={data}
            planning={planning}
            workforce={workforce}
            onCancel={() => {
              setEditing(false);
              setNextCycle(false);
            }}
            onSaved={async (id) => {
              await onSave(id);
              setEditing(false);
              setNextCycle(false);
            }}
          />
        ) : activeTab === "overview" ? (
          <FactGrid
            facts={[
              ["Vendor", renewal.vendor || "—"],
              ["Product", renewal.productOrService],
              ["Reseller", renewal.reseller || "Direct"],
              ["Renewal date", shortDate(renewal.renewalDate)],
              [
                "Days remaining",
                String(daysRemaining(renewal.renewalDate, renewal.asOf) ?? "—"),
              ],
              ["Renewal status", titleCaseEnum(renewal.renewalStatus)],
              ["Owner", renewal.ownerTeamMember?.fullName ?? "Unassigned"],
              ["Last updated", dateTime(renewal.revision, hydrated)],
              [
                "Technology",
                tech ? String(tech.values.title) : "Standalone obligation",
              ],
              [
                "Department",
                financialDepartmentLabel(
                  original.financialDepartmentId,
                  data.financialDepartment,
                ),
              ],
              ...(original.departmentId
                ? [
                    [
                      "Historical operating team",
                      (workforce.teams ?? []).find(
                        (t) => t.id === original.departmentId,
                      )?.name ?? original.departmentId,
                    ],
                  ]
                : []),
              [
                "Fiscal year",
                `${renewal.periodLabel} (${renewal.periodStart}–${renewal.periodEnd})`,
              ],
              ["Service term", `${renewal.serviceStart}–${renewal.serviceEnd}`],
              ["Notice deadline", shortDate(renewal.noticeDate)],
              [
                "Coverage",
                {
                  "resource-license": "Licensing",
                  "resource-operating": "Operating",
                  "resource-recurring": "All recurring technology",
                  additional: "Distinct additional expense",
                }[obligation.coverage],
              ],
              ["Currency", obligation.currency],
              ["Notes", renewal.narrative || "—"],
            ]}
          />
        ) : activeTab === "financial" ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Annual run rates in {obligation.currency}. Renewal Amount uses{" "}
              {renewal.basis}. A status alone never confirms an amount.
            </p>
            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border">
              {[
                [
                  "Current Annual Cost",
                  formatMoney(original.currentAnnualCost),
                ],
                ["Renewal Amount", formatMoney(renewal.approvedAmount)],
                [
                  "Increase / Decrease",
                  change.amount === null ? "—" : formatMoney(change.amount),
                ],
                ["Estimated renewal cost", formatMoney(original.estimatedCost)],
                ["Quoted renewal cost", formatMoney(original.quotedCost)],
                ["Confirmed renewal cost", formatMoney(original.confirmedCost)],
              ].map(([label, value]) => (
                <div className="bg-card p-5" key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    {value}
                  </p>
                </div>
              ))}
            </div>
            <FactGrid
              facts={[
                [
                  "Change percentage",
                  change.percentage === null
                    ? "—"
                    : `${(change.percentage * 100).toFixed(1)}%`,
                ],
                ["Quote reference", original.quoteReference || "—"],
                ["Quote valid until", shortDate(original.quoteValidUntil)],
                ["Confirmed on", shortDate(original.confirmedOn)],
              ]}
            />
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">
                Fiscal-year exposure · {renewal.periodLabel} (
                {renewal.periodStart}–{renewal.periodEnd}) ·{" "}
                {obligation.currency}
              </h3>
              <FactGrid
                facts={Object.entries(exposure).map(([label, v]) => [
                  label,
                  v !== null && typeof v === "object"
                    ? `${formatMoney(v.amount)}${v.unknown ? ` + ${v.unknown} unknown` : ""}`
                    : v === null
                      ? "—"
                      : formatMoney(v),
                ])}
              />
            </div>
            <p className="break-words text-xs text-muted-foreground">
              Expense identity: obligation:{obligation.id} · cycle:{renewal.id}.{" "}
              {obligation.coverage === "additional"
                ? "Distinct additional expense; no Technology estimate is replaced."
                : `Replaces technology:${obligation.technologyId}:${obligation.coverage} during ${renewal.serviceStart}–${renewal.serviceEnd}.`}
            </p>
          </div>
        ) : activeTab === "coop" ? (
          <div className="space-y-4">
            <FactGrid
              facts={[
                ["Co-Op Agreement", renewal.coOpAgreement || "None"],
                ["Co-Op Contract Number", renewal.coOpContractNumber || "—"],
                [
                  "Agreement expiration",
                  shortDate(renewal.coOpAgreementExpirationDate),
                ],
                ["Renewal date", shortDate(renewal.renewalDate)],
              ]}
            />
            <CoOpWarning
              state={coOpExpirationState({
                expirationDate: renewal.coOpAgreementExpirationDate,
                renewalDate: renewal.renewalDate,
                today: renewal.asOf,
              })}
              date={renewal.coOpAgreementExpirationDate}
            />
          </div>
        ) : activeTab === "comments" ? (
          <MaintenanceRenewalComments
            renewalId={renewal.id}
            comments={data.comments.filter((c) => c.cycleId === renewal.id)}
            canEdit={canEdit}
            onSave={onSave}
          />
        ) : (
          <MaintenanceRenewalHistory
            activities={data.history.filter((h) => h.entityId === renewal.id)}
            cycles={data.cycles.filter(
              (c) => c.obligationId === renewal.obligationId,
            )}
          />
        )}
      </div>
    </section>
  );
}
function RenewalForm({
  renewal,
  nextCycle = false,
  data,
  planning,
  workforce,
  onCancel,
  onSaved,
}: {
  renewal?: RenewalCycle;
  nextCycle?: boolean;
  data: RenewalsData;
  planning: PlanningData;
  workforce: WorkforceData;
  onCancel: () => void;
  onSaved: (id: string) => Promise<void>;
}) {
  const methods = useMethods(),
    existing = data.obligations.find((o) => o.id === renewal?.obligationId);
  const [technologyId, setTechnologyId] = useState(
      existing?.technologyId ?? "",
    ),
    [coverage, setCoverage] = useState(existing?.coverage ?? "additional"),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const technologies = planning.rows.filter((t) => t.kind === "technology"),
    tech = technologies.find((t) => t.id === technologyId);
  const today = new Date().toISOString().slice(0, 10),
    month = methods.values.fiscalStartMonth;
  const fiscalYear =
    Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < month ? 1 : 0);
  function shift(value: string) {
    const d = new Date(value);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
    return d.toISOString().slice(0, 10);
  }
  const periodStart = renewal
      ? nextCycle
        ? shift(renewal.periodStart)
        : renewal.periodStart
      : `${fiscalYear}-${String(month).padStart(2, "0")}-01`,
    periodEnd = new Date(
      Date.UTC(
        Number(periodStart.slice(0, 4)) + 1,
        Number(periodStart.slice(5, 7)) - 1,
        0,
      ),
    )
      .toISOString()
      .slice(0, 10);
  const initial = renewal
    ? {
        ...renewal,
        ...(nextCycle
          ? {
              currentAnnualCost:
                renewal.confirmedCost ?? renewal.currentAnnualCost,
              estimatedCost: null,
              quotedCost: null,
              confirmedCost: null,
              confirmedOn: null,
              quoteReference: "",
              quoteValidUntil: null,
              renewalStatus: "NOT_STARTED",
              serviceStart: shift(renewal.serviceStart),
              serviceEnd: shift(renewal.serviceEnd),
              renewalDate: shift(renewal.renewalDate),
              noticeDate: renewal.noticeDate ? shift(renewal.noticeDate) : null,
              periodLabel: `FY${periodEnd.slice(0, 4)}`,
              periodStart,
              periodEnd,
            }
          : {}),
      }
    : null;
  const value = (name: keyof RenewalCycle) =>
    initial?.[name] == null ? "" : String(initial[name]);
  async function save(form: FormData) {
    setPending(true);
    setError("");
    const entries = Object.fromEntries(form.entries()),
      nullable = new Set([
        "ownerId",
        "financialDepartmentId",
        "noticeDate",
        "currentAnnualCost",
        "estimatedCost",
        "quotedCost",
        "confirmedCost",
        "confirmedOn",
        "quoteValidUntil",
        "coOpAgreementExpirationDate",
      ]);
    const values = Object.fromEntries(
      Object.entries(entries)
        .filter(([k]) => k !== "currency")
        .map(([k, v]) => [k, nullable.has(k) && v === "" ? null : v]),
    );
    try {
      const response = await fetch("/api/renewals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: nextCycle ? null : (renewal?.id ?? null),
          revision: nextCycle ? undefined : renewal?.revision,
          obligationId: existing?.id ?? null,
          priorCycleId: nextCycle
            ? (renewal?.id ?? null)
            : (renewal?.priorCycleId ?? null),
          obligation: {
            technologyId: existing?.technologyId ?? (technologyId || null),
            coverage,
            currency: existing?.currency ?? entries.currency,
          },
          values: { ...values, departmentId: renewal?.departmentId ?? null },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Save failed");
      await onSaved(result.data.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(
          new FormData(
            e.currentTarget,
            (e.nativeEvent as SubmitEvent).submitter,
          ),
        );
      }}
      className="space-y-5 pt-4"
    >
      <p className="text-sm text-muted-foreground">
        {nextCycle
          ? "Append a new cycle; prior financial observations and comments are preserved."
          : "Blank costs remain unknown. Enter annual run rates, not multi-year term totals."}
      </p>
      <div className="grid grid-cols-3 gap-4">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Technology
          <select
            disabled={!!existing}
            value={technologyId}
            onChange={(e) => {
              setTechnologyId(e.target.value);
              if (!e.target.value) setCoverage("additional");
            }}
            className="h-10 w-full min-w-0 rounded-md border bg-card px-3"
          >
            <option value="">Standalone obligation</option>
            {technologies.map((t) => (
              <option key={t.id} value={t.id}>
                {String(t.values.title)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Coverage
          <select
            disabled={!!existing}
            value={coverage}
            onChange={(e) => setCoverage(e.target.value as typeof coverage)}
            className="h-10 w-full min-w-0 rounded-md border bg-card px-3"
          >
            {[
              ["additional", "Distinct additional expense"],
              ["resource-license", "Entire licensing estimate"],
              ["resource-operating", "Entire operating estimate"],
              ["resource-recurring", "All recurring technology estimates"],
            ]
              .filter(([k]) => technologyId || k === "additional")
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </select>
        </label>
        <FormInput
          label="Currency"
          name="currency"
          readOnly={!!existing}
          defaultValue={
            existing?.currency ?? String(tech?.values.currency ?? "USD")
          }
          required
        />
        <FormInput
          label="Vendor"
          name="vendor"
          defaultValue={
            renewal ? value("vendor") : String(tech?.values.vendor ?? "")
          }
        />
        <FormInput
          label="Product"
          name="productOrService"
          defaultValue={
            renewal
              ? value("productOrService")
              : String(tech?.values.title ?? "")
          }
          required
        />
        <FormInput
          label="Reseller"
          name="reseller"
          defaultValue={value("reseller")}
        />
        <FormSelect
          allowEmpty={false}
          label="Department"
          name="financialDepartmentId"
          defaultValue={
            initial?.financialDepartmentId ?? data.financialDepartment?.id ?? ""
          }
          options={
            data.financialDepartment
              ? [[data.financialDepartment.id, data.financialDepartment.name]]
              : []
          }
        />
        <FormSelect
          label="Owner"
          name="ownerId"
          defaultValue={value("ownerId")}
          options={workforce.positions.map((p) => [p.id, p.title])}
        />
        <FormSelect
          label="Renewal Status"
          name="renewalStatus"
          defaultValue={initial?.renewalStatus ?? "NOT_STARTED"}
          options={renewalRegisterStatuses.map((s) => [s, titleCaseEnum(s)])}
        />
        <FormInput
          label="Fiscal period start"
          name="periodStart"
          type="date"
          defaultValue={periodStart}
          required
        />
        <FormInput
          label="Fiscal period end"
          name="periodEnd"
          type="date"
          defaultValue={periodEnd}
          required
        />
        <FormInput
          label="Fiscal year label"
          name="periodLabel"
          defaultValue={initial?.periodLabel ?? `FY${periodEnd.slice(0, 4)}`}
          required
        />
        <FormInput
          label="Service start"
          name="serviceStart"
          type="date"
          defaultValue={initial?.serviceStart ?? periodStart}
          required
        />
        <FormInput
          label="Service end"
          name="serviceEnd"
          type="date"
          defaultValue={initial?.serviceEnd ?? periodEnd}
          required
        />
        <FormInput
          label="Renewal Date"
          name="renewalDate"
          type="date"
          defaultValue={initial?.renewalDate ?? periodStart}
          required
        />
        <FormInput
          label="Notice deadline"
          name="noticeDate"
          type="date"
          defaultValue={value("noticeDate")}
        />
        {(
          [
            ["currentAnnualCost", "Current Annual Cost"],
            ["estimatedCost", "Estimated Renewal Amount"],
            ["quotedCost", "Quoted renewal cost"],
            ["confirmedCost", "Confirmed renewal cost"],
          ] as const
        ).map(([name, label]) => (
          <FormInput
            key={name}
            label={label}
            name={name}
            type="number"
            min="0"
            step="0.01"
            defaultValue={value(name)}
          />
        ))}
        <FormInput
          label="Confirmed on"
          name="confirmedOn"
          type="date"
          defaultValue={value("confirmedOn")}
        />
        <FormInput
          label="Quote reference"
          name="quoteReference"
          defaultValue={value("quoteReference")}
        />
        <FormInput
          label="Quote valid until"
          name="quoteValidUntil"
          type="date"
          defaultValue={value("quoteValidUntil")}
        />
        <FormInput
          label="Co-Op Agreement"
          name="coOpAgreement"
          defaultValue={value("coOpAgreement")}
        />
        <FormInput
          label="Co-Op Contract Number"
          name="coOpContractNumber"
          defaultValue={value("coOpContractNumber")}
        />
        <FormInput
          label="Co-Op Agreement Exp. Date"
          name="coOpAgreementExpirationDate"
          type="date"
          defaultValue={value("coOpAgreementExpirationDate")}
        />
      </div>
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">
        Notes
        <textarea
          name="notes"
          rows={3}
          defaultValue={value("notes")}
          className="rounded-md border bg-card p-3"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-critical">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={onCancel}
        >
          <X />
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          <Check />
          {pending
            ? "Saving…"
            : renewal && !nextCycle
              ? "Save Changes"
              : "Add Renewal"}
        </Button>
      </div>
    </form>
  );
}
