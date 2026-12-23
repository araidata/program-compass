import type {
  FieldValue,
  PlanningData,
  PlanningRow,
} from "@/lib/domain/planning";
import {
  technologyLifecycle,
  type TechnologyLifecycle,
} from "@/lib/domain/technology";

export type Option = { id: string; label: string };
export type Tech = {
  row: PlanningRow | null;
  id: string;
  name: string;
  vendor: string;
  description: string;
  lifecycle: TechnologyLifecycle;
  functionIds: string[];
  teamId: string | null;
  capabilityIds: string[];
  initiativeIds: string[];
  deployed: number | null;
  used: number | null;
  adoptionScope: string;
  adoptionUpdatedAt: string | null;
  annualCost: number | null;
  costBasis: "estimate" | "actual";
  annualOperatingCost: number | null;
  currency: string;
  managementHours: number | null;
  websiteUrl: string;
};
export type Lookups = {
  functions: Option[];
  teams: Option[];
  capabilities: (Option & { code?: string })[];
  initiatives: Option[];
};

const list = (v: FieldValue | undefined) =>
  Array.isArray(v) ? (v as string[]) : [];
const num = (v: FieldValue | undefined) =>
  v === null || v === undefined || v === "" ? null : Number(v);

export function toTech(row: PlanningRow): Tech {
  const v = row.values;
  return {
    row,
    id: row.id,
    name: String(v.title ?? ""),
    vendor: String(v.vendor ?? ""),
    description: String(v.description ?? ""),
    lifecycle: technologyLifecycle(v),
    functionIds: list(v.functionIds),
    teamId: (v.owningDepartmentId as string | null) ?? null,
    capabilityIds: list(v.capabilityIds),
    initiativeIds: list(v.initiativeIds),
    deployed: num(v.coveragePercent),
    used: num(v.utilizationPercent),
    adoptionScope: String(v.adoptionScope ?? ""),
    adoptionUpdatedAt: (v.adoptionUpdatedAt as string | null) ?? null,
    annualCost: num(v.annualLicenseCost),
    costBasis: v.costBasis === "actual" ? "actual" : "estimate",
    annualOperatingCost: num(v.annualOperatingCost),
    currency: String(v.currency ?? "USD") || "USD",
    managementHours: num(v.maintenanceHoursPerMonth),
    websiteUrl: String(v.websiteUrl ?? ""),
  };
}

/** Groups a product is listed under: only the filtered ones when a filter is on. */
export const groupIds = (ids: string[], selected: string[]) =>
  selected.length ? ids.filter((id) => selected.includes(id)) : ids;

export function blankTech(partial: Partial<Tech> = {}): Tech {
  return {
    row: null,
    id: "",
    name: "",
    vendor: "",
    description: "",
    lifecycle: "cataloged",
    functionIds: [],
    teamId: null,
    capabilityIds: [],
    initiativeIds: [],
    deployed: null,
    used: null,
    adoptionScope: "",
    adoptionUpdatedAt: null,
    annualCost: null,
    costBasis: "estimate",
    annualOperatingCost: null,
    currency: "USD",
    managementHours: null,
    websiteUrl: "",
    ...partial,
  };
}

/** Fields a new record needs that this page does not edit. */
const newDefaults: Record<string, FieldValue> = {
  recordType: "product",
  procurementStatus: "unknown",
  payingDepartmentId: null,
  category: "",
  source: "",
  alternatives: "",
  decision: "inventory",
  deploymentState: "unknown",
  retirementDate: null,
  alternativeIds: [],
  deficiencyType: "none",
  state: "proposed",
  ownerId: null,
  startDate: null,
  renewalDate: null,
  implementationCost: null,
  productOptions: [],
  selectedOption: null,
  responsibilityIds: [],
  dependencyIds: [],
};

/** Full record values: untouched fields keep their stored value. */
export function techValues(t: Tech): Record<string, FieldValue> {
  const base = t.row ? { ...t.row.values } : { ...newDefaults };
  const adoptionChanged =
    !t.row ||
    num(t.row.values.coveragePercent) !== t.deployed ||
    num(t.row.values.utilizationPercent) !== t.used;
  return {
    ...base,
    title: t.name.trim(),
    vendor: t.vendor.trim(),
    description: t.description,
    lifecycle: t.lifecycle,
    functionIds: t.functionIds,
    owningDepartmentId: t.teamId,
    capabilityIds: t.capabilityIds,
    initiativeIds: t.initiativeIds,
    coveragePercent: t.deployed,
    utilizationPercent: t.used,
    adoptionScope: t.adoptionScope.trim(),
    adoptionUpdatedAt:
      adoptionChanged && (t.deployed != null || t.used != null)
        ? new Date().toISOString().slice(0, 10)
        : t.adoptionUpdatedAt,
    annualLicenseCost: t.annualCost,
    costBasis: t.costBasis,
    annualOperatingCost: t.annualOperatingCost,
    currency: t.currency,
    maintenanceHoursPerMonth: t.managementHours,
    websiteUrl: t.websiteUrl,
  };
}

async function failure(response: Response) {
  const body = await response.json().catch(() => null);
  return new Error(
    (
      (body as { error?: { message?: string } | string } | null)?.error as
        { message?: string } | undefined
    )?.message ??
      (typeof (body as { error?: unknown } | null)?.error === "string"
        ? String((body as { error: string }).error)
        : "The change could not be saved"),
  );
}

export async function saveTech(t: Tech): Promise<PlanningRow> {
  const response = await fetch(
    t.row ? `/api/planning/${t.row.id}` : "/api/planning",
    {
      method: t.row ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "technology",
        values: techValues(t),
        ...(t.row ? { revision: t.row.revision } : {}),
      }),
    },
  );
  if (!response.ok) throw await failure(response);
  const { id } = await unwrap<{ id: string }>(response);
  return loadTech(id);
}

export async function loadTech(id: string): Promise<PlanningRow> {
  const response = await fetch(`/api/planning/${id}?kind=technology`, {
    cache: "no-store",
  });
  if (!response.ok) throw await failure(response);
  return unwrap<PlanningRow>(response);
}

export async function deleteTech(t: Tech) {
  const response = await fetch(`/api/planning/${t.id}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "technology", revision: t.row?.revision }),
  });
  if (!response.ok) throw await failure(response);
}

export async function send<T>(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw await failure(response);
  return unwrap<T>(response);
}

/** API routes answer `{ data }` (lib/server/api.ts json()). */
async function unwrap<T>(response: Response): Promise<T> {
  const body = (await response.json()) as { data?: T };
  return body.data as T;
}

export function lookups(data: PlanningData): Lookups {
  return {
    functions: data.options.technologyFunctions ?? [],
    teams: (data.options.teams ?? [])
      .filter((t) => t.active)
      .map((t) => ({ id: t.id, label: t.name ?? t.label }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    capabilities: data.options.capabilities
      .filter((c) => c.applicable)
      .map((c) => ({ id: c.id, label: c.label })),
    initiatives: data.rows
      .filter((r) => r.kind === "initiative")
      .map((r) => ({ id: r.id, label: String(r.values.title) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

/** Only web links are rendered as links; anything else is shown as text. */
export const safeHref = (url: string) =>
  /^https?:\/\//i.test(url) ? url : undefined;
