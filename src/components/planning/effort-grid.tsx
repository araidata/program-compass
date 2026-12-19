"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { hoursText, hue } from "@/components/strategy/work-bar";
import { laborUnitLabel } from "@/lib/domain/labor";
import { improvementOperations } from "@/lib/domain/improvements";
import {
  planningSchemas,
  teamEffortsInput,
  type FieldValue,
  type PlanningData,
  type PlanningRow,
  type TeamEffort,
} from "@/lib/domain/planning";
import {
  byTarget,
  periodLabel,
  workColumns,
  type WorkKey,
} from "@/lib/domain/strategy-work";

type Mode = "impl" | "ongoing";
export type EffortScenario = {
  id: string;
  title: string;
  initiativeIds: string[];
};
type SortKey = "title" | Mode;
type Change = (row: PlanningRow) => {
  values: Record<string, FieldValue>;
  teamEfforts?: TeamEffort[];
};
type Save = (
  key: string,
  shown: number | null,
  id: string,
  change: Change,
) => void;
type Pending = Record<string, number | null>;
type Teams = ReturnType<typeof workColumns>;
/** One number behind a table cell, and how to save it. */
type Target = {
  key: string;
  label: string;
  unit: string;
  value: number | null;
  min: number;
  allowEmpty: boolean;
  /** Shows a saved 0 as "0" rather than as an empty cell. */
  showZero?: boolean;
  change: (v: number | null) => Change;
};
type Estimate = {
  row: PlanningRow;
  title: string;
  objectiveIds: string[];
  impl: number | null;
  ongoing: number | null;
  cells: Record<Mode, Partial<Record<WorkKey, number>>>;
};

/** Initiatives not linked to any listed objective. */
const NONE = "none";
const num = (v: FieldValue | undefined) => (typeof v === "number" ? v : null);
const fmt = (v: number | null) =>
  v === null ? "" : v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const lineKey = (e: TeamEffort) =>
  e.positionId ?? (e.pillarId ? `pillar:${e.pillarId}` : `team:${e.teamId}`);
const total = (list: Estimate[], mode: Mode) =>
  list.reduce((sum, x) => sum + (x[mode] ?? 0), 0);
const byColumn = (list: Estimate[], mode: Mode) => {
  const sums: Partial<Record<WorkKey, number>> = {};
  for (const x of list)
    for (const [k, v] of Object.entries(x.cells[mode]) as [WorkKey, number][])
      sums[k] = (sums[k] ?? 0) + v;
  return sums;
};

