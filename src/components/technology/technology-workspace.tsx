"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { useMemo, useState } from "react";
import Link from "next/link";
import { downloadCsv } from "@/lib/domain/csv";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { notify } from "@/components/ui/toast";
import type { PlanningData } from "@/lib/domain/planning";
import {
  functionCoverage,
  technologyLifecycles,
  type TechnologyLifecycle,
} from "@/lib/domain/technology";
import type { FindingView } from "@/lib/server/technology";
import {
  blankTech,
  deleteTech,
  groupIds,
  lookups as buildLookups,
  saveTech,
  send,
  toTech,
  type Lookups,
  type Option,
  type Tech,
  safeHref,
} from "./model";
import { Pill, TechnologyPanel } from "./technology-panel";
import { AdoptionCell, AdoptionView } from "./adoption-view";
import { dataChecks, ResearchPanel, ReviewPanel } from "./ai-panels";

type View = "portfolio" | "map" | "adoption" | "library";
type Group = "function" | "lifecycle" | "vendor" | "team" | "domain" | "none";
type FilterKey = "function" | "vendor" | "team" | "domain";
type Panel =
  | { mode: "tech"; tech: Tech }
  | { mode: "research"; query: string }
  | { mode: "review" }
  | { mode: "functions" }
  | null;
const order = technologyLifecycles.map((l) => l.key);
const cv = (k: string) => ({ "--c": `var(--s-${k})` }) as React.CSSProperties;
const NO_VENDOR = "Vendor not selected";

