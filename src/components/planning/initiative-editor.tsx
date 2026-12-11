"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { MultiSelect } from "@/components/ui/multi-select";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  dependencyCycle,
  teamEffortsInput,
  type CapabilityOutcome,
  type FieldValue,
  type PlanningData,
  type TeamEffort,
} from "@/lib/domain/planning";
import { DeleteRecordButton } from "./delete-record-button";
import { DependencyChain } from "./dependency-chain";
import type { InitiativeSection } from "./improvement-focus";
import { InitiativeTeams } from "./initiative-teams";
import { planningFields } from "./planning-fields";
import {
  RecordField,
  saveRecord,
  type FieldSpec,
  type RecordDraft,
} from "./record-editor";
import { monthYear, type RoadmapItem } from "./roadmap-model";

const sections: {
  id: InitiativeSection;
  label: string;
  hint: string;
  keys: string[];
}[] = [
  {
    id: "basics",
    label: "Basics",
    hint: "What this is and why it matters.",
    keys: ["title", "status", "teamId", "outcomes", "description", "deferral"],
  },
  {
    id: "schedule",
    label: "Schedule",
    hint: "Your intended dates. The forecast is calculated from teams and dependencies.",
    keys: ["startDate", "endDate", "targetPeriod"],
  },
  {
    id: "teams",
    label: "Teams and effort",
    hint: "Who does the work, and what it takes to keep it running afterwards.",
    keys: ["effortHours", "recurringHoursPerMonth"],
  },
  {
    id: "dependencies",
    label: "Dependencies",
    hint: "Initiatives that must finish before this one can start.",
    keys: ["dependencyIds"],
  },
  {
    id: "costs",
    label: "Costs",
    hint: "Only costs not already recorded on linked technology or positions.",
    keys: ["oneTimeCost", "recurringCost", "currency"],
  },
  {
    id: "links",
    label: "Links",
    hint: "What this supports and what it needs.",
    keys: ["capabilityIds", "issueIds", "technologyIds", "positionIds"],
  },
];
const placed = new Set(sections.flatMap((s) => s.keys));
const thirds = [
  "startDate",
  "endDate",
  "targetPeriod",
  "oneTimeCost",
  "recurringCost",
  "currency",
];
const span = (key: string) =>
  key === "title" || key === "deferral"
    ? "col-span-6"
    : thirds.includes(key)
      ? "col-span-2"
      : "col-span-3";
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function InitiativeEditor({
  draft,
  efforts,
  section,
  data,
  items,
  readOnly,
  leaving,
  onState,
  onKeep,
  onDiscard,
  onCancel,
  onSaved,
  onDeleted,
}: {
  draft: RecordDraft;
  efforts: TeamEffort[];
  section?: InitiativeSection;
  data: PlanningData;
  items: RoadmapItem[];
  readOnly: boolean;
  /** The user tried to leave with unsaved changes. */
  leaving: boolean;
  onState: (state: { dirty: boolean; busy: boolean }) => void;
  onKeep: () => void;
  onDiscard: () => void;
  onCancel: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const prefix = useId();
  const [values, setValues] = useState(draft.values);
  // Kept from when editing began: a background refresh must not look like an edit.
  const [initialEfforts] = useState(efforts);
  const [teamEfforts, setTeamEfforts] = useState(efforts);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState<InitiativeSection>(section ?? "basics");
  const scroller = useRef<HTMLDivElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const busy = saving || deleting;
  const disabled = readOnly || busy;

  const set = (key: string, value: FieldValue) =>
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(key === "capabilityIds"
        ? {
            capabilityOutcomes:
              (v.capabilityOutcomes as CapabilityOutcome[] | undefined)?.filter(
                (o) => (value as string[]).includes(o.capabilityId),
              ) ?? [],
            enhancementCapabilityIds: (
              (v.enhancementCapabilityIds as string[]) ?? []
            ).filter((id) => (value as string[]).includes(id)),
          }
        : {}),
    }));

  const fields = planningFields("initiative", data)
    .map((f) => (f.labelFor ? { ...f, label: f.labelFor(values) } : f))
    .filter(
      (f) =>
        (!f.visible || f.visible(values)) &&
        f.key !== "dependencyIds" &&
        !(f.key === "effortHours" && teamEfforts.length) &&
        !(
          f.key === "recurringHoursPerMonth" &&
          teamEfforts.some((e) => e.recurringHoursPerMonth != null)
        ),
    );
  const changed = new Set(
    Object.keys({ ...draft.values, ...values }).filter(
      (k) => !same(values[k], draft.values[k]),
    ),
  );
  const teamsChanged = !same(teamEfforts, initialEfforts);
  const edited = sections.filter(
    (s) =>
      s.keys.some((k) => changed.has(k)) ||
      (s.id === "teams" && teamsChanged) ||
      // Status also writes the stored investment decision.
      (s.id === "basics" && changed.has("investmentState")),
  );
  const dirty = changed.size > 0 || teamsChanged;
  const parsed = teamsChanged ? teamEffortsInput.safeParse(teamEfforts) : null;
  const teamProblem = !teamsChanged
    ? null
    : teamEfforts.some((e) => !e.teamId && !e.pillarId)
      ? "Choose a team for each row, or remove it."
      : teamEfforts.some(
            (e) =>
              !(e.hours > 0) &&
              // A team already saved with 0 hours (lead or monthly only) is fine.
              !initialEfforts.some(
                (p) =>
                  p.hours === 0 &&
                  p.teamId === e.teamId &&
                  (p.positionId ?? null) === (e.positionId ?? null),
              ),
          )
        ? "Enter delivery hours for each team."
        : parsed && !parsed.success
          ? [...new Set(parsed.error.issues.map((i) => i.message))].join(". ")
          : null;

  useEffect(() => {
    onState({ dirty, busy });
  });
  useEffect(() => {
    if (leaving) keep.current?.focus();
  }, [leaving]);
  const element = (id: InitiativeSection) =>
    scroller.current?.querySelector<HTMLElement>(`[data-section="${id}"]`);
  function jump(id: InitiativeSection) {
    const box = scroller.current;
    const target = element(id);
    if (!box || !target) return;
    box.scrollTop +=
      target.getBoundingClientRect().top - box.getBoundingClientRect().top - 20;
    setActive(id);
    target.querySelector("h3")?.focus({ preventScroll: true });
  }
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const box = scroller.current;
    const target = section && element(section);
    if (!box || !target) return;
    box.scrollTop =
      target.getBoundingClientRect().top - box.getBoundingClientRect().top - 20;
    target.querySelector("h3")?.focus({ preventScroll: true });
  });
  async function save() {
    setSaving(true);
    setError("");
    try {
      await saveRecord("/api/planning", draft, values, {
        teamEfforts: parsed?.success ? parsed.data : teamEfforts,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  const dependencies = (values.dependencyIds as string[] | undefined) ?? [];
  const initiatives = data.rows.filter((r) => r.kind === "initiative");
  const graph = initiatives.map((r) => ({
    id: r.id,
    dependencies: (r.values.dependencyIds as string[] | undefined) ?? [],
  }));
  const prerequisites = initiatives
    .filter((r) => r.id !== draft.id)
    .map((r) => {
      const loop = !!draft.id && dependencyCycle(graph, draft.id, [r.id]);
      const end = items.find((i) => i.row.id === r.id)?.end;
      return {
        id: r.id,
        label: String(r.values.title),
        hint: loop
          ? "Already waits on this one"
          : r.values.status === "completed"
            ? "Completed"
            : end
              ? `Finishes ${monthYear(end)}`
              : "Not scheduled",
        disabled: loop,
      };
    })
    .sort((a, b) => Number(a.disabled) - Number(b.disabled));
  const field = (f: FieldSpec) => (
    <div key={f.key} className={cn("min-w-0", span(f.key))}>
      <RecordField
        f={f}
        kind="initiative"
        values={values}
        set={set}
        setValues={setValues}
        disabled={disabled}
        helpId={f.help ? `${prefix}-${f.key}` : undefined}
      />
    </div>
  );
  const names = edited.map((s) => s.label.toLowerCase()).join(", ");
  return (
    <>
      <header className="border-b py-4 pr-14 pl-7">
        <SheetTitle className="text-title font-semibold">
          {draft.id ? "Edit initiative" : "Add initiative"}
        </SheetTitle>
        <SheetDescription className="truncate text-dense text-muted-foreground">
          {String(values.title || "New initiative")}
        </SheetDescription>
      </header>
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!teamProblem) void save();
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "s") {
            e.preventDefault();
            if (dirty && !disabled && !leaving) e.currentTarget.requestSubmit();
          }
        }}
      >
        <div
          ref={scroller}
          className="grid min-h-0 flex-1 grid-cols-[12rem_minmax(0,1fr)] overflow-y-auto"
          onScroll={(e) => {
            const top = e.currentTarget.getBoundingClientRect().top + 72;
            const at = sections.filter(
              (s) =>
                (element(s.id)?.getBoundingClientRect().top ?? Infinity) <= top,
            );
            setActive(at.at(-1)?.id ?? "basics");
          }}
        >
          <nav
            aria-label="Initiative sections"
            className="sticky top-0 self-start py-5 pr-4 pl-4"
          >
            {sections.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-current={active === s.id ? "true" : undefined}
                className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-left text-dense text-muted-foreground hover:bg-hover aria-[current]:bg-accent aria-[current]:font-semibold aria-[current]:text-accent-foreground"
                onClick={() => jump(s.id)}
              >
                {s.label}
                {edited.includes(s) && (
                  <span className="text-meta font-medium text-caution">
                    Edited
                  </span>
                )}
              </button>
            ))}
          </nav>
          <fieldset
            disabled={disabled}
            className="max-w-[60rem] min-w-0 border-l border-hairline px-7 pt-5 pb-[35vh]"
          >
            {sections.map((s) => (
              <section
                key={s.id}
                data-section={s.id}
                aria-labelledby={`${prefix}-${s.id}`}
                className="border-hairline not-first:mt-7 not-first:border-t not-first:pt-5"
              >
                <h3
                  id={`${prefix}-${s.id}`}
                  tabIndex={-1}
                  className="text-section font-semibold outline-none"
                >
                  {s.label}
                </h3>
                <p className="mb-3 text-dense text-muted-foreground">
                  {s.hint}
                </p>
                {s.id === "teams" && (
                  <InitiativeTeams
                    value={teamEfforts}
                    onChange={setTeamEfforts}
                    teams={data.options.teams ?? []}
                    pillars={data.options.pillars ?? []}
                    positions={data.options.positions}
                  />
                )}
                {s.id === "dependencies" && (
                  <div className="space-y-3">
                    <DependencyChain
                      id={draft.id}
                      title={String(values.title || "New initiative")}
                      dependencyIds={dependencies}
                      rows={data.rows}
                      items={items}
                      onRemove={
                        disabled
                          ? undefined
                          : (id) =>
                              set(
                                "dependencyIds",
                                dependencies.filter((d) => d !== id),
                              )
                      }
                    />
                    <MultiSelect
                      label="Prerequisite initiatives"
                      placeholder="Search to add a prerequisite"
                      hideSelected
                      options={prerequisites}
                      value={dependencies}
                      onChange={(next) => set("dependencyIds", next)}
                      disabled={disabled}
                    />
                    {changed.has("dependencyIds") && (
                      <p
                        role="status"
                        className="text-dense text-muted-foreground"
                      >
                        Forecast dates update after you save.
                      </p>
                    )}
                  </div>
                )}
                <div
                  className={cn(
                    "grid grid-cols-6 gap-x-4 gap-y-4",
                    s.id === "teams" && "mt-4",
                  )}
                >
                  {s.keys.flatMap((key) => {
                    const f = fields.find((x) => x.key === key);
                    return f ? [field(f)] : [];
                  })}
                  {s.id === "basics" &&
                    fields.filter((f) => !placed.has(f.key)).map(field)}
                </div>
              </section>
            ))}
          </fieldset>
        </div>
        <footer className="flex items-center gap-3 border-t bg-popover px-7 py-3">
          {leaving ? (
            <>
              <p role="alert" className="ml-auto text-dense text-caution">
                Discard your changes{names ? ` to ${names}` : ""}?
              </p>
              <Button
                ref={keep}
                type="button"
                variant="outline"
                onClick={onKeep}
              >
                Keep editing
              </Button>
              <Button type="button" variant="destructive" onClick={onDiscard}>
                Discard changes
              </Button>
            </>
          ) : (
            <>
              {!readOnly && draft.id && (
                <div className="flex-1">
                  <DeleteRecordButton
                    url={`/api/planning/${draft.id}`}
                    body={{ kind: "initiative", revision: draft.revision }}
                    label="initiative"
                    warning="Its scenario inclusions and cost lines are deleted too."
                    disabled={busy}
                    onBusy={setDeleting}
                    onError={setError}
                    onDeleted={onDeleted}
                  />
                </div>
              )}
              <div className="ml-auto flex items-center gap-3 text-dense">
                {error || teamProblem ? (
                  <p
                    role="alert"
                    className={cn(
                      "max-w-96",
                      error ? "text-critical" : "text-caution",
                    )}
                  >
                    {error || teamProblem}
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    {dirty ? `Unsaved: ${names}` : "No changes yet"}
                  </p>
                )}
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={onCancel}
                >
                  {readOnly ? "Close" : "Cancel"}
                </Button>
                {!readOnly && (
                  <Button
                    type="submit"
                    disabled={busy || !dirty || !!teamProblem}
                  >
                    {saving ? "Saving…" : draft.id ? "Save changes" : "Create"}
                  </Button>
                )}
              </div>
            </>
          )}
        </footer>
      </form>
    </>
  );
}
