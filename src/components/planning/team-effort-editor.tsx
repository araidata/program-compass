"use client";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TeamEffort } from "@/lib/domain/planning";

/**
 * Hours each team must contribute to an initiative. Blank dates use the
 * initiative's schedule. The initiative's total effort is the sum of these rows.
 */
export function TeamEffortEditor({
  value,
  onChange,
  teams,
}: {
  value: TeamEffort[];
  onChange: (v: TeamEffort[]) => void;
  teams: { id: string; label: string; active: boolean }[];
}) {
  const total = value.reduce((s, e) => s + (e.hours || 0), 0);
  const update = (i: number, patch: Partial<TeamEffort>) =>
    onChange(value.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const unused = teams.filter(
    (t) => t.active && !value.some((e) => e.teamId === t.id),
  );
  return (
    <section className="space-y-3" aria-labelledby="team-effort-heading">
      <h3
        id="team-effort-heading"
        className="border-t pt-5 text-base font-semibold"
      >
        Team effort
      </h3>
      <p className="text-meta text-muted-foreground">
        Estimate the hours each team must spend on this improvement. The hours
        count against that team&apos;s capacity on the Workforce page. Leave
        dates blank to use the improvement&apos;s start and completion dates.
      </p>
      {value.length > 0 && (
        <ul className="space-y-3">
          {value.map((e, i) => (
            <li key={i} className="space-y-2 rounded-md border p-3">
              <div className="flex items-end gap-2">
                <label className="block min-w-0 flex-1 text-dense font-medium">
                  Team
                  <select
                    required
                    className="form-input mt-1"
                    value={e.teamId}
                    onChange={(ev) => update(i, { teamId: ev.target.value })}
                  >
                    <option value="">Choose a team</option>
                    {teams
                      .filter(
                        (t) =>
                          t.id === e.teamId ||
                          (t.active && !value.some((x) => x.teamId === t.id)),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                  </select>
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="mb-1"
                  aria-label={`Remove ${teams.find((t) => t.id === e.teamId)?.label ?? "team"} effort`}
                  onClick={() => onChange(value.filter((_, j) => j !== i))}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
              <div className="grid grid-cols-[7rem_1fr_1fr] gap-2">
                <label className="block text-dense font-medium">
                  Hours
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    className="form-input mt-1"
                    value={e.hours || ""}
                    onChange={(ev) =>
                      update(i, { hours: Number(ev.target.value) })
                    }
                  />
                </label>
                <label className="block text-dense font-medium">
                  Start{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                  <input
                    type="date"
                    className="form-input mt-1"
                    value={e.startDate ?? ""}
                    onChange={(ev) =>
                      update(i, { startDate: ev.target.value || null })
                    }
                  />
                </label>
                <label className="block text-dense font-medium">
                  End{" "}
                  <span className="font-normal text-muted-foreground">
                    (optional)
                  </span>
                  <input
                    type="date"
                    className="form-input mt-1"
                    value={e.endDate ?? ""}
                    onChange={(ev) =>
                      update(i, { endDate: ev.target.value || null })
                    }
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!unused.length}
          onClick={() =>
            onChange([
              ...value,
              {
                teamId: unused[0]?.id ?? "",
                role: "",
                hours: 0,
                startDate: null,
                endDate: null,
                notes: "",
              },
            ])
          }
        >
          <Plus aria-hidden="true" />
          Add team
        </Button>
        {value.length > 0 && (
          <p className="text-dense">
            Total effort{" "}
            <span className="font-semibold tabular">
              {total.toLocaleString("en-US")} h
            </span>
          </p>
        )}
      </div>
      {!teams.length && (
        <p className="text-meta text-caution">
          No teams exist yet. Add teams on the Workforce page first.
        </p>
      )}
    </section>
  );
}