/** Reviews and edits initiative effort; saves through the shared planning API. */
export function EffortGrid({
  initial,
  canEdit,
  initialObjective = null,
  scenarios = [],
}: {
  initial: PlanningData;
  canEdit: boolean;
  initialObjective?: string | null;
  /** Saved scenarios and the initiatives each one includes. */
  scenarios?: EffortScenario[];
}) {
  const [data, setData] = useState(initial);
  const dataRef = useRef(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [status, setStatus] = useState<{ text: string; done?: boolean } | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const [team, setTeam] = useState<WorkKey | null>(null);
  const [mode, setMode] = useState<Mode>("impl");
  const [scenario, setScenario] = useState("");
  const [order, setOrder] = useState<"deadline" | "az">("deadline");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "title",
    dir: 1,
  });
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const reload = () => {
      void queue.current
        .then(async () => {
          const response = await fetch("/api/planning", { cache: "no-store" });
          if (!response.ok)
            throw new Error("Unable to refresh initiative hours.");
          const next = (await response.json()).data as PlanningData;
          if (active) {
            dataRef.current = next;
            setData(next);
          }
        })
        .catch(() => {
          if (active)
            setStatus({
              text: "Unable to refresh initiative hours. Retry by reopening the page.",
            });
        });
    };
    window.addEventListener("program-compass:planning-changed", reload);
    return () => {
      active = false;
      window.removeEventListener("program-compass:planning-changed", reload);
    };
  }, []);
  const { options } = data;
  const teams = useMemo(
    () => workColumns(options, data.rows),
    [options, data.rows],
  );

  useEffect(() => {
    if (!status?.done) return;
    const timer = setTimeout(() => setStatus(null), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  const estimates = useMemo(
    () =>
      data.rows
        .filter((r) => r.kind === "initiative")
        .map((row): Estimate => {
          const lines = row.teamEfforts ?? [];
          const impl = lines.length
            ? lines.reduce((s, e) => s + e.hours, 0)
            : num(row.values.effortHours);
          const cells: Estimate["cells"] = { impl: {}, ongoing: {} };
          const add = (m: Mode, k: WorkKey, v: number) => {
            cells[m][k] = (cells[m][k] ?? 0) + v;
          };
          if (lines.length)
            for (const e of lines) add("impl", teams.keyOf(e), e.hours);
          else if (impl !== null)
            add("impl", teams.keyOfResource(row.values.teamId as string), impl);
          const operations = improvementOperations({
            teamId: row.values.teamId as string | null,
            recurringHoursPerMonth: num(row.values.recurringHoursPerMonth),
            teamEfforts: lines,
          });
          for (const o of operations)
            add("ongoing", teams.keyOfResource(o.teamId), o.hours);
          return {
            row,
            title: String(row.values.title),
            objectiveIds: (row.values.objectiveIds as string[]) ?? [],
            impl,
            ongoing: operations.length
              ? operations.reduce((s, o) => s + o.hours, 0)
              : null,
            cells,
          };
        }),
    [data.rows, teams],
  );
  const chosen = scenarios.find((s) => s.id === scenario);
  // A scenario only selects initiatives; their hours are shared by every scenario.
  const inScope = useMemo(() => {
    if (!chosen) return estimates;
    const ids = new Set(chosen.initiativeIds);
    return estimates.filter((x) => ids.has(x.row.id));
  }, [estimates, chosen]);

  const groups = useMemo(() => {
    const list = options.objectives
      .map((o) => ({
        id: o.id,
        title: o.label,
        targetPeriod: o.targetPeriod,
        priority: o.priority,
        active: o.active !== false,
        items: inScope.filter((x) => x.objectiveIds.includes(o.id)),
      }))
      .filter((o) => (chosen ? o.items.length : o.active || o.items.length))
      .sort(
        order === "az" ? (a, b) => a.title.localeCompare(b.title) : byTarget,
      );
    const listed = new Set(list.map((o) => o.id));
    const loose = inScope.filter(
      (x) => !x.objectiveIds.some((id) => listed.has(id)),
    );
    if (loose.length)
      list.push({
        id: NONE,
        title: "No objective",
        targetPeriod: null,
        priority: null,
        active: true,
        items: loose,
      });
    return list;
  }, [options.objectives, inScope, chosen, order]);

  const [picked, setObjective] = useState<string>(
    () =>
      groups.find((g) => g.id === initialObjective)?.id ??
      groups.find((g) => g.items.length)?.id ??
      "",
  );
  // An objective with nothing in the chosen scenario falls back to all objectives.
  const objective = groups.some((g) => g.id === picked) ? picked : "";

  const { shown, unique } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const value = (x: Estimate) =>
      sort.key === "title" ? x.title.toLowerCase() : (x[sort.key] ?? -Infinity);
    const shown = groups
      .filter((g) => q || !objective || g.id === objective)
      .map((g) => ({
        ...g,
        items: g.items
          .filter(
            (x) =>
              (!q || x.title.toLowerCase().includes(q)) &&
              (!team ||
                x.cells.impl[team] !== undefined ||
                x.cells.ongoing[team] !== undefined),
          )
          .sort((a, b) => {
            const [va, vb] = [value(a), value(b)];
            return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
          }),
      }))
      .filter((g) => g.items.length);
    // An initiative serving two objectives is listed twice but counted once.
    return { shown, unique: [...new Set(shown.flatMap((g) => g.items))] };
  }, [groups, objective, search, team, sort]);
  const totals = byColumn(unique, mode);
  const programme = byColumn(inScope, mode);
  const peak = Math.max(
    1,
    ...unique.flatMap((x) => Object.values(x.cells[mode])),
  );

  const choose = (id: string) => {
    setObjective(id);
    setSearch("");
    if (grid.current) grid.current.scrollTop = 0;
  };

  const save = useCallback<Save>((key, value, id, change) => {
    setPending((p) => ({ ...p, [id]: { ...p[id], [key]: value } }));
    setStatus({ text: "Saving…" });
    const settle = (text: string, done = false) => {
      setPending((p) => {
        const next = { ...p[id] };
        delete next[key];
        return { ...p, [id]: next };
      });
      setStatus({ text, done });
    };
    queue.current = queue.current.then(async () => {
      let saved = false;
      try {
        const row = dataRef.current.rows.find((r) => r.id === id);
        if (!row) return settle("Initiative no longer exists. Reload.");
        const { values, teamEfforts } = change(row);
        const checked = planningSchemas.initiative.safeParse(values);
        const lines = teamEfforts && teamEffortsInput.safeParse(teamEfforts);
        const issue = !checked.success
          ? checked.error.issues[0]?.message
          : lines && !lines.success
            ? lines.error.issues[0]?.message
            : null;
        if (issue) return settle(issue);
        const response = await fetch(`/api/planning/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "initiative",
            revision: row.revision,
            values,
            ...(teamEfforts ? { teamEfforts } : {}),
          }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          return settle(
            body?.error?.message ?? "Unable to save. Reload and retry.",
          );
        }
        saved = true;
        // Only the edited initiative changed; keep the rest of the page as is.
        const fresh = await fetch(`/api/planning/${id}?kind=initiative`, {
          cache: "no-store",
        });
        const result = await fresh.json();
        if (!fresh.ok || !result.data) throw new Error();
        dataRef.current = {
          ...dataRef.current,
          rows: dataRef.current.rows.map((r) =>
            r.id === id ? (result.data as PlanningRow) : r,
          ),
        };
        setData(dataRef.current);
        settle(`Saved ${String(row.values.title)}`, true);
      } catch {
        settle(
          saved
            ? "Saved. Reload to refresh the page."
            : "Unable to save. Reload and retry.",
        );
      }
    });
  }, []);

  const header = (key: SortKey, label: string) => (
    <th
      scope="col"
      className={key === "title" ? undefined : "tot"}
      aria-sort={
        sort.key === key
          ? sort.dir === 1
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        className="sort"
        onClick={() =>
          setSort((s) => ({
            key,
            dir:
              s.key === key ? (s.dir === 1 ? -1 : 1) : key === "title" ? 1 : -1,
          }))
        }
      >
        {label}
        {sort.key === key && !(key === "title" && sort.dir === 1) && (
          <span aria-hidden="true">{sort.dir === 1 ? " ↑" : " ↓"}</span>
        )}
      </button>
    </th>
  );
  return (
    <div>
      <div className="tstrip" role="group" aria-label="Filter by team">
        {teams.columns.map((c) => (
          <button
            key={c.key}
            type="button"
            style={hue(c.key)}
            aria-pressed={team === c.key}
            title={`Show only ${c.name}`}
            onClick={() => setTeam(team === c.key ? null : c.key)}
          >
            <b>{hoursText(programme[c.key] ?? 0)} h</b>
            <span>{c.label}</span>
          </button>
        ))}
      </div>
      <div className="bar">
        {scenarios.length > 0 && (
          <label className={chosen ? "scn-pick on" : "scn-pick"}>
            <span>Scenario</span>
            <select
              value={scenario}
              onChange={(e) => {
                setScenario(e.target.value);
                if (grid.current) grid.current.scrollTop = 0;
              }}
            >
              <option value="">Baseline, all initiatives</option>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.initiativeIds.length})
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="seg" role="group" aria-label="Hours shown by team">
          {(["impl", "ongoing"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "impl"
                ? "Implementation hours"
                : "Ongoing hours per month"}
            </button>
          ))}
        </div>
        <input
          className="field"
          style={{ width: 240 }}
          placeholder="Search all initiatives"
          aria-label="Search all initiatives"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {chosen && (
        <div className="scn-note" role="note">
          <b>{chosen.title}</b>
          <span>
            Showing the {inScope.length} initiative
            {inScope.length === 1 ? "" : "s"} this scenario includes. Hours
            belong to each initiative, so an edit here applies in every
            scenario.
          </span>
          <button type="button" onClick={() => setScenario("")}>
            Show baseline
          </button>
        </div>
      )}
      <div className="work">
        <nav className="pane rl" aria-label="Objectives">
          <div className="rlh">
            <span>Objectives</span>
            <div className="seg sm" role="group" aria-label="Order objectives">
              {(["deadline", "az"] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={order === o}
                  onClick={() => setOrder(o)}
                >
                  {o === "deadline" ? "By deadline" : "A–Z"}
                </button>
              ))}
            </div>
          </div>
          <RailItem
            all
            current={!objective}
            title="All objectives"
            detail={`${inScope.length} initiative${inScope.length === 1 ? "" : "s"}`}
            hours={total(inScope, "impl")}
            onSelect={() => choose("")}
          />
          {groups.map((g) => (
            <RailItem
              key={g.id}
              current={objective === g.id}
              title={g.title}
              detail={`${g.items.length} initiative${g.items.length === 1 ? "" : "s"}${g.targetPeriod ? `, ${periodLabel(g.targetPeriod)}` : ""}`}
              hours={total(g.items, "impl")}
              onSelect={() => choose(g.id)}
            />
          ))}
        </nav>
        <div
          className="pane"
          ref={grid}
          tabIndex={0}
          role="region"
          aria-label="Initiative effort"
        >
          <table>
            <caption className="sr-only">Initiative effort estimates</caption>
            <colgroup>
              <col style={{ width: "27%" }} />
              {teams.columns.map((c) => (
                <col key={c.key} />
              ))}
              <col style={{ width: "9%" }} />
              <col style={{ width: "9%" }} />
            </colgroup>
            <thead>
              <tr>
                {header("title", "Initiative")}
                {teams.columns.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className="t"
                    style={hue(c.key)}
                    title={c.name}
                  >
                    {c.short}
                  </th>
                ))}
                {header("impl", "Implement hours")}
                {header("ongoing", "Hours per month")}
              </tr>
            </thead>
            {shown.map((g) => (
              <tbody key={g.id}>
                {shown.length > 1 && (
                  <tr className="g">
                    <td colSpan={9}>{g.title}</td>
                    <td>{hoursText(total(g.items, "impl"))}</td>
                    <td>{hoursText(total(g.items, "ongoing"))}</td>
                  </tr>
                )}
                {g.items.map((x, n) => (
                  <InitiativeRow
                    key={x.row.id}
                    item={x}
                    scenarioId={scenario}
                    alt={n % 2 === 1}
                    teams={teams}
                    options={options}
                    mode={mode}
                    team={team}
                    peak={peak}
                    pending={pending[x.row.id]}
                    canEdit={canEdit}
                    save={save}
                  />
                ))}
              </tbody>
            ))}
            {!shown.length && (
              <tbody>
                <tr>
                  <td colSpan={11}>
                    {inScope.length
                      ? "No initiatives match. Clear the search or team filter, or choose another objective."
                      : chosen
                        ? "This scenario includes no initiatives."
                        : "No initiatives yet. Add one from the Roadmap."}
                  </td>
                </tr>
              </tbody>
            )}
            <tfoot>
              <tr>
                <td>
                  Total, {unique.length} initiative
                  {unique.length === 1 ? "" : "s"}
                </td>
                {teams.columns.map((c) => (
                  <td key={c.key}>
                    {totals[c.key] ? fmt(totals[c.key]!) : "–"}
                  </td>
                ))}
                <td>{fmt(total(unique, "impl"))}</td>
                <td>{fmt(total(unique, "ongoing"))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <div role="status" aria-live="polite">
        {status && <div className="toast">{status.text}</div>}
      </div>
    </div>
  );
}

function RailItem({
  all = false,
  current,
  title,
  detail,
  hours,
  onSelect,
}: {
  all?: boolean;
  current: boolean;
  title: string;
  detail: string;
  hours: number;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={all ? "ob all" : "ob"}
      aria-current={current || undefined}
      onClick={onSelect}
    >
      <span>{title}</span>
      <span>{hoursText(hours)} h</span>
      <small>{detail}</small>
    </button>
  );
}

/** With no hours left, nothing else would be lost by dropping this team. */
const bare = (e: TeamEffort) =>
  !e.recurringHoursPerMonth &&
  !e.notes &&
  !e.startDate &&
  !e.endDate &&
  !e.positionId &&
  e.contributionRole !== "Responsible";

/** The labor line key for an initiative's owner ("pillar:…" or a team ID). */
const ownerScope = (owner: string) =>
  owner.startsWith("pillar:")
    ? { key: owner, teamId: null, pillarId: owner.slice(7) }
    : { key: `team:${owner}`, teamId: owner, pillarId: null };

/**
 * Sets one team's line, adding it when missing. A whole-initiative estimate
 * first moves to its owning team's line, since team lines replace it.
 */
function withLine(
  r: PlanningRow,
  scope: { key: string; teamId: string | null; pillarId: string | null },
  mode: Mode,
  v: number | null,
): ReturnType<Change> {
  let lines = [...(r.teamEfforts ?? [])];
  const blank = (
    s: typeof scope,
    contributionRole: "Responsible" | "Supporting",
  ): TeamEffort => ({
    teamId: s.teamId,
    pillarId: s.pillarId,
    positionId: null,
    role: "",
    hours: 0,
    recurringHoursPerMonth: null,
    contributionRole,
    supportOrder:
      contributionRole === "Responsible"
        ? null
        : Math.max(0, ...lines.map((l) => l.supportOrder ?? 0)) + 1,
    startDate: null,
    endDate: null,
    notes: "",
  });
  const update = (
    s: typeof scope,
    role: "Responsible" | "Supporting",
    set: (l: TeamEffort) => TeamEffort,
  ) => {
    const found = lines.some((l) => lineKey(l) === s.key);
    lines = found
      ? lines.map((l) => (lineKey(l) === s.key ? set(l) : l))
      : [...lines, set(blank(s, role))];
  };
  const owner = r.values.teamId as string | null;
  const whole = num(r.values.effortHours);
  const monthly = num(r.values.recurringHoursPerMonth);
  if (owner && !lines.length && whole !== null)
    update(ownerScope(owner), "Responsible", (l) => ({ ...l, hours: whole }));
  if (
    owner &&
    mode === "ongoing" &&
    monthly !== null &&
    !lines.some((l) => l.recurringHoursPerMonth != null)
  )
    update(ownerScope(owner), "Responsible", (l) => ({
      ...l,
      recurringHoursPerMonth: monthly,
    }));
  update(scope, "Supporting", (l) =>
    mode === "impl"
      ? { ...l, hours: v ?? 0 }
      : { ...l, recurringHoursPerMonth: v },
  );
  return {
    values: r.values,
    // With no hours left, nothing else would be lost by dropping the line.
    // An explicit 0 per month is kept; a cleared box is not.
    teamEfforts: lines.filter(
      (l) =>
        lineKey(l) !== scope.key ||
        !bare(l) ||
        (mode === "impl" ? !!v : v !== null || !!l.hours),
    ),
  };
}

/** Every number a cell can edit. Columns shared by several teams list them all. */
export function targetsFor(
  row: PlanningRow,
  column: WorkKey,
  mode: Mode,
  teams: Teams,
  options: PlanningData["options"],
): Target[] {
  const lines = row.teamEfforts ?? [];
  const title = String(row.values.title);
  const what =
    mode === "impl" ? "Implementation hours" : "Ongoing hours per month";
  const owner = row.values.teamId as string | null;
  const owns = teams.keyOfResource(owner) === column;
  const field = mode === "impl" ? "effortHours" : "recurringHoursPerMonth";
  const min = mode === "impl" ? 0 : -100000;
  const summary = (): Target => ({
    key: field,
    label: `${what} for ${title}`,
    unit: "Whole initiative",
    value: num(row.values[field]),
    min,
    allowEmpty: true,
    change: (v) => (r) => ({ values: { ...r.values, [field]: v } }),
  });
  const existing = lines
    .filter((e) => teams.keyOf(e) === column)
    .map((e): Target => {
      const key = lineKey(e);
      const unit =
        laborUnitLabel(e, options.teams ?? [], options.pillars) +
        (e.role ? ` ${e.role}` : "");
      return {
        key,
        label: `${what} for ${unit} on ${title}`,
        unit,
        value: mode === "impl" ? e.hours : (e.recurringHoursPerMonth ?? null),
        min,
        allowEmpty: true,
        showZero: mode === "impl",
        change: (v) => (r) =>
          e.positionId
            ? {
                values: r.values,
                teamEfforts: (r.teamEfforts ?? []).flatMap((l) =>
                  lineKey(l) !== key
                    ? [l]
                    : mode === "ongoing"
                      ? [{ ...l, recurringHoursPerMonth: v }]
                      : v || !bare(l)
                        ? [{ ...l, hours: v ?? 0 }]
                        : [],
                ),
              }
            : withLine(
                r,
                { key, teamId: e.teamId, pillarId: e.pillarId ?? null },
                mode,
                v,
              ),
      };
    });
  // Any team in the column can take hours, including one not yet on the initiative.
  const add = (t: { id: string; label: string }): Target => ({
    key: `team:${t.id}`,
    label: `${what} for ${t.label} on ${title}`,
    unit: t.label,
    value: null,
    min,
    allowEmpty: true,
    change: (v) => (r) => withLine(r, ownerScope(t.id), mode, v),
  });
  const ownerKey = owner ? ownerScope(owner).key : null;
  const wholeImpl = !lines.length && row.values.effortHours != null;
  const wholeOngoing =
    mode === "ongoing" &&
    !lines.some((e) => e.recurringHoursPerMonth != null) &&
    row.values.recurringHoursPerMonth != null;
  // A whole estimate with no owner has no team to move to, so it stays whole.
  if (!owner && (mode === "impl" ? wholeImpl : wholeOngoing))
    return owns ? [summary()] : [];
  const inColumn = teams.teamsOf(column);
  // The whole-initiative number stays editable until team lines replace it.
  const keepSummary =
    mode === "impl"
      ? wholeImpl || (!lines.length && !inColumn.length)
      : wholeOngoing || !lines.length;
  const members = inColumn.filter(
    (t) => !(owns && keepSummary && `team:${t.id}` === ownerKey),
  );
  const list = members.map(
    (t) => existing.find((e) => e.key === `team:${t.id}`) ?? add(t),
  );
  const rest = existing.filter((e) => !list.includes(e));
  const whole = owns && keepSummary ? [summary()] : [];
  if (!list.length && !rest.length) return whole;
  if (existing.length === 1 && !whole.length && members.length < 2)
    return existing;
  return [...whole, ...list, ...rest];
}

const InitiativeRow = memo(function InitiativeRow({
  item,
  scenarioId,
  alt,
  teams,
  options,
  mode,
  team,
  peak,
  pending,
  canEdit,
  save,
}: {
  item: Estimate;
  scenarioId: string;
  alt: boolean;
  teams: Teams;
  options: PlanningData["options"];
  mode: Mode;
  team: WorkKey | null;
  peak: number;
  pending?: Pending;
  canEdit: boolean;
  save: Save;
}) {
  const id = item.row.id;
  return (
    <tr className={`i${alt ? " alt" : ""}`}>
      <td>
        <InitiativeLink
          id={id}
          scenarioId={scenarioId}
          className="tt text-left hover:underline"
        >
          {item.title}
        </InitiativeLink>
      </td>
      {teams.columns.map((c) => {
        const targets = canEdit
          ? targetsFor(item.row, c.key, mode, teams, options)
          : [];
        const single = targets.length === 1 ? targets[0] : null;
        const key = (t: Target) => `${mode}:${t.key}`;
        const current = (t: Target) =>
          pending && key(t) in pending ? pending[key(t)] : t.value;
        const v = single
          ? current(single)
          : targets.some((t) => pending && key(t) in pending)
            ? targets.reduce((sum, t) => sum + (current(t) ?? 0), 0)
            : item.cells[mode][c.key];
        const look = {
          className: v ? "v" : "v nil",
          style: {
            "--k": v
              ? `${Math.round(10 + 38 * Math.sqrt(Math.max(0, v) / peak))}%`
              : "0%",
          } as React.CSSProperties,
        };
        const commit = (t: Target) => (next: number | null) =>
          save(key(t), next, id, t.change(next));
        return (
          <td
            key={c.key}
            data-k={c.key}
            style={hue(c.key)}
            className={team && team !== c.key ? "dim" : undefined}
          >
            {single ? (
              <NumberCell
                target={single}
                value={v ?? null}
                onCommit={commit(single)}
                {...look}
              />
            ) : targets.length ? (
              <TeamHours
                name={c.name}
                title={item.title}
                total={v ?? null}
                look={look}
              >
                {(close) =>
                  targets.map((t) => (
                    <div key={t.key} className="line" style={hue(c.key)}>
                      <span>{t.unit.split(" · ").at(-1)}</span>
                      <NumberCell
                        target={t}
                        value={current(t)}
                        onCommit={commit(t)}
                        onLast={close}
                      />
                    </div>
                  ))
                }
              </TeamHours>
            ) : (
              <span {...look}>{v ? fmt(v) : "–"}</span>
            )}
          </td>
        );
      })}
      <td className="tot">{fmt(item.impl) || "–"}</td>
      <td className="tot">{fmt(item.ongoing) || "–"}</td>
    </tr>
  );
});

/** A cell shared by several teams: opens the list of every team in the group. */
function TeamHours({
  name,
  title,
  total,
  look,
  children,
}: {
  name: string;
  title: string;
  total: number | null;
  look: { className: string; style: React.CSSProperties };
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={look.className}
        style={look.style}
        aria-label={`${name}, ${fmt(total) || "no"} hours on ${title}. Edit by team`}
      >
        {total ? fmt(total) : "–"}
      </PopoverTrigger>
      <PopoverContent
        className="strategy-ui teams"
        aria-label={`${name} hours by team`}
      >
        <b>{name}</b>
        {children(() => setOpen(false))}
        <div className="sum">
          <span>Total</span>
          <span>{total ? fmt(total) : "–"}</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function NumberCell({
  target,
  value,
  onCommit,
  onLast,
  className = "",
  style,
}: {
  target: Target;
  value: number | null;
  onCommit: (v: number | null) => void;
  /** Enter in the last box of a team list. */
  onLast?: () => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { label, allowEmpty, min } = target;
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const cancelled = useRef(false);
  const editing = useRef(false);
  const typed = useRef(false);
  const parse = (raw: string) => {
    const trimmed = raw.trim().replace(/,/g, "");
    const next = trimmed === "" ? null : Number(trimmed);
    const ok =
      next === null ? allowEmpty : Number.isFinite(next) && next >= min;
    return { ok, next };
  };
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || undefined}
      title={
        invalid
          ? min < 0
            ? "Enter a number"
            : `Enter a number of at least ${min}`
          : target.unit
      }
      style={style}
      placeholder="–"
      className={`${className}${invalid ? " invalid" : ""}`}
      value={
        text ?? (value || (value === 0 && target.showZero) ? fmt(value) : "")
      }
      onFocus={(e) => {
        editing.current = true;
        typed.current = false;
        if (!invalid) setText(value === null ? "" : String(value));
        const input = e.currentTarget;
        requestAnimationFrame(() => {
          // Selecting after typing has begun would lose the first digit.
          if (document.activeElement === input && !typed.current)
            input.select();
        });
      }}
      onChange={(e) => {
        typed.current = true;
        setText(e.target.value);
        setInvalid(false);
      }}
      onBlur={() => {
        if (!editing.current) return;
        editing.current = false;
        const { ok, next } = parse(text ?? "");
        // Keep a mistake on screen rather than quietly restoring the old number.
        if (!ok && text !== null && !cancelled.current) return setInvalid(true);
        if (
          !cancelled.current &&
          text !== null &&
          ok &&
          (next || null) !== (value || null)
        )
          onCommit(next);
        cancelled.current = false;
        setText(null);
        setInvalid(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (parse(text ?? "").ok) {
            const input = e.currentTarget;
            const list = [
              ...(input.closest(".teams")?.querySelectorAll("input") ?? []),
            ];
            if (list.length) {
              const next = list[list.indexOf(input) + 1];
              if (next) return next.focus();
              input.blur();
              return onLast?.();
            }
            const below = input
              .closest("tr")
              ?.nextElementSibling?.querySelector<HTMLElement>(
                `td[data-k="${input.closest("td")?.dataset.k}"] input`,
              );
            if (below) below.focus();
            else input.blur();
          } else setInvalid(true);
        } else if (e.key === "Escape") {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}
