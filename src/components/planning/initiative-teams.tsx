"use client";
import { Fragment, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PlanningData, TeamEffort } from "@/lib/domain/planning";

const total = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const number = (text: string) => (text === "" ? null : Number(text));

/** Delivery teams as one table edited in place; the editor validates rows. */
export function InitiativeTeams({
  value,
  onChange,
  teams,
  pillars,
  positions,
}: {
  value: TeamEffort[];
  onChange: (value: TeamEffort[]) => void;
  teams: NonNullable<PlanningData["options"]["teams"]>;
  pillars: NonNullable<PlanningData["options"]["pillars"]>;
  positions: PlanningData["options"]["positions"];
}) {
  const [open, setOpen] = useState<number[]>([]);
  const patch = (index: number, change: Partial<TeamEffort>) =>
    onChange(value.map((e, n) => (n === index ? { ...e, ...change } : e)));
  function choosePosition(index: number, id: string) {
    const p = positions.find((x) => x.id === id);
    patch(
      index,
      p
        ? {
            positionId: p.id,
            role: p.label,
            teamId: p.teamId ?? null,
            pillarId: p.teamId ? null : (p.pillarId ?? null),
          }
        : { positionId: null, role: "" },
    );
  }
  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <table className="w-full text-dense">
          <thead>
            <tr className="text-left text-meta text-muted-foreground">
              <th className="pb-1.5 font-medium">Team</th>
              <th className="w-34 pb-1.5 pl-2 font-medium">Role</th>
              <th className="w-28 pb-1.5 pl-2 text-right font-medium">
                Delivery hours
              </th>
              <th className="w-34 pb-1.5 pl-2 text-right font-medium">
                Ongoing h / month
              </th>
              <th className="w-28">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {value.map((e, i) => {
              const n = i + 1;
              const expanded = open.includes(i);
              const summary = [
                e.role,
                e.startDate || e.endDate
                  ? `Committed ${e.startDate ?? "start inherited"} to ${e.endDate ?? "finish inherited"}`
                  : "",
                e.notes,
              ].filter(Boolean);
              return (
                <Fragment key={i}>
                  <tr>
                    <td className="py-1">
                      <select
                        aria-label={`Team ${n}`}
                        className="form-input h-9 w-full"
                        value={
                          e.pillarId
                            ? `pillar:${e.pillarId}`
                            : e.teamId
                              ? `team:${e.teamId}`
                              : ""
                        }
                        onChange={(event) => {
                          const [kind, id] = event.target.value.split(/:(.*)/);
                          patch(i, {
                            teamId: kind === "team" ? id : null,
                            pillarId: kind === "pillar" ? id : null,
                            positionId: null,
                            role: "",
                          });
                        }}
                      >
                        <option value="" disabled>
                          Choose a team
                        </option>
                        <optgroup label="Teams">
                          {teams
                            .filter((t) => t.active || t.id === e.teamId)
                            .map((t) => (
                              <option key={t.id} value={`team:${t.id}`}>
                                {t.label}
                              </option>
                            ))}
                        </optgroup>
                        <optgroup label="Pillar-level positions">
                          {pillars.map((p) => (
                            <option key={p.id} value={`pillar:${p.id}`}>
                              {p.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </td>
                    <td className="py-1 pl-2">
                      <select
                        aria-label={`Role for team ${n}`}
                        className="form-input h-9 w-full"
                        value={e.contributionRole ?? ""}
                        onChange={(event) =>
                          patch(i, {
                            contributionRole:
                              (event.target
                                .value as TeamEffort["contributionRole"]) ||
                              null,
                          })
                        }
                      >
                        <option value="">Not specified</option>
                        <option value="Responsible">Lead</option>
                        <option value="Supporting">Support</option>
                      </select>
                    </td>
                    <td className="py-1 pl-2">
                      <input
                        aria-label={`Delivery hours for team ${n}`}
                        type="number"
                        min="0"
                        step="any"
                        className="form-input h-9 w-full text-right"
                        value={e.hours || ""}
                        onChange={(event) =>
                          patch(i, { hours: Number(event.target.value) })
                        }
                      />
                    </td>
                    <td className="py-1 pl-2">
                      <input
                        aria-label={`Ongoing hours per month for team ${n}`}
                        type="number"
                        step="any"
                        className="form-input h-9 w-full text-right"
                        value={e.recurringHoursPerMonth ?? ""}
                        onChange={(event) =>
                          patch(i, {
                            recurringHoursPerMonth: number(event.target.value),
                          })
                        }
                      />
                    </td>
                    <td className="py-1 text-right whitespace-nowrap">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-expanded={expanded}
                        aria-label={`Details for team ${n}`}
                        onClick={() =>
                          setOpen(
                            expanded
                              ? open.filter((x) => x !== i)
                              : [...open, i],
                          )
                        }
                      >
                        Details
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Remove team ${n}`}
                        onClick={() => {
                          setOpen([]);
                          onChange(value.filter((_, x) => x !== i));
                        }}
                      >
                        <X />
                      </Button>
                    </td>
                  </tr>
                  {!expanded && summary.length > 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="pb-1.5 pl-2.5 text-meta text-muted-foreground"
                      >
                        {summary.join(". ")}
                      </td>
                    </tr>
                  )}
                  {expanded && (
                    <tr>
                      <td colSpan={5} className="pb-2">
                        <div className="grid grid-cols-[2fr_3fr_1fr] gap-3 rounded-md bg-muted p-3">
                          <label className="min-w-0 text-meta font-medium">
                            Position (optional)
                            <select
                              className="form-input mt-1 h-9 w-full"
                              value={e.positionId ?? ""}
                              onChange={(event) =>
                                choosePosition(i, event.target.value)
                              }
                            >
                              <option value="">
                                {e.pillarId
                                  ? "Pillar-level positions"
                                  : "Whole team"}
                              </option>
                              {positions
                                .filter(
                                  (p) =>
                                    p.id === e.positionId ||
                                    ((p.teamId || p.pillarId) &&
                                      p.status !== "eliminated"),
                                )
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.label}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="text-meta font-medium">
                            Notes
                            <input
                              className="form-input mt-1 h-9 w-full"
                              maxLength={4000}
                              value={e.notes ?? ""}
                              onChange={(event) =>
                                patch(i, { notes: event.target.value })
                              }
                            />
                          </label>
                          <label className="text-meta font-medium">
                            Support order
                            <input
                              type="number"
                              min="0"
                              step="1"
                              className="form-input mt-1 h-9 w-full"
                              value={e.supportOrder ?? ""}
                              onChange={(event) =>
                                patch(i, {
                                  supportOrder: number(event.target.value),
                                })
                              }
                            />
                          </label>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t font-semibold tabular">
              <td colSpan={2} className="pt-2">
                Total
              </td>
              <td className="pt-2 pr-3 text-right">
                {total(value.reduce((sum, e) => sum + e.hours, 0))}
              </td>
              <td className="pt-2 pr-3 text-right">
                {total(
                  value.reduce(
                    (sum, e) => sum + (e.recurringHoursPerMonth ?? 0),
                    0,
                  ),
                )}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
      {teams.some((t) => t.active) || pillars.length ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={value.length >= 100}
          onClick={() =>
            onChange([
              ...value,
              {
                teamId: null,
                pillarId: null,
                positionId: null,
                role: "",
                hours: 0,
                startDate: null,
                endDate: null,
                notes: "",
              },
            ])
          }
        >
          Add team
        </Button>
      ) : (
        <p className="text-meta text-caution">
          Add a pillar or an active team on the Workforce page first.
        </p>
      )}
    </div>
  );
}