export function TechnologyWorkspace({
  initial,
  findings: initialFindings,
  canEdit,
  aiError,
  initialSearch = "",
  initialDomain = null,
}: {
  initial: PlanningData;
  findings: FindingView[];
  canEdit: boolean;
  aiError: string | null;
  initialSearch?: string;
  initialDomain?: string | null;
}) {
  const [data, setData] = useState(initial);
  const [findings, setFindings] = useState(initialFindings);
  const [view, setView] = useState<View>("portfolio");
  const [group, setGroup] = useState<Group>("function");
  const [lifecycles, setLifecycles] = useState<TechnologyLifecycle[]>([]);
  const [query, setQuery] = useState(initialSearch);
  const [filters, setFilters] = useState<Record<FilterKey, string[]>>({
    function: [],
    vendor: [],
    team: [],
    domain: initialDomain ? [initialDomain] : [],
  });
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({
    key: "name",
    dir: 1,
  });
  const [panel, setPanel] = useState<Panel>(null);
  const L: Lookups = useMemo(() => buildLookups(data), [data]);
  const techs = useMemo(
    () => data.rows.filter((r) => r.kind === "technology").map(toTech),
    [data],
  );
  const name = (list: Option[]) => new Map(list.map((o) => [o.id, o.label]));
  const fnName = name(L.functions);
  const teamName = name(L.teams);
  const capName = name(L.capabilities);
  const iniName = name(L.initiatives);
  const vendorOf = (t: Tech) => t.vendor.trim() || NO_VENDOR;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return techs.filter(
      (t) =>
        (!q ||
          `${t.name} ${t.vendor} ${t.description}`.toLowerCase().includes(q)) &&
        (!filters.function.length ||
          t.functionIds.some((f) => filters.function.includes(f))) &&
        (!filters.vendor.length || filters.vendor.includes(vendorOf(t))) &&
        (!filters.team.length || filters.team.includes(t.teamId ?? "")) &&
        (!filters.domain.length ||
          t.capabilityIds.some((c) => filters.domain.includes(c))),
    );
  }, [techs, query, filters]);
  const visible = lifecycles.length
    ? filtered.filter((t) => lifecycles.includes(t.lifecycle))
    : filtered;

  const refresh = async () => {
    const [planning, saved] = await Promise.all([
      send<PlanningData>("/api/planning", "GET"),
      send<FindingView[]>("/api/technology/findings", "GET"),
    ]);
    setData(planning);
    setFindings(saved);
  };
  const open = (id: string) => {
    const t = techs.find((x) => x.id === id);
    if (t) setPanel({ mode: "tech", tech: t });
  };
  const onSave = async (t: Tech) => {
    try {
      await saveTech(t);
      await refresh();
      setPanel(null);
      notify({
        type: "success",
        title: t.row ? "Changes saved" : `${t.name} added`,
      });
    } catch (e) {
      notify({
        type: "error",
        title: "Not saved",
        description: (e as Error).message,
      });
    }
  };
  const onDelete = async (t: Tech) => {
    try {
      await deleteTech(t);
      await refresh();
      setPanel(null);
      notify({ type: "success", title: `${t.name} deleted` });
    } catch (e) {
      notify({
        type: "error",
        title: "Not deleted",
        description: (e as Error).message,
      });
    }
  };
  const checks = useMemo(
    () => dataChecks(techs).reduce((a, c) => a + c.list.length, 0),
    [techs],
  );

  const filterDefs: [FilterKey, string, Option[], (t: Tech) => string[]][] = [
    ["function", "Function", L.functions, (t) => t.functionIds],
    [
      "vendor",
      "Vendor",
      [...new Set(techs.map(vendorOf))]
        .sort()
        .map((v) => ({ id: v, label: v })),
      (t) => [vendorOf(t)],
    ],
    [
      "team",
      "Team",
      L.teams.filter((tm) => techs.some((t) => t.teamId === tm.id)),
      (t) => (t.teamId ? [t.teamId] : []),
    ],
    ["domain", "Domain", L.capabilities, (t) => t.capabilityIds],
  ];
  const toggle = (k: FilterKey, v: string) =>
    setFilters((f) => ({
      ...f,
      [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v],
    }));
  const toggleLifecycle = (k: TechnologyLifecycle) =>
    setLifecycles((ls) =>
      ls.includes(k) ? ls.filter((x) => x !== k) : [...ls, k],
    );
  const anyFilter =
    lifecycles.length > 0 || Object.values(filters).some((a) => a.length);
  const exportRows = () =>
    downloadCsv("technology.csv", [
      [
        "Product",
        "Vendor",
        "Description",
        "Functions",
        "Lifecycle",
        "Deployed %",
        "Used %",
        "Responsible team",
        "Domains",
        "Initiatives",
        "Annual cost",
        "Currency",
        "Management hours per month",
      ],
      ...visible.map((t) => [
        t.name,
        t.vendor,
        t.description,
        t.functionIds.map((f) => fnName.get(f)).join("; "),
        technologyLifecycles.find((l) => l.key === t.lifecycle)?.label ?? "",
        t.deployed,
        t.used,
        teamName.get(t.teamId ?? "") ?? "",
        t.capabilityIds.map((c) => capName.get(c)).join("; "),
        t.initiativeIds.map((i) => iniName.get(i)).join("; "),
        t.annualCost,
        t.currency,
        t.managementHours,
      ]),
    ]);

  return (
    <div className="technology-ui strategy-page">
      <div className="tech-head">
        <div>
          <h1>Technology</h1>
          <p>
            The products you run, evaluate and retire — what each one does, who
            looks after it, and where it is in its lifecycle.
          </p>
        </div>
        <div className="acts">
          <Link
            className="btn ghost"
            href="/reports/data#spreadsheets"
            aria-label="Excel import and templates"
            title="Excel import and templates"
          >
            Excel import
          </Link>
          <button type="button" className="btn ghost" onClick={exportRows}>
            Export CSV
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                className="btn ghost"
                onClick={() => setPanel({ mode: "functions" })}
              >
                ⚙ Functions
              </button>
              <button
                type="button"
                className="btn ai"
                onClick={() => setPanel({ mode: "research", query: "" })}
              >
                ✦ Research
              </button>
              <button
                type="button"
                className="btn ai"
                onClick={() => setPanel({ mode: "review" })}
              >
                ✦ Portfolio review
              </button>
              <button
                type="button"
                className="btn p"
                onClick={() => setPanel({ mode: "tech", tech: blankTech() })}
              >
                + Add technology
              </button>
            </>
          )}
        </div>
      </div>
      {canEdit && checks > 0 && (
        <div
          className="tech-warn"
          style={{ display: "flex", alignItems: "center", gap: 12 }}
        >
          <span>
            <b>
              {checks} item{checks === 1 ? "" : "s"} need attention
            </b>{" "}
            — missing functions, teams, vendors or adoption figures. Run the
            portfolio review to check statuses, overlap and gaps.
          </span>
          <button
            type="button"
            className="btn sm"
            style={{ marginLeft: "auto" }}
            onClick={() => setPanel({ mode: "review" })}
          >
            Review
          </button>
        </div>
      )}
      <div className="tech-life">
        <button
          type="button"
          className="all"
          aria-pressed={!lifecycles.length}
          onClick={() => setLifecycles([])}
        >
          <strong>{filtered.length}</strong>
          <span>All technology</span>
        </button>
        {["Explore", "Commit", "Run", "Exit"].map((p) => {
          const ls = technologyLifecycles.filter((l) => l.phase === p);
          const n = (k: string) =>
            filtered.filter((t) => t.lifecycle === k).length;
          return (
            <div className="phase" key={p}>
              <h2>
                <span>{p}</span>
                <span>{ls.reduce((a, l) => a + n(l.key), 0)}</span>
              </h2>
              <div className="row">
                {ls.map((l) => (
                  <button
                    type="button"
                    key={l.key}
                    className={`st${n(l.key) ? "" : " zero"}`}
                    style={cv(l.key)}
                    title={l.description}
                    aria-label={`${l.label}: ${n(l.key)}. ${l.description}`}
                    aria-pressed={lifecycles.includes(l.key)}
                    onClick={() =>
                      setLifecycles(
                        lifecycles.length === 1 && lifecycles[0] === l.key
                          ? []
                          : [l.key],
                      )
                    }
                  >
                    <strong>{n(l.key)}</strong>
                    <span>
                      <span className="dot" />
                      {l.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="tech-bar">
        <div className="views" role="group" aria-label="View">
          {(
            [
              ["portfolio", "Portfolio"],
              ["map", "Function map"],
              ["adoption", "Adoption"],
              ["library", "Research library"],
            ] as const
          ).map(([k, l]) => (
            <button
              type="button"
              key={k}
              aria-pressed={view === k}
              onClick={() => setView(k)}
            >
              {l}
              {k === "library" && findings.length > 0 && (
                <span className="tech-count" style={{ marginLeft: 6 }}>
                  {findings.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <input
          className="inp search"
          type="search"
          placeholder="Search name, vendor, description"
          aria-label="Search technology"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {filterDefs.map(([k, label, opts, of]) => (
          <Popover key={k}>
            <PopoverTrigger
              className={`fchip${filters[k].length ? " on" : ""}`}
            >
              {label}
              {filters[k].length
                ? `: ${filters[k].length === 1 ? (opts.find((o) => o.id === filters[k][0])?.label ?? "1") : `${filters[k].length} selected`}`
                : " ▾"}
            </PopoverTrigger>
            <PopoverContent className="technology-ui tech-pop">
              {opts.map((o) => (
                <label key={o.id}>
                  <input
                    type="checkbox"
                    checked={filters[k].includes(o.id)}
                    onChange={() => toggle(k, o.id)}
                  />
                  <span>{o.label}</span>
                  <span>
                    {techs.filter((t) => of(t).includes(o.id)).length}
                  </span>
                </label>
              ))}
            </PopoverContent>
          </Popover>
        ))}
        <Popover>
          <PopoverTrigger className={`fchip${lifecycles.length ? " on" : ""}`}>
            Lifecycle
            {lifecycles.length
              ? `: ${lifecycles.length === 1 ? (technologyLifecycles.find((l) => l.key === lifecycles[0])?.label ?? "1") : `${lifecycles.length} selected`}`
              : " ▾"}
          </PopoverTrigger>
          <PopoverContent className="technology-ui tech-pop tall">
            {["Explore", "Commit", "Run", "Exit"].map((p) => (
              <div key={p} role="group" aria-label={p}>
                <h4>{p}</h4>
                {technologyLifecycles
                  .filter((l) => l.phase === p)
                  .map((l) => (
                    <label key={l.key}>
                      <input
                        type="checkbox"
                        checked={lifecycles.includes(l.key)}
                        onChange={() => toggleLifecycle(l.key)}
                      />
                      <span className="dot" style={cv(l.key)} />
                      <span>{l.label}</span>
                      <span>
                        {techs.filter((t) => t.lifecycle === l.key).length}
                      </span>
                    </label>
                  ))}
              </div>
            ))}
          </PopoverContent>
        </Popover>
        {anyFilter && (
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => {
              setFilters({ function: [], vendor: [], team: [], domain: [] });
              setLifecycles([]);
            }}
          >
            Clear filters
          </button>
        )}
        <span style={{ flex: 1 }} />
        {view === "portfolio" && (
          <label
            className="muted"
            style={{
              fontSize: 12.5,
              display: "flex",
              gap: 6,
              alignItems: "center",
            }}
          >
            Group by
            <select
              className="inp"
              value={group}
              onChange={(e) => setGroup(e.target.value as Group)}
            >
              <option value="function">Function</option>
              <option value="lifecycle">Lifecycle</option>
              <option value="vendor">Vendor</option>
              <option value="team">Responsible team</option>
              <option value="domain">Domain</option>
              <option value="none">No grouping</option>
            </select>
          </label>
        )}
      </div>

      {view === "portfolio" && (
        <PortfolioTable
          rows={visible}
          group={group}
          filters={filters}
          sort={sort}
          setSort={setSort}
          selected={panel?.mode === "tech" ? panel.tech.id : null}
          names={{ fn: fnName, team: teamName, cap: capName, ini: iniName }}
          vendorOf={vendorOf}
          onOpen={open}
        />
      )}
      {view === "map" && (
        <FunctionMap
          rows={visible}
          functions={L.functions.filter(
            (f) => !filters.function.length || filters.function.includes(f.id),
          )}
          onOpen={open}
        />
      )}
      {view === "adoption" && <AdoptionView techs={visible} onOpen={open} />}
      {view === "library" && (
        <Library
          findings={findings}
          techs={techs}
          canEdit={canEdit}
          onOpen={open}
          onAdd={async (f) => {
            await onSave(
              blankTech({
                name: f.name,
                vendor: f.vendor,
                description: f.summary,
                lifecycle: "candidate",
              }),
            );
          }}
          onDelete={async (f) => {
            await send("/api/technology/findings", "DELETE", {
              id: f.id,
            }).catch((e: Error) =>
              notify({
                type: "error",
                title: "Not removed",
                description: e.message,
              }),
            );
            await refresh();
          }}
        />
      )}

      <Sheet open={!!panel} onOpenChange={(o) => !o && setPanel(null)}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="technology-ui tech-sheet"
        >
          <SheetTitle className="sr-only">
            {panel?.mode === "tech"
              ? panel.tech.name || "New technology"
              : panel?.mode === "research"
                ? "Research"
                : panel?.mode === "review"
                  ? "Portfolio review"
                  : "Functions"}
          </SheetTitle>
          {panel?.mode === "tech" && (
            <TechnologyPanel
              key={panel.tech.id || "new"}
              tech={panel.tech}
              lookups={L}
              findings={findings.filter(
                (f) => f.technologyId === panel.tech.id,
              )}
              canEdit={canEdit}
              onSave={onSave}
              onDelete={onDelete}
              onClose={() => setPanel(null)}
              onResearch={(q) => setPanel({ mode: "research", query: q })}
            />
          )}
          {panel?.mode === "research" && (
            <ResearchPanel
              initialQuery={panel.query}
              techs={techs}
              lookups={L}
              aiError={aiError}
              onClose={() => setPanel(null)}
              onDone={async () => {
                await refresh();
                setPanel(null);
              }}
            />
          )}
          {panel?.mode === "review" && (
            <ReviewPanel
              techs={techs}
              lookups={L}
              aiError={aiError}
              canEdit={canEdit}
              onOpen={open}
              onClose={() => setPanel(null)}
              onDone={async () => {
                await refresh();
                setPanel(null);
              }}
            />
          )}
          {panel?.mode === "functions" && (
            <FunctionsPanel
              functions={L.functions}
              techs={techs}
              onClose={() => setPanel(null)}
              onChanged={refresh}
            />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PortfolioTable({
  rows,
  group,
  filters,
  sort,
  setSort,
  selected,
  names,
  vendorOf,
  onOpen,
}: {
  rows: Tech[];
  group: Group;
  filters: Record<FilterKey, string[]>;
  sort: { key: string; dir: 1 | -1 };
  setSort: (s: { key: string; dir: 1 | -1 }) => void;
  selected: string | null;
  names: Record<"fn" | "team" | "cap" | "ini", Map<string, string>>;
  vendorOf: (t: Tech) => string;
  onOpen: (id: string) => void;
}) {
  if (!rows.length)
    return (
      <div className="tech-card tech-empty">
        No technology matches these filters.
      </div>
    );
  const val = (t: Tech): string | number => {
    switch (sort.key) {
      case "lifecycle":
        return order.indexOf(t.lifecycle);
      case "function":
        return names.fn.get(t.functionIds[0] ?? "") ?? "~";
      case "adoption":
        return t.deployed ?? -1;
      case "team":
        return names.team.get(t.teamId ?? "") ?? "~";
      case "initiatives":
        return t.initiativeIds.length;
      default:
        return t.name.toLowerCase();
    }
  };
  const sorted = [...rows].sort(
    (a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * sort.dir,
  );
  const groups = new Map<string, Tech[]>();
  const add = (k: string, t: Tech) =>
    groups.set(k, [...(groups.get(k) ?? []), t]);
  for (const t of sorted) {
    if (group === "none") add("", t);
    else if (group === "function")
      (t.functionIds.length
        ? groupIds(t.functionIds, filters.function).map(
            (f) => names.fn.get(f) ?? "Unknown",
          )
        : ["No function"]
      ).forEach((k) => add(k, t));
    else if (group === "lifecycle") add(t.lifecycle, t);
    else if (group === "vendor") add(vendorOf(t), t);
    else if (group === "team")
      add(names.team.get(t.teamId ?? "") ?? "No responsible team", t);
    else
      (t.capabilityIds.length
        ? groupIds(t.capabilityIds, filters.domain).map(
            (c) => names.cap.get(c) ?? "Unknown",
          )
        : ["No domain"]
      ).forEach((k) => add(k, t));
  }
  const keys = [...groups.keys()].sort((a, b) =>
    group === "lifecycle"
      ? order.indexOf(a as TechnologyLifecycle) -
        order.indexOf(b as TechnologyLifecycle)
      : a.localeCompare(b),
  );
  const head = (key: string, label: string, title?: string) => (
    <th
      aria-sort={
        sort.key === key
          ? sort.dir > 0
            ? "ascending"
            : "descending"
          : undefined
      }
      title={title}
    >
      <button
        type="button"
        onClick={() =>
          setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : 1 })
        }
      >
        {label}
        {sort.key === key ? (sort.dir > 0 ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
  return (
    <div className="tech-card">
      <table className="tech-table">
        <colgroup>
          <col style={{ width: "25%" }} />
          <col style={{ width: "19%" }} />
          <col style={{ width: "12%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "15%" }} />
          <col style={{ width: "16%" }} />
        </colgroup>
        <thead>
          <tr>
            {head("name", "Product")}
            {head("function", "Functions")}
            {head("lifecycle", "Lifecycle")}
            {head(
              "adoption",
              "Adoption",
              "Deployed: share of the intended scope where it is installed. Used: share of that deployment in active use.",
            )}
            {head("team", "Responsible team")}
            {head("initiatives", "Initiatives")}
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const list = groups.get(k)!;
            return [
              group !== "none" && (
                <tr className="band" key={`g-${k}`}>
                  <td colSpan={6}>
                    <div className="band-g">
                      <strong>
                        {group === "lifecycle" ? <Pill lifecycle={k} /> : k}
                      </strong>
                      <span>
                        {list.length} product{list.length === 1 ? "" : "s"}
                        {group !== "lifecycle" &&
                          ` · ${list.filter((t) => t.lifecycle === "operational").length} operational`}
                      </span>
                      {group !== "lifecycle" && (
                        <span className="tech-mix" aria-hidden>
                          {order.map((l) => {
                            const n = list.filter(
                              (t) => t.lifecycle === l,
                            ).length;
                            return n ? (
                              <i
                                key={l}
                                style={{
                                  ...cv(l),
                                  width: `${(n / list.length) * 100}%`,
                                }}
                              />
                            ) : null;
                          })}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ),
              ...list.map((t) => (
                <tr
                  key={`${k}-${t.id}`}
                  className="r"
                  tabIndex={0}
                  aria-selected={selected === t.id}
                  onClick={() => onOpen(t.id)}
                  onKeyDown={(e) => e.key === "Enter" && onOpen(t.id)}
                >
                  <td>
                    <div className="name">{t.name}</div>
                    <div className="vendor">
                      {t.vendor || (
                        <span className="faint">Vendor not selected yet</span>
                      )}
                    </div>
                    {t.description && (
                      <div className="desc">{t.description}</div>
                    )}
                  </td>
                  <td>
                    {t.functionIds.map((f) => (
                      <span className="tag" key={f}>
                        {names.fn.get(f)}
                      </span>
                    ))}
                    {!t.functionIds.length && <span className="faint">—</span>}
                  </td>
                  <td>
                    <Pill lifecycle={t.lifecycle} />
                  </td>
                  <td>
                    <AdoptionCell t={t} />
                  </td>
                  <td>
                    {names.team.get(t.teamId ?? "") ?? (
                      <span className="faint">—</span>
                    )}
                  </td>
                  <td>
                    {t.initiativeIds.length ? (
                      <>
                        <div
                          className="ini"
                          title={t.initiativeIds
                            .map((i) => names.ini.get(i))
                            .join("\n")}
                        >
                          {t.initiativeIds.map((id, n, all) => (
                            <span key={id}>
                              <InitiativeLink id={id}>
                                {names.ini.get(id) ?? "Initiative"}
                                {n < all.length - 1 && ","}
                              </InitiativeLink>
                              {n < all.length - 1 && " "}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : (
                      <span className="faint">None linked</span>
                    )}
                  </td>
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}

function FunctionMap({
  rows,
  functions,
  onOpen,
}: {
  rows: Tech[];
  functions: Option[];
  onOpen: (id: string) => void;
}) {
  const coverage = functionCoverage(
    functions,
    rows.map((t) => ({
      id: t.id,
      values: { functionIds: t.functionIds, lifecycle: t.lifecycle },
    })),
  );
  const byId = new Map(rows.map((t) => [t.id, t]));
  const cols = [
    ["exploring", "Exploring", "Cataloged, Candidate or Evaluating"],
    ["inFlight", "In flight", "Planned or Implementing"],
    ["operational", "Operational", "Currently in use · % deployed"],
    ["exiting", "Exiting", "Retiring"],
  ] as const;
  return (
    <>
      <div className="tech-card">
        <table className="tech-table">
          <colgroup>
            <col style={{ width: "20%" }} />
            <col style={{ width: "20%" }} />
            <col style={{ width: "18%" }} />
            <col style={{ width: "22%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "9%" }} />
          </colgroup>
          <thead>
            <tr>
              <th>Function</th>
              {cols.map(([k, l, d]) => (
                <th key={k}>
                  {l}
                  <small>{d}</small>
                </th>
              ))}
              <th>Signal</th>
            </tr>
          </thead>
          <tbody>
            {coverage.map((c) => (
              <tr key={c.function.id}>
                <td style={{ fontWeight: 650 }}>{c.function.label}</td>
                {cols.map(([k]) => (
                  <td key={k}>
                    {c[k].length ? (
                      c[k].map((r) => {
                        const t = byId.get(r.id)!;
                        return (
                          <button
                            type="button"
                            key={t.id}
                            className="tech-chip"
                            style={cv(t.lifecycle)}
                            onClick={() => onOpen(t.id)}
                          >
                            <span className="dot" />
                            {t.name}
                            {k === "operational" && t.deployed != null && (
                              <span className="muted">{t.deployed}%</span>
                            )}
                          </button>
                        );
                      })
                    ) : (
                      <span className="faint">—</span>
                    )}
                  </td>
                ))}
                <td>
                  <span className={`flag ${c.signal}`}>
                    {c.signal === "overlap"
                      ? "Overlap"
                      : c.signal === "gap"
                        ? "Gap"
                        : "Covered"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tech-note">
        Overlap = two or more operational products share a function. Gap =
        nothing operational or in flight. Use ✦ Portfolio review for a sourced
        analysis.
      </p>
    </>
  );
}

const kindLabel: Record<string, string> = {
  product: "Product",
  alternative: "Alternative",
  emerging: "Emerging",
  functionality: "Functionality",
};
function Library({
  findings,
  techs,
  canEdit,
  onOpen,
  onAdd,
  onDelete,
}: {
  findings: FindingView[];
  techs: Tech[];
  canEdit: boolean;
  onOpen: (id: string) => void;
  onAdd: (f: FindingView) => Promise<void>;
  onDelete: (f: FindingView) => Promise<void>;
}) {
  if (!findings.length)
    return (
      <div className="tech-card tech-empty">
        No saved research yet. Use ✦ Research to find products, alternatives and
        emerging technology.
      </div>
    );
  const cats = [...new Set(findings.map((f) => f.category))].sort();
  return (
    <div className="tech-lib">
      {cats.map((c) => {
        const list = findings.filter((f) => f.category === c);
        return (
          <section key={c}>
            <h3>
              {c} <span className="tech-count">{list.length}</span>
            </h3>
            <div className="grid">
              {list.map((f) => {
                const linked = techs.find((t) => t.id === f.technologyId);
                const exists = techs.some(
                  (t) => t.name.toLowerCase() === f.name.toLowerCase(),
                );
                return (
                  <article key={f.id}>
                    <h4>
                      {f.name}
                      <span className={`kind ${f.kind}`}>
                        {kindLabel[f.kind]}
                      </span>
                    </h4>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {[f.vendor, `saved ${f.createdAt.slice(0, 10)}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    <p>{f.summary}</p>
                    {f.fit && <p className="muted">{f.fit}</p>}
                    {f.sources.map((s) => (
                      <a
                        key={s.url}
                        className="src"
                        href={safeHref(s.url)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        ↗ {s.title || s.url}
                      </a>
                    ))}
                    <div
                      style={{
                        marginTop: 8,
                        display: "flex",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      {linked && (
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => onOpen(linked.id)}
                        >
                          Saved to {linked.name}
                        </button>
                      )}
                      {canEdit && !exists && f.kind !== "functionality" && (
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => void onAdd(f)}
                        >
                          Add as Candidate
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          className="btn sm ghost"
                          onClick={() => void onDelete(f)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function FunctionsPanel({
  functions,
  techs,
  onClose,
  onChanged,
}: {
  functions: Option[];
  techs: Tech[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (
    url: string,
    method: string,
    body: unknown,
    done: string,
  ) => {
    setBusy(true);
    try {
      await send(url, method, body);
      await onChanged();
      notify({ type: "success", title: done });
    } catch (e) {
      notify({
        type: "error",
        title: "Not saved",
        description: (e as Error).message,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <header>
        <div style={{ flex: 1 }}>
          <h2>Technology functions</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            The shared list used to classify products. A product can carry
            several functions. Renaming updates every product; removing takes
            the function off them.
          </p>
        </div>
        <button
          type="button"
          className="x"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="body" style={{ maxWidth: 720 }}>
        <form
          className="tech-fn"
          style={{ marginBottom: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim())
              void act(
                "/api/technology/functions",
                "POST",
                { name: draft.trim() },
                "Function added",
              ).then(() => setDraft(""));
          }}
        >
          <input
            className="inp"
            placeholder="Add a function"
            aria-label="New function name"
            maxLength={120}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="submit"
            className="btn p"
            disabled={busy || !draft.trim()}
          >
            Add
          </button>
        </form>
        {functions.map((f) => {
          const used = techs.filter((t) => t.functionIds.includes(f.id)).length;
          return (
            <div className="tech-fn" key={f.id}>
              <input
                className="inp"
                defaultValue={f.label}
                aria-label="Function name"
                maxLength={120}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== f.label)
                    void act(
                      "/api/technology/functions",
                      "PATCH",
                      { id: f.id, name: v },
                      "Function renamed",
                    );
                }}
              />
              <span>
                {used} product{used === 1 ? "" : "s"}
              </span>
              <button
                type="button"
                className="btn sm ghost"
                aria-label={`Remove ${f.label}`}
                disabled={busy}
                onClick={() => {
                  if (
                    !used ||
                    window.confirm(
                      `Remove “${f.label}” from ${used} product${used === 1 ? "" : "s"}?`,
                    )
                  )
                    void act(
                      "/api/technology/functions",
                      "DELETE",
                      { id: f.id },
                      "Function removed",
                    );
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
