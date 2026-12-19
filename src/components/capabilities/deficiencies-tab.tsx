"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { deficiencyCoverage } from "@/lib/domain/context";
import { Fragment, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMethods } from "@/components/planning/method-provider";
import { cn } from "@/lib/utils";
import {
  deficiencyRisks,
  deficiencyStatusLabels,
  deficiencyStatuses,
  parsePastedRows,
  parsePeriod,
} from "@/lib/domain/improvements";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { CellInput, CellSelect, TextBlock } from "./planning-cells";
import { LinkSearch, type LinkChoice } from "@/components/strategy/link-editor";
import {
  ids,
  rowsOf,
  type CapabilityPlanning,
} from "./use-capability-planning";

const statusOptions = deficiencyStatuses.map((s) => ({
  value: s,
  label: deficiencyStatusLabels[s],
}));
const riskOptions = deficiencyRisks.map((r) => ({
  value: r,
  label: r === "Not Assessed" ? "—" : r,
}));
const riskTone: Record<string, string> = {
  Critical: "text-critical font-medium",
  High: "text-caution font-medium",
};
const closed = new Set(["resolved", "deferred"]);

export function newDeficiency(capabilityId: string, title: string) {
  return {
    title,
    description: "",
    source: "Domain assessment",
    consequence: "",
    ownerId: null,
    openedDate: null,
    dueDate: null,
    status: "open",
    risk: "Not Assessed",
    capabilityIds: [capabilityId],
    initiativeIds: [],
    objectiveIds: [],
  };
}

/** New improvement inheriting the capability's team, priority and target. */
export function newImprovement(
  item: CapabilityView,
  title: string,
  extra: Record<string, unknown> = {},
  fiscalStartMonth = 1,
) {
  return {
    title,
    description: "",
    justification: "",
    outcomes: "",
    deferral: "",
    ownerId: null,
    investmentState: "proposed",
    status: "proposed",
    priority: null,
    startDate: null,
    endDate: null,
    effortHours: null,
    oneTimeCost: null,
    recurringCost: null,
    currency: "USD",
    teamId: null,
    targetPeriod:
      item.targetPeriod ??
      (item.targetDate
        ? (parsePeriod(item.targetDate, fiscalStartMonth)?.label ?? null)
        : null),
    recurringHoursPerMonth: null,
    capabilityIds: [item.id],
    enhancementCapabilityIds: [],
    issueIds: [],
    objectiveIds: [],
    positionIds: [],
    technologyIds: [],
    dependencyIds: [],
    ...extra,
  };
}

/**
 * Deficiencies of one capability: a single description, risk and status.
 * Whether a deficiency is planned is derived from its linked improvements.
 */
