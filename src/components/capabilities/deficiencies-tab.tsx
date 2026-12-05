"use client";
import { deficiencyCoverage } from "@/lib/domain/context";
import { Fragment, useState } from "react";
import { ChevronRight, Link2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMethods } from "@/components/planning/method-provider";
import { cn } from "@/lib/utils";
import {
  deficiencyRisks,
  deficiencyStatusLabels,
  deficiencyStatuses,
  parsePastedRows,
  parsePeriod,
  priorityFromCapability,
} from "@/lib/domain/improvements";
import type { CapabilityView } from "@/lib/domain/capabilities";
import { CellInput, CellSelect, TextBlock } from "./planning-cells";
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
    source: "Capability assessment",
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
    priority: priorityFromCapability(item.planningPriority),
    startDate: null,
    endDate: null,
    effortHours: null,
    oneTimeCost: null,
    recurringCost: null,
    currency: "USD",
    teamId: item.accountableFunctionId ?? null,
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
  function link(rowId: string, improvementId: string) {
    const row = all.find((r) => r.id === rowId)!;
    planning.update("issue", rowId, {
      initiativeIds: [...ids(row.values.initiativeIds), improvementId],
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
            ? ` · ${unplanned.length} without an improvement`
            : ""}
        </span>
        {unplanned.length > 0 && (
          <label className="ml-auto flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={onlyUnplanned}
              onChange={(e) => setOnlyUnplanned(e.target.checked)}
            />
            Show only those without an improvement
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
              Linked improvements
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
                      {linked.map((id) => (
                        <span
                          key={id}
                          className="inline-flex max-w-full items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-meta"
                        >
                          <button
                            type="button"
                            className="truncate text-link hover:underline"
                            onClick={() => onOpenImprovement(id)}
                            title={title(id)}
                          >
                            {title(id)}
                          </button>
                          {editable && (
                            <button
                              type="button"
                              aria-label={`Unlink ${title(id)}`}
                              onClick={() =>
                                planning.update("issue", row.id, {
                                  initiativeIds: linked.filter((x) => x !== id),
                                })
                              }
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <X className="size-3" />
                            </button>
                          )}
                        </span>
                      ))}
                      {!linked.length && !isClosed && (
                        <span className="text-meta text-caution">
                          No improvement
                        </span>
                      )}
                      {editable && linking === row.id ? (
                        <select
                          autoFocus
                          aria-label="Link an existing improvement"
                          className="h-7 max-w-full rounded border border-hairline bg-card px-1 text-meta"
                          value=""
                          onBlur={() => setLinking(null)}
                          onChange={(e) =>
                            e.target.value && link(row.id, e.target.value)
                          }
                        >
                          <option value="">Choose improvement…</option>
                          {[
                            ...capabilityImprovements,
                            ...improvements.filter(
                              (r) => !capabilityImprovements.includes(r),
                            ),
                          ]
                            .filter((r) => !linked.includes(r.id))
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {String(r.values.title)}
                                {capabilityImprovements.includes(r)
                                  ? ""
                                  : " (other capability)"}
                              </option>
                            ))}
                        </select>
                      ) : editable ? (
                        <span className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => createImprovement(row.id)}
                            aria-label={`Create an improvement for ${String(v.title)}`}
                            className="inline-flex items-center gap-0.5 rounded px-1 text-meta text-link hover:bg-muted"
                            title="Create an improvement that addresses this deficiency"
                          >
                            <Plus className="size-3" /> Improvement
                          </button>
                          <button
                            type="button"
                            onClick={() => setLinking(row.id)}
                            aria-label={`Link an existing improvement to ${String(v.title)}`}
                            className="inline-flex items-center gap-0.5 rounded px-1 text-meta text-link hover:bg-muted"
                            title="Link an existing improvement"
                          >
                            <Link2 className="size-3" /> Link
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
                        Completing an improvement does not resolve a deficiency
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
                  ? "Every open deficiency has an improvement."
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
