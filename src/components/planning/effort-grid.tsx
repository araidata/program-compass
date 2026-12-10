"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  type WorkColumn,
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
  const [pending, setPending] = useState<Pending>({});
  const [status, setStatus] = useState<{ text: string; done?: boolean } | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const [team, setTeam] = useState<WorkKey | null>(null);
  const [mode, setMode] = useState<Mode>("impl");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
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

  const toggle = useCallback(
    (id: string) =>
      setOpen((s) => {
        const next = new Set(s);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const choose = (id: string) => {
    setObjective(id);
    setSearch("");
    setOpen(new Set());
    if (grid.current) grid.current.scrollTop = 0;
  };

  const save: Save = (key, value, id, change) => {
    setPending((p) => ({ ...p, [key]: value }));
    setStatus({ text: "Saving…" });
    const settle = (text: string, done = false) => {
      setPending((p) => {
        const next = { ...p };
        delete next[key];
        return next;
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
  };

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
  const ids = unique.map((x) => x.row.id);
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
        <span className="grow" />
        <button
          type="button"
          className="btn"
          onClick={() =>
            setOpen(new Set(ids.every((id) => open.has(id)) ? [] : ids))
          }
        >
          Open or close all
        </button>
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
                    columns={teams.columns}
                    mode={mode}
                    team={team}
                    peak={peak}
                    open={open.has(x.row.id)}
                    onToggle={toggle}
                  >
                    <EffortLines
                      row={x.row}
                      options={options}
                      teams={teams}
                      pending={pending}
                      canEdit={canEdit}
                      save={save}
                    />
                  </InitiativeRow>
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

function InitiativeRow({
  item,
  alt,
  columns,
  mode,
  team,
  peak,
  open,
  onToggle,
  children,
}: {
  item: Estimate;
  alt: boolean;
  columns: WorkColumn[];
  mode: Mode;
  team: WorkKey | null;
  peak: number;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <>
      <tr className={`i${alt ? " alt" : ""}${open ? " open" : ""}`}>
        <td>
          <button
            type="button"
            className="tt"
            aria-expanded={open}
            onClick={() => onToggle(item.row.id)}
          >
            <span>{item.title}</span>
          </button>
        </td>
        {columns.map((c) => {
          const v = item.cells[mode][c.key];
          return (
            <td
              key={c.key}
              data-k={c.key}
              style={hue(c.key)}
              className={team && team !== c.key ? "dim" : undefined}
            >
              {v ? (
                <span
                  className="v"
                  style={
                    {
                      "--k": `${Math.round(10 + 38 * Math.sqrt(Math.max(0, v) / peak))}%`,
                    } as React.CSSProperties
                  }
                >
                  {fmt(v)}
                </span>
              ) : (
                <span className="nil">–</span>
              )}
            </td>
          );
        })}
        <td className="tot">{fmt(item.impl) || "–"}</td>
        <td className="tot">{fmt(item.ongoing) || "–"}</td>
      </tr>
      {open && (
        <tr className="x">
          <td colSpan={11}>{children}</td>
        </tr>
      )}
    </>
  );
}

/** Every team's hours for one initiative, editable in place. */
export function EffortLines({
  row,
  options,
  teams,
  pending,
  canEdit,
  save,
}: {
  row: PlanningRow;
  options: PlanningData["options"];
  teams: ReturnType<typeof workColumns>;
  pending: Pending;
  canEdit: boolean;
  save: Save;
}) {
  const lines = row.teamEfforts ?? [];
  const title = String(row.values.title);
  const shown = (key: string, value: number | null) =>
    key in pending ? pending[key] : value;
  const field = (name: string, label: string) => {
    const key = `${row.id}:${name}`;
    return (
      <NumberCell
        label={`${label} for ${title}`}
        value={shown(key, num(row.values[name]))}
        disabled={!canEdit}
        allowEmpty
        min={name === "effortHours" ? 0 : -100000}
        onCommit={(v) =>
          save(key, v, row.id, (r) => ({ values: { ...r.values, [name]: v } }))
        }
      />
    );
  };
  const lineField = (
    e: TeamEffort,
    name: "hours" | "recurringHoursPerMonth",
    label: string,
  ) => {
    const key = `${row.id}:line:${lineKey(e)}${name === "hours" ? "" : ":ongoing"}`;
    return (
      <NumberCell
        label={`${label} for ${laborUnitLabel(e, options.teams ?? [], options.pillars)}${e.role ? ` ${e.role}` : ""} on ${title}`}
        value={shown(key, e[name] ?? null)}
        disabled={!canEdit}
        allowEmpty={name !== "hours"}
        min={name === "hours" ? 0.01 : -100000}
        onCommit={(v) =>
          save(key, v, row.id, (r) => ({
            values: r.values,
            teamEfforts: (r.teamEfforts ?? []).map((l) =>
              lineKey(l) === lineKey(e)
                ? name === "hours"
                  ? { ...l, hours: v ?? 0 }
                  : { ...l, recurringHoursPerMonth: v }
                : l,
            ),
          }))
        }
      />
    );
  };
  const summaryOngoing = !lines.some((e) => e.recurringHoursPerMonth != null);
  const ownTeam = (options.teams ?? []).find((t) => t.id === row.values.teamId);
  const columns = lines.length + (summaryOngoing ? 1 : 0) > 1 ? 2 : 1;
  const heading = (
    <div className="line h">
      <span>Team</span>
      <span>Implement</span>
      <span>Per month</span>
    </div>
  );
  const name = (label: string, role: string) => {
    const parts = label.split(" · ");
    return (
      <span>
        {parts.at(-1)}
        <small>
          {[parts.slice(0, -1).join(" · "), role].filter(Boolean).join(", ")}
        </small>
      </span>
    );
  };
  return (
    <div className="lines">
      {heading}
      {columns === 2 && heading}
      {lines.map((e) => (
        <div key={lineKey(e)} className="line" style={hue(teams.keyOf(e))}>
          {name(
            laborUnitLabel(e, options.teams ?? [], options.pillars),
            e.role,
          )}
          {lineField(e, "hours", "Implementation hours")}
          {lineField(e, "recurringHoursPerMonth", "Ongoing hours per month")}
        </div>
      ))}
      {summaryOngoing && (
        <div
          className="line"
          style={hue(teams.keyOfResource(row.values.teamId as string))}
        >
          {name(ownTeam?.label ?? "No owning team", "Whole initiative")}
          {lines.length ? (
            <span />
          ) : (
            field("effortHours", "Implementation hours")
          )}
          {field("recurringHoursPerMonth", "Ongoing hours per month")}
        </div>
      )}
    </div>
  );
}

function NumberCell({
  value,
  onCommit,
  label,
  disabled,
  allowEmpty = false,
  min,
}: {
  value: number | null;
  onCommit: (v: number | null) => void;
  label: string;
  disabled: boolean;
  allowEmpty?: boolean;
  min: number;
}) {
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const cancelled = useRef(false);
  const editing = useRef(false);
  if (disabled) return <span className="r">{fmt(value) || "–"}</span>;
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
      title={invalid ? `Enter a number of at least ${min}` : undefined}
      placeholder="–"
      className={invalid ? "invalid" : undefined}
      value={text ?? fmt(value)}
      onFocus={(e) => {
        editing.current = true;
        setText(value === null ? "" : String(value));
        const input = e.currentTarget;
        requestAnimationFrame(() => {
          if (document.activeElement === input) input.select();
        });
      }}
      onChange={(e) => {
        setText(e.target.value);
        setInvalid(false);
      }}
      onBlur={() => {
        if (!editing.current) return;
        editing.current = false;
        const { ok, next } = parse(text ?? "");
        if (!cancelled.current && text !== null && ok && next !== value)
          onCommit(next);
        cancelled.current = false;
        setText(null);
        setInvalid(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (parse(text ?? "").ok) e.currentTarget.blur();
          else setInvalid(true);
        } else if (e.key === "Escape") {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}
