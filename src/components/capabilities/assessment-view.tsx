"use client";
import { DimensionSelect } from "./assessment-fields";
import {
  coverageOptions,
  riskOptions,
  priorityOptions,
} from "@/lib/domain/capability-assessment";

import { cn } from "@/lib/utils";
import { LevelChip, MaturityTrack } from "@/components/analytics/maturity";
import { byGroup, gap, type CapabilityView } from "@/lib/domain/capabilities";
import { RatingInput } from "./rating-input";
import { GapValue, ReviewBadge } from "./format";
import { useMethods } from "@/components/planning/method-provider";
import type { CapabilityPatch } from "./capability-workspace";
import { EmptyRows } from "./empty-rows";

/**
 * Rating grid (P-13): topics as rows grouped by display group. Current and
 * target are keyboard radio groups; changes autosave.
 */
export function AssessmentView({
  items,
  canEdit,
  now,
  onOpen,
  onUpdate,
}: {
  items: CapabilityView[];
  canEdit: boolean;
  now: Date;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
}) {
  const { levels } = useMethods();
  const groups = byGroup(items).filter((entry) =>
    items.some((item) => item.groupCode === entry.key),
  );
  let row = 0;
  return (
    <div className="relative overflow-x-auto rounded-md border bg-card">
      <table className="w-full min-w-[980px] table-fixed text-left text-[13px]">
        <colgroup>
          {[21, 19, 7, 11, 4, 8, 8, 8, 14].map((width, i) => (
            <col key={i} style={{ width: `${width}%` }} />
          ))}
        </colgroup>
        <thead className="border-b bg-muted/70 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="h-8 px-3 font-medium">
              Capability
            </th>
            <th scope="col" className="h-8 px-2 font-medium">
              Current
            </th>
            <th scope="col" className="h-8 px-2 font-medium">
              Target
            </th>
            <th scope="col" className="h-8 px-1 font-medium">
              Profile
            </th>
            <th scope="col" className="h-8 px-2 text-right font-medium">
              Gap
            </th>
            <th scope="col" className="h-8 px-2 font-medium">
              Coverage
            </th>
            <th scope="col" className="h-8 px-2 font-medium">
              Risk
            </th>
            <th scope="col" className="h-8 px-2 font-medium">
              Priority
            </th>
            <th scope="col" className="h-8 px-3 font-medium">
              Accountable · review
            </th>
          </tr>
        </thead>
        {groups.length === 0 ? <EmptyRows colSpan={9} /> : null}
        {groups.map((entry) => (
          <tbody key={entry.key} className="divide-y border-b last:border-b-0">
            <tr className="bg-muted/30">
              <th
                scope="rowgroup"
                colSpan={9}
                className="h-8 px-3 text-xs font-medium"
              >
                <span className="text-foreground">{entry.name}</span>
                <span className="ml-3 font-normal text-muted-foreground tabular">
                  {entry.count} topics · average{" "}
                  {entry.averageCurrent?.toFixed(1) ?? "—"} →{" "}
                  {entry.averageTarget?.toFixed(1) ?? "—"}
                  {entry.belowTarget
                    ? ` · ${entry.belowTarget} below target`
                    : ""}
                </span>
              </th>
            </tr>
            {items
              .filter((item) => item.groupCode === entry.key)
              .map((item) => {
                const index = row++;
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      "group hover:bg-muted/40",
                      !item.applicable && "text-muted-foreground",
                    )}
                  >
                    <td className="max-w-[340px] px-3 py-1.5">
                      <button
                        type="button"
                        onClick={() => onOpen(item.id)}
                        className="flex items-baseline gap-2 text-left hover:underline"
                      >
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {item.code}
                        </span>
                        <span className="font-medium leading-snug">
                          {item.name}
                        </span>
                      </button>
                      <div className="mt-0.5 pl-12">
                        <span className="text-[10px] text-muted-foreground">
                          {item.functionalOwner ?? "Unassigned"}
                        </span>
                      </div>
                    </td>
                    {item.applicable ? (
                      <>
                        <td className="px-1 py-1.5">
                          {canEdit ? (
                            <RatingInput
                              value={item.currentLevel}
                              onChange={(value) =>
                                onUpdate(item.id, { currentLevel: value })
                              }
                              label={`Current maturity for ${item.code} ${item.name}`}
                              column="current"
                              row={index}
                              onOpen={() => onOpen(item.id)}
                            />
                          ) : (
                            <ReadOnlyLevel value={item.currentLevel} />
                          )}
                        </td>
                        <td className="px-1 py-1.5">
                          {canEdit ? (
                            <select
                              aria-label={`Target maturity for ${item.code} ${item.name}`}
                              title={
                                item.targetLevel == null
                                  ? "Not Assessed"
                                  : levels.find(
                                      (l) => l.level === item.targetLevel,
                                    )?.definition
                              }
                              className="h-7 w-full min-w-0 rounded border bg-card px-1 text-[11px]"
                              value={item.targetLevel ?? ""}
                              onChange={(e) =>
                                onUpdate(item.id, {
                                  targetLevel:
                                    e.target.value === ""
                                      ? null
                                      : Number(e.target.value),
                                })
                              }
                            >
                              <option value="" aria-label="Not Assessed">
                                —
                              </option>
                              {levels.map((l) => (
                                <option
                                  key={l.level}
                                  value={l.level}
                                  title={l.definition}
                                >
                                  {l.level} {l.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <ReadOnlyLevel value={item.targetLevel} />
                          )}
                        </td>
                        <td className="px-1 py-1.5">
                          <MaturityTrack
                            current={item.currentLevel}
                            target={item.targetLevel}
                          />
                        </td>
                        <td className="px-1 py-1.5 text-right tabular">
                          <GapValue value={gap(item)} />
                        </td>
                      </>
                    ) : (
                      <td colSpan={4} className="px-2 py-1.5 text-xs italic">
                        Not applicable to this organization
                      </td>
                    )}
                    <td className="px-1 py-1.5">
                      <DimensionSelect
                        label={"Coverage for " + item.code}
                        value={item.coverage}
                        options={coverageOptions}
                        optional
                        compact
                        disabled={!canEdit}
                        onChange={(v) => onUpdate(item.id, { coverage: v })}
                      />
                    </td>
                    <td className="px-1 py-1.5">
                      <DimensionSelect
                        label={"Risk for " + item.code}
                        value={item.riskExposure ?? "Not Assessed"}
                        options={riskOptions}
                        compact
                        disabled={!canEdit}
                        onChange={(v) =>
                          onUpdate(item.id, { riskExposure: v! })
                        }
                      />
                    </td>
                    <td className="px-1 py-1.5">
                      <DimensionSelect
                        label={"Priority for " + item.code}
                        value={item.planningPriority ?? "Not Assigned"}
                        options={priorityOptions}
                        compact
                        disabled={!canEdit}
                        onChange={(v) =>
                          onUpdate(item.id, { planningPriority: v! })
                        }
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={cn(
                          "block truncate text-xs",
                          (item.ownerPersonName ?? item.accountableFunctionName)
                            ? "text-foreground"
                            : "text-muted-foreground italic",
                        )}
                      >
                        {item.ownerPersonName ??
                          item.accountableFunctionName ??
                          item.operationalOwner ??
                          "Unassigned"}
                      </span>
                      <ReviewBadge capability={item} now={now} />
                    </td>
                  </tr>
                );
              })}
          </tbody>
        ))}
      </table>
      <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">
        Hover controls for full definitions. — = not recorded, assessed or
        assigned; N/A = Not Applicable; ? = Unknown; Most = Substantial; Full =
        Complete; Mod. = Moderate; Crit. = Critical.{" "}
        {canEdit
          ? "Click a level or focus a rating and type 0–5. Arrow keys move, Backspace/Delete clears, Enter opens details. Changes save automatically."
          : "Read-only view. Editors and administrators can change ratings."}
      </p>
    </div>
  );
}

function ReadOnlyLevel({ value }: { value: number | null }) {
  return <LevelChip level={value} withName />;
}
