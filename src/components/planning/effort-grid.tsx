"use client";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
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
import { cn } from "@/lib/utils";

type SortKey = "title" | "team" | "timing" | "impl" | "ongoing";
const num = (v: FieldValue | undefined) => (typeof v === "number" ? v : null);
const fmt = (v: number | null) =>
  v === null ? "" : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
const lineKey = (e: TeamEffort) =>
  e.positionId ?? (e.pillarId ? `pillar:${e.pillarId}` : `team:${e.teamId}`);

/** Spreadsheet-style review of initiative effort; saves through the shared planning API. */
export function EffortGrid({
  initial,
  canEdit,
}: {
  initial: PlanningData;
  canEdit: boolean;
}) {
  const [data, setData] = useState(initial);
  const dataRef = useRef(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [pending, setPending] = useState<Record<string, number | null>>({});
  const [status, setStatus] = useState("");
  const [objective, setObjective] = useState("");
  const [team, setTeam] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "title",
    dir: 1,
  });
  const teams = data.options.teams ?? [];
  const pillars = data.options.pillars ?? [];
  const objectives = data.options.objectives;
  const teamLabel = (id: FieldValue | undefined) =>
    teams.find((t) => t.id === id)?.label ?? "";

  const rows = (() => {
    const list = data.rows
      .filter((r) => r.kind === "initiative")
      .map((r) => {
        const lines = r.teamEfforts ?? [];
        const ownTeam = r.values.teamId as string | null;
        const hasRecurring =
          lines.some((e) => e.recurringHoursPerMonth != null) ||
          num(r.values.recurringHoursPerMonth) !== null;
        const recurring = hasRecurring
          ? improvementOperations({
              teamId: r.values.teamId as string | null,
              recurringHoursPerMonth: num(r.values.recurringHoursPerMonth),
              teamEfforts: lines,
            }).reduce((sum, line) => sum + line.hours, 0)
          : null;
        const impl = lines.length
          ? lines.reduce((s, e) => s + e.hours, 0)
          : num(r.values.effortHours);
        const shown = team ? lines.filter((e) => e.teamId === team) : lines;
        return {
          row: r,
          lines: shown,
          hasLines: lines.length > 0,
          lineOngoing: lines.some((e) => e.recurringHoursPerMonth != null),
          impl,
          recurring,
          scopedImpl: !team
            ? (impl ?? 0)
            : lines.length
              ? shown.reduce((s, e) => s + e.hours, 0)
              : ownTeam === team
                ? (impl ?? 0)
                : 0,
          scopedOngoing: !team
            ? (recurring ?? 0)
            : lines.some((e) => e.recurringHoursPerMonth != null)
              ? shown.reduce((s, e) => s + (e.recurringHoursPerMonth ?? 0), 0)
              : ownTeam === team
                ? (recurring ?? 0)
                : 0,
          timing:
            String(r.values.startDate ?? "") ||
            String(r.values.targetPeriod ?? ""),
        };
      })
      .filter(
        (x) =>
          (!objective ||
            ((x.row.values.objectiveIds as string[]) ?? []).includes(
              objective,
            )) &&
          (!team || x.row.values.teamId === team || x.lines.length > 0),
      );
    const value = (x: (typeof list)[number]) =>
      sort.key === "title"
        ? String(x.row.values.title).toLowerCase()
        : sort.key === "team"
          ? teamLabel(x.row.values.teamId).toLowerCase() || "￿"
          : sort.key === "timing"
            ? x.timing || "￿"
            : sort.key === "impl"
              ? (x.impl ?? -Infinity)
              : (x.recurring ?? -Infinity);
    return list.sort((a, b) => {
      const [va, vb] = [value(a), value(b)];
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });
  })();
  const totals = rows.reduce(
    (t, x) => ({
      impl: t.impl + x.scopedImpl,
      ongoing: t.ongoing + x.scopedOngoing,
    }),
    { impl: 0, ongoing: 0 },
  );

  function save(
    key: string,
    shown: number | null,
    id: string,
    change: (row: PlanningRow) => {
      values: Record<string, FieldValue>;
      teamEfforts?: TeamEffort[];
    },
  ) {
    setPending((p) => ({ ...p, [key]: shown }));
    setStatus("Saving…");
    const settle = (message: string) => {
      setPending((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
      setStatus(message);
    };
    queue.current = queue.current.then(async () => {
      let saved = false;
      try {
        const row = dataRef.current.rows.find((r) => r.id === id);
        if (!row) return settle("Improvement no longer exists. Reload.");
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
        const fresh = await fetch("/api/planning", { cache: "no-store" });
        const result = await fresh.json();
        if (!fresh.ok) throw new Error();
        dataRef.current = result.data;
        setData(result.data);
        settle(`Saved ${String(row.values.title)}`);
      } catch {
        settle(
          saved
            ? "Saved. Reload to refresh the grid."
            : "Unable to save. Reload and retry.",
        );
      }
    });
  }
  const editField = (r: PlanningRow, field: string, label: string) => {
    const key = `${r.id}:${field}`;
    const current = key in pending ? pending[key] : num(r.values[field]);
    return (
      <NumberCell
        label={`${label} for ${String(r.values.title)}`}
        value={current}
        disabled={!canEdit}
        allowEmpty
        min={field === "effortHours" ? 0 : -100000}
        onCommit={(v) =>
          save(key, v, r.id, (row) => ({
            values: { ...row.values, [field]: v },
          }))
        }
      />
    );
  };
  const header = (key: SortKey, label: string, right = false) => (
    <Th
      align={right ? "right" : "left"}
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
        className={cn(
          "inline-flex items-center gap-1 hover:text-foreground",
          sort.key === key && "text-foreground",
        )}
        onClick={() =>
          setSort((s) => ({
            key,
            dir: s.key === key ? (s.dir === 1 ? -1 : 1) : right ? -1 : 1,
          }))
        }
      >
        {label}
        {sort.key === key &&
          (sort.dir === 1 ? (
            <ArrowUp className="size-3" aria-hidden />
          ) : (
            <ArrowDown className="size-3" aria-hidden />
          ))}
      </button>
    </Th>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-meta text-muted-foreground">
          Objective
          <select
            className="form-input mt-1 block h-8 w-64 text-dense text-foreground"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
          >
            <option value="">All objectives</option>
            {objectives
              .filter((o) => o.active !== false || o.id === objective)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
          </select>
        </label>
        <label className="text-meta text-muted-foreground">
          Team
          <select
            className="form-input mt-1 block h-8 w-56 text-dense text-foreground"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="">All teams</option>
            {teams
              .filter((t) => t.active || t.id === team)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
          </select>
        </label>
        <p
          className="ml-auto text-meta text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          {status ||
            `${rows.length} improvement${rows.length === 1 ? "" : "s"}${canEdit ? " · Select a value to edit; Enter saves, Esc cancels" : ""}`}
        </p>
      </div>
      <DataTable
        caption="Improvement effort estimates"
        tableClassName="table-fixed"
        minWidth={1080}
      >
        <colgroup>
          <col className="w-[28%]" />
          <col className="w-[20%]" />
          <col className="w-[22%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
          <col className="w-[10%]" />
        </colgroup>
        <thead className="sticky top-0 z-10">
          <tr>
            {header("title", "Improvement")}
            <Th>Objectives</Th>
            {header("team", "Team / role")}
            {header("timing", "Timing")}
            {header("impl", "Implementation h", true)}
            {header("ongoing", "Ongoing h/mo", true)}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <EmptyRow
              colSpan={6}
              title="No improvements match"
              description="Change the objective or team filter."
            />
          )}
          {rows.map((x) => {
            const r = x.row;
            const linked = objectives.filter((o) =>
              ((r.values.objectiveIds as string[]) ?? []).includes(o.id),
            );
            return [
              <Tr key={r.id}>
                <Td className="font-medium break-words">
                  {String(r.values.title)}
                </Td>
                <Td
                  className="truncate text-muted-foreground"
                  title={linked.map((o) => o.label).join(", ")}
                >
                  {linked.length ? linked.map((o) => o.label).join(", ") : "—"}
                </Td>
                <Td className="truncate">
                  {teamLabel(r.values.teamId) || (
                    <span className="text-muted-foreground">
                      No owning team
                    </span>
                  )}
                </Td>
                <Td className="text-muted-foreground">
                  {x.timing ? x.timing.slice(0, 10) : "Unscheduled"}
                </Td>
                <Td align="right" className="py-1">
                  {x.hasLines ? (
                    <span
                      className="inline-block px-2 py-1 font-medium"
                      title="Sum of team lines"
                    >
                      {fmt(x.impl)}
                    </span>
                  ) : (
                    editField(r, "effortHours", "Implementation hours")
                  )}
                </Td>
                <Td align="right" className="py-1">
                  {x.lineOngoing ? (
                    <span
                      className="inline-block px-2 py-1 font-medium"
                      title="Sum of team lines"
                    >
                      {fmt(x.recurring)}
                    </span>
                  ) : (
                    editField(
                      r,
                      "recurringHoursPerMonth",
                      "Ongoing hours per month",
                    )
                  )}
                </Td>
              </Tr>,
              ...x.lines.map((e) => {
                const key = `${r.id}:line:${lineKey(e)}`;
                return (
                  <Tr key={key} className="text-muted-foreground">
                    <Td />
                    <Td
                      colSpan={2}
                      className="truncate pl-6"
                      title={`${laborUnitLabel(e, teams, pillars)}${e.role ? ` · ${e.role}` : ""}`}
                    >
                      <span className="text-foreground">
                        {laborUnitLabel(e, teams, pillars)}
                      </span>
                      {e.role && <span> · {e.role}</span>}
                    </Td>
                    <Td>{e.startDate ? e.startDate : ""}</Td>
                    <Td align="right" className="py-1">
                      <NumberCell
                        label={`Implementation hours for ${laborUnitLabel(e, teams, pillars)}${e.role ? ` ${e.role}` : ""} on ${String(r.values.title)}`}
                        value={key in pending ? pending[key] : e.hours}
                        disabled={!canEdit}
                        min={0.01}
                        onCommit={(v) =>
                          save(key, v, r.id, (row) => ({
                            values: row.values,
                            teamEfforts: (row.teamEfforts ?? []).map((l) =>
                              lineKey(l) === lineKey(e)
                                ? { ...l, hours: v ?? 0 }
                                : l,
                            ),
                          }))
                        }
                      />
                    </Td>
                    <Td align="right" className="py-1">
                      <NumberCell
                        label={`Ongoing hours per month for ${laborUnitLabel(e, teams, pillars)}${e.role ? ` ${e.role}` : ""} on ${String(r.values.title)}`}
                        value={
                          `${key}:ongoing` in pending
                            ? pending[`${key}:ongoing`]
                            : (e.recurringHoursPerMonth ?? null)
                        }
                        disabled={!canEdit}
                        allowEmpty
                        min={-100000}
                        onCommit={(v) =>
                          save(`${key}:ongoing`, v, r.id, (row) => ({
                            values: row.values,
                            teamEfforts: (row.teamEfforts ?? []).map((l) =>
                              lineKey(l) === lineKey(e)
                                ? { ...l, recurringHoursPerMonth: v }
                                : l,
                            ),
                          }))
                        }
                      />
                    </Td>
                  </Tr>
                );
              }),
            ];
          })}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr className="bg-muted/40 font-semibold">
              <td className="border-t px-3 py-2 pl-4" colSpan={4}>
                Total{team ? ` · ${teamLabel(team)}` : ""}
                {objective
                  ? ` · ${objectives.find((o) => o.id === objective)?.label ?? ""}`
                  : ""}
              </td>
              <td className="border-t px-3 py-2 text-right">
                {fmt(totals.impl)} h
              </td>
              <td className="border-t px-3 py-2 pr-4 text-right">
                {fmt(totals.ongoing)} h
              </td>
            </tr>
          </tfoot>
        )}
      </DataTable>
      <p className="text-meta text-muted-foreground">
        Team line hours replace an improvement&apos;s summary estimates and are
        summed into it. Once any team line has ongoing hours, the
        improvement&apos;s ongoing total follows its lines. Add or remove team
        lines from the Roadmap.
      </p>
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
  if (disabled)
    return <span className="inline-block px-2 py-1">{fmt(value) || "—"}</span>;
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
      placeholder="—"
      className={cn(
        "h-7 w-full rounded border border-transparent bg-transparent px-2 text-right tabular text-foreground transition-colors hover:border-input focus:border-ring focus:bg-background focus:outline-none",
        invalid && "border-critical focus:border-critical",
      )}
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