export function DeficienciesTab({
  item,
  planning,
  canEdit,
  onOpenImprovement,
}: {
  item: CapabilityView;
  planning: CapabilityPlanning;
  canEdit: boolean;
  onOpenImprovement: (id: string) => void;
}) {
  const { data } = planning;
  const fiscalStartMonth = useMethods().values.fiscalStartMonth;
  const editable = canEdit && !planning.readOnly && data != null;
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [linking, setLinking] = useState<string | null>(null);
  const [onlyUnplanned, setOnlyUnplanned] = useState(false);
  const all = rowsOf(data, "issue", item.id).sort(
    (a, b) =>
      Number(closed.has(String(a.values.status))) -
        Number(closed.has(String(b.values.status))) ||
      String(a.values.title).localeCompare(String(b.values.title)),
  );
  const improvements = rowsOf(data, "initiative");
  const capabilityImprovements = rowsOf(data, "initiative", item.id);
  const title = (id: string) =>
    String(improvements.find((r) => r.id === id)?.values.title ?? "Unknown");
  // The domain's own initiatives, offered as one-click "Addressed by" choices.
  const suggested = capabilityImprovements.filter(
    (r) => r.values.status !== "cancelled",
  );
  const positions = data?.options.positions ?? [];
  const owners = ownerChoices(positions, suggested);
  const unplanned = all.filter(
    (r) => deficiencyCoverage(r, data?.rows ?? []) === "Unaddressed",
  );
  const rows = onlyUnplanned ? unplanned : all;

  function addFrom(text: string) {
    const lines = parsePastedRows(text);
    if (!lines.length) return;
    planning.batch(async ({ send }) => {
      for (const cells of lines) {
        const value = newDeficiency(item.id, cells[0].slice(0, 150));
        const risk = deficiencyRisks.find(
          (r) => r.toLowerCase() === (cells[1] ?? "").toLowerCase(),
        );
        if (risk) value.risk = risk;
        await send("/api/planning", "POST", { kind: "issue", values: value });
      }
    });
    setDraft("");
  }
  function toggle(rowId: string, improvementId: string) {
    const current = ids(all.find((r) => r.id === rowId)?.values.initiativeIds);
    planning.update("issue", rowId, {
      initiativeIds: current.includes(improvementId)
        ? current.filter((x) => x !== improvementId)
        : [...current, improvementId],
    });
    setLinking(null);
  }
  async function createImprovement(rowId: string) {
    const row = all.find((r) => r.id === rowId)!;
    const result = await planning.create(
      "initiative",
      newImprovement(
        item,
        String(row.values.title).slice(0, 150),
        { issueIds: [rowId] },
        fiscalStartMonth,
      ),
    );
    if (result?.id) onOpenImprovement(result.id);
  }

  if (!data)
    return (
      <p className="px-6 py-6 text-dense text-muted-foreground">
        {planning.error ||
          (planning.readOnly
            ? "Deficiencies were not captured in this cycle."
            : "Loading deficiencies…")}
      </p>
    );
  return (
    <section className="px-6 py-4" aria-label="Deficiencies">
      <div className="mb-2 flex items-center gap-3 text-meta text-muted-foreground">
        <span>
          {all.length} deficienc{all.length === 1 ? "y" : "ies"}
          {unplanned.length
            ? ` · ${unplanned.length} without an initiative`
            : ""}
        </span>
        {unplanned.length > 0 && (
          <label className="ml-auto flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={onlyUnplanned}
              onChange={(e) => setOnlyUnplanned(e.target.checked)}
            />
            Show only those without an initiative
          </label>
        )}
      </div>
      <table className="w-full table-fixed border-collapse text-dense">
        <colgroup>
          <col className="w-7" />
          <col />
          <col className="w-28" />
          <col className="w-32" />
          <col className="w-[38%]" />
          <col className="w-8" />
        </colgroup>
        <thead>
          <tr className="border-b border-hairline text-left text-meta font-medium text-muted-foreground">
            <th scope="col" className="sr-only">
              Details
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Deficiency
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Risk
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Status
            </th>
            <th scope="col" className="py-1.5 pl-1.5 font-medium">
              Addressed by
            </th>
            <th scope="col" className="sr-only">
              Remove
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const v = row.values;
            const linked = ids(v.initiativeIds);
            const expanded = open === row.id;
            const isClosed = closed.has(String(v.status));
            return (
              <Fragment key={row.id}>
                <tr
                  className={cn(
                    "border-b border-hairline align-top",
                    isClosed && "text-muted-foreground",
                  )}
                >
                  <td className="py-1">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`Notes for ${String(v.title)}`}
                      onClick={() => setOpen(expanded ? null : row.id)}
                      className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-muted"
                    >
                      <ChevronRight
                        className={cn(
                          "size-3.5 transition-transform",
                          expanded && "rotate-90",
                        )}
                      />
                    </button>
                  </td>
                  <td className="py-1">
                    <CellInput
                      label={`Name of ${String(v.title)}`}
                      value={String(v.title)}
                      disabled={!editable}
                      onCommit={(t) =>
                        t &&
                        planning.update("issue", row.id, {
                          title: t.slice(0, 150),
                        })
                      }
                    />
                  </td>
                  <td className="py-1">
                    <CellSelect
                      label={`Risk for ${String(v.title)}`}
                      value={String(v.risk ?? "Not Assessed")}
                      options={riskOptions}
                      disabled={!editable}
                      className={riskTone[String(v.risk)]}
                      onChange={(risk) =>
                        planning.update("issue", row.id, { risk })
                      }
                    />
                  </td>
                  <td className="py-1">
                    <CellSelect
                      label={`Status for ${String(v.title)}`}
                      value={String(v.status)}
                      options={statusOptions}
                      disabled={!editable}
                      onChange={(status) =>
                        planning.update("issue", row.id, { status })
                      }
                    />
                  </td>
                  <td className="py-1">
                    <div className="flex min-h-7 flex-wrap items-center gap-1">
                      <span className="text-meta text-muted-foreground">
                        {deficiencyCoverage(row, data?.rows ?? [])}
                      </span>
                      {suggested.map((r) => {
                        const on = linked.includes(r.id);
                        const name = String(r.values.title);
                        if (!editable && !on) return null;
                        return (
                          <span
                            key={r.id}
                            className={cn(
                              "inline-flex max-w-full items-center rounded-full border text-meta",
                              on
                                ? "border-primary/40 bg-primary/10 font-medium text-foreground"
                                : "border-dashed border-primary/50 text-link",
                            )}
                          >
                            {on && (
                              <InitiativeLink
                                id={r.id}
                                className="truncate py-0.5 pl-2 hover:underline"
                              >
                                {name}
                              </InitiativeLink>
                            )}
                            <button
                              type="button"
                              disabled={!editable}
                              aria-pressed={on}
                              aria-label={
                                on ? `Unlink ${name}` : `Addressed by ${name}`
                              }
                              title={
                                on
                                  ? "Click to unlink"
                                  : "Click if this initiative closes the gap"
                              }
                              onClick={() => toggle(row.id, r.id)}
                              className="inline-flex min-w-0 items-center gap-1 rounded-full py-0.5 pr-1.5 pl-2 hover:bg-primary/10 disabled:cursor-default"
                            >
                              {on && <Check className="size-3 text-primary" />}
                              <span className="truncate">
                                {on ? "Unlink" : name}
                              </span>
                            </button>
                            {on && (
                              <button
                                type="button"
                                aria-label={`Open ${name}`}
                                title="Open initiative"
                                onClick={() => onOpenImprovement(r.id)}
                                className="mr-1 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                              >
                                <ArrowUpRight className="size-3" />
                              </button>
                            )}
                          </span>
                        );
                      })}
                      {linked
                        .filter((id) => !suggested.some((r) => r.id === id))
                        .map((id) => (
                          <span
                            key={id}
                            className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-primary/40 bg-primary/10 py-0.5 pr-1 pl-2 text-meta"
                          >
                            <button
                              type="button"
                              className="truncate text-link hover:underline"
                              onClick={() => onOpenImprovement(id)}
                              title={`${title(id)} (other domain)`}
                            >
                              {title(id)}
                            </button>
                            {editable && (
                              <button
                                type="button"
                                aria-label={`Unlink ${title(id)}`}
                                onClick={() => toggle(row.id, id)}
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <X className="size-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      {!linked.length && !suggested.length && !isClosed && (
                        <span className="text-meta text-caution">
                          No initiative
                        </span>
                      )}
                      {editable && linking === row.id ? (
                        <select
                          autoFocus
                          aria-label="Link an existing initiative"
                          className="h-7 max-w-full rounded border border-hairline bg-card px-1 text-meta"
                          value=""
                          onBlur={() => setLinking(null)}
                          onChange={(e) =>
                            e.target.value && toggle(row.id, e.target.value)
                          }
                        >
                          <option value="">
                            Initiative from another domain…
                          </option>
                          {improvements
                            .filter(
                              (r) =>
                                !suggested.includes(r) &&
                                !linked.includes(r.id) &&
                                r.values.status !== "cancelled",
                            )
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {String(r.values.title)}
                              </option>
                            ))}
                        </select>
                      ) : editable ? (
                        <span className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => createImprovement(row.id)}
                            aria-label={`Create an initiative for ${String(v.title)}`}
                            className="inline-flex items-center gap-0.5 rounded px-1 text-meta text-link hover:bg-muted"
                            title="Create an initiative that addresses this deficiency"
                          >
                            <Plus className="size-3" /> New
                          </button>
                          <button
                            type="button"
                            onClick={() => setLinking(row.id)}
                            aria-label={`Link an initiative from another domain to ${String(v.title)}`}
                            className="inline-flex items-center gap-0.5 rounded px-1 text-meta text-link hover:bg-muted"
                            title="Link an initiative from another domain"
                          >
                            Other…
                          </button>
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="py-1">
                    {editable && (
                      <DeleteButton
                        label={`Remove deficiency ${String(v.title)}`}
                        onConfirm={() => planning.remove("issue", row.id)}
                      />
                    )}
                  </td>
                </tr>
                {expanded && (
                  <tr className="border-b border-hairline bg-muted/30">
                    <td />
                    <td colSpan={5} className="py-2 pr-2">
                      <div className="mb-2 grid grid-cols-[minmax(0,1fr)_11rem] gap-3">
                        <OwnerField
                          deficiency={String(v.title)}
                          ownerId={
                            typeof v.ownerId === "string" ? v.ownerId : null
                          }
                          positions={positions}
                          choices={owners}
                          disabled={!editable}
                          onChange={(ownerId) =>
                            planning.update("issue", row.id, { ownerId })
                          }
                        />
                        <label className="block text-meta font-medium">
                          Due date
                          <input
                            key={String(v.dueDate ?? "")}
                            type="date"
                            aria-label={`Due date for ${String(v.title)}`}
                            defaultValue={String(v.dueDate ?? "")}
                            min={String(v.openedDate ?? "") || undefined}
                            disabled={!editable}
                            onBlur={(e) => {
                              const dueDate = e.target.value || null;
                              if (dueDate === (v.dueDate ?? null)) return;
                              if (
                                dueDate &&
                                v.openedDate &&
                                dueDate < String(v.openedDate)
                              ) {
                                e.target.value = String(v.dueDate ?? "");
                                return;
                              }
                              planning.update("issue", row.id, { dueDate });
                            }}
                            className="form-input mt-1 h-8 w-full py-0 text-dense font-normal"
                          />
                        </label>
                      </div>
                      <TextBlock
                        label="Notes (optional)"
                        value={String(v.description ?? "")}
                        disabled={!editable}
                        placeholder="Context, evidence or what resolving it requires"
                        onCommit={(description) =>
                          planning.update("issue", row.id, { description })
                        }
                      />
                      <p className="mt-1.5 text-meta text-muted-foreground">
                        Completing an initiative does not resolve a deficiency
                        automatically; set Resolved once it is validated.
                      </p>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          {!rows.length && (
            <tr>
              <td
                colSpan={6}
                className="py-6 text-center text-muted-foreground"
              >
                {onlyUnplanned
                  ? "Every open deficiency has an initiative."
                  : "No deficiencies recorded. Add what is missing or inadequate below."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {editable && (
        <form
          className="mt-3 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addFrom(draft);
          }}
        >
          <input
            aria-label="New deficiency"
            value={draft}
            maxLength={150}
            onChange={(e) => setDraft(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (/[\n\t]/.test(text.trim())) {
                e.preventDefault();
                addFrom(text);
              }
            }}
            placeholder="Describe a deficiency and press Enter — or paste several lines"
            className="form-input h-8 flex-1 py-0 text-dense"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={!draft.trim()}
          >
            <Plus /> Add deficiency
          </Button>
        </form>
      )}
    </section>
  );
}

export function DeleteButton({
  label,
  onConfirm,
}: {
  label: string;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="flex flex-col items-center gap-0.5">
      <button
        type="button"
        autoFocus
        onClick={onConfirm}
        onBlur={() => setTimeout(() => setArmed(false), 150)}
        className="rounded bg-destructive px-1 text-[11px] font-medium text-white"
        aria-label={`Confirm: ${label}`}
      >
        Delete
      </button>
    </span>
  ) : (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setArmed(true)}
      className="grid size-7 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-critical"
    >
      <Trash2 className="size-3.5" />
    </button>
  );
}

type PositionChoice = {
  id: string;
  label: string;
  hint?: string;
  status?: string | null;
  teamId?: string | null;
};

/**
 * Owner choices for a deficiency: positions on the teams already working on
 * the domain's initiatives first, then every other position. Eliminated
 * positions are not offered.
 */
export function ownerChoices(
  positions: PositionChoice[],
  initiatives: { values: Record<string, unknown> }[],
): LinkChoice[] {
  const teams = new Set<string>();
  const teamOf = (id: unknown) =>
    positions.find((p) => p.id === id)?.teamId ?? null;
  for (const { values: v } of initiatives) {
    const lines = Array.isArray(v.teamEfforts)
      ? (v.teamEfforts as {
          teamId?: string | null;
          positionId?: string | null;
        }[])
      : [];
    for (const t of [
      v.teamId,
      teamOf(v.ownerId),
      ...ids(v.positionIds).map(teamOf),
      ...lines.flatMap((l) => [l.teamId, teamOf(l.positionId)]),
    ])
      if (typeof t === "string" && t) teams.add(t);
  }
  const choices = positions
    .filter((p) => p.status !== "eliminated")
    .map((p) => ({
      id: p.id,
      label: p.label,
      hint: p.hint,
      near: !!p.teamId && teams.has(p.teamId),
    }));
  const anyNear = choices.some((c) => c.near);
  return [
    ...choices.filter((c) => c.near),
    ...choices.filter((c) => !c.near),
  ].map(({ near, ...c }) => ({
    ...c,
    group: anyNear
      ? near
        ? "On this domain's initiatives"
        : "All positions"
      : undefined,
  }));
}

function OwnerField({
  deficiency,
  ownerId,
  positions,
  choices,
  disabled,
  onChange,
}: {
  deficiency: string;
  ownerId: string | null;
  positions: PositionChoice[];
  choices: LinkChoice[];
  disabled: boolean;
  onChange: (ownerId: string | null) => void;
}) {
  const [changing, setChanging] = useState(false);
  const owner = positions.find((p) => p.id === ownerId);
  return (
    <div className="text-meta font-medium">
      Owner
      {owner && !changing ? (
        <div className="mt-1 flex h-8 items-center gap-2 rounded-md border border-hairline bg-card px-2.5 font-normal">
          <span className="truncate text-dense">{owner.label}</span>
          {owner.hint && (
            <span className="truncate text-muted-foreground">{owner.hint}</span>
          )}
          {!disabled && (
            <span className="ml-auto flex shrink-0 gap-1">
              <button
                type="button"
                onClick={() => setChanging(true)}
                className="rounded px-1 text-link hover:bg-muted"
              >
                Change
              </button>
              <button
                type="button"
                aria-label={`Clear owner of ${deficiency}`}
                onClick={() => onChange(null)}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </span>
          )}
        </div>
      ) : disabled ? (
        <p className="mt-1 h-8 leading-8 font-normal text-muted-foreground">
          Not assigned
        </p>
      ) : (
        <div
          className="mt-1 font-normal"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setChanging(false);
          }}
        >
          <LinkSearch
            label={`Find an owner for ${deficiency}`}
            options={choices.filter((c) => c.id !== ownerId)}
            empty="No position"
            placeholder="Search positions or teams…"
            autoFocus={changing}
            className="border-0 p-0"
            onPick={(id) => {
              setChanging(false);
              onChange(id);
            }}
          />
        </div>
      )}
    </div>
  );
}
