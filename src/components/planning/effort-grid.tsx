"use client";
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
}: {
  initial: PlanningData;
  canEdit: boolean;
  initialObjective?: string | null;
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
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "title",
    dir: 1,
  });
  const grid = useRef<HTMLDivElement>(null);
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

  const groups = useMemo(() => {
    const list = options.objectives
      .map((o) => ({
        id: o.id,
        title: o.label,
        targetPeriod: o.targetPeriod,
        priority: o.priority,
        active: o.active !== false,
        items: estimates.filter((x) => x.objectiveIds.includes(o.id)),
      }))
      .filter((o) => o.active || o.items.length)
      .sort(byTarget);
    const listed = new Set(list.map((o) => o.id));
    const loose = estimates.filter(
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
  }, [options.objectives, estimates]);

  const [objective, setObjective] = useState<string>(
    () =>
      groups.find((g) => g.id === initialObjective)?.id ??
      groups.find((g) => g.items.length)?.id ??
      "",
  );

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
  const programme = byColumn(estimates, mode);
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
      <div className="work">
        <nav className="pane rl" aria-label="Objectives">
          <RailItem
            all
            current={!objective}
            title="All objectives"
            detail={`${estimates.length} initiative${estimates.length === 1 ? "" : "s"}`}
            hours={total(estimates, "impl")}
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
                    {estimates.length
                      ? "No initiatives match. Clear the search or team filter, or choose another objective."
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

/** Every number a cell can edit. Columns shared by several teams list them all. */
function targetsFor(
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
  const owns = teams.keyOfResource(row.values.teamId as string) === column;
  const field = mode === "impl" ? "effortHours" : "recurringHoursPerMonth";
  const summary = (): Target => ({
    key: field,
    label: `${what} for ${title}`,
    unit: "Whole initiative",
    value: num(row.values[field]),
    min: mode === "impl" ? 0 : -100000,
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
        min: mode === "impl" ? 0 : -100000,
        allowEmpty: true,
        showZero: mode === "impl",
        change: (v) => (r) => ({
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
        }),
      };
    });
  if (mode === "ongoing") {
    const byTeam = lines.some((e) => e.recurringHoursPerMonth != null);
    const whole =
      owns &&
      !byTeam &&
      (!lines.length || row.values.recurringHoursPerMonth != null);
    return whole ? [...existing, summary()] : existing;
  }
  if (!lines.length && row.values.effortHours != null)
    return owns ? [summary()] : [];
  const members = teams.teamsOf(column);
  if (!lines.length && owns && !members.length) return [summary()];
  if (existing.length === 1 && members.length < 2) return existing;
  // Teams keep their place in the list whether or not they have hours yet.
  const list = members.map(
    (t): Target =>
      existing.find((e) => e.key === `team:${t.id}`) ?? {
        key: `team:${t.id}`,
        label: `${what} for ${t.label} on ${title}`,
        unit: t.label,
        value: null,
        min: 0,
        allowEmpty: true,
        change: (v) => (r) => ({
          values: r.values,
          teamEfforts: v
            ? [
                ...(r.teamEfforts ?? []).filter(
                  (l) => lineKey(l) !== `team:${t.id}`,
                ),
                {
                  teamId: t.id,
                  pillarId: null,
                  positionId: null,
                  role: "",
                  hours: v,
                  recurringHoursPerMonth: null,
                  contributionRole: "Supporting",
                  supportOrder:
                    Math.max(
                      0,
                      ...(r.teamEfforts ?? []).map((l) => l.supportOrder ?? 0),
                    ) + 1,
                  startDate: null,
                  endDate: null,
                  notes: "",
                },
              ]
            : (r.teamEfforts ?? []),
        }),
      },
  );
  return [...list, ...existing.filter((e) => !list.includes(e))];
}

const InitiativeRow = memo(function InitiativeRow({
  item,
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
        <span className="tt">{item.title}</span>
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
              <span
                {...look}
                title={
                  canEdit && mode === "ongoing"
                    ? "Enter implementation hours for this team first"
                    : undefined
                }
              >
                {v ? fmt(v) : "–"}
              </span>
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
