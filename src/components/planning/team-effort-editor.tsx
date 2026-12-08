"use client";
import { laborUnitLabel } from "@/lib/domain/labor";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { teamEffortsInput, type TeamEffort } from "@/lib/domain/planning";

/** Shared by autosave and explicit-save workspaces; incomplete lines stay local. */
export function TeamEffortEditor({
  value,
  onChange,
  teams,
  positions,
  pillars = [],
  disabled = false,
  initialTeamId,
  initialHours,
  onDraftChange,
}: {
  value: TeamEffort[];
  onChange: (v: TeamEffort[]) => void;
  teams: { id: string; label: string; active: boolean }[];
  pillars?: { id: string; label: string }[];
  positions: {
    id: string;
    label: string;
    teamId?: string | null;
    pillarId?: string | null;
    status?: string | null;
  }[];
  disabled?: boolean;
  initialTeamId?: string | null;
  initialHours?: number | null;
  onDraftChange?: (editing: boolean) => void;
}) {
  const heading = useId();
  const [draft, setDraft] = useState<{
    identity: string | null;
    line: TeamEffort;
  } | null>(null);
  const [error, setError] = useState("");
  const patch = (p: Partial<TeamEffort>) => {
    setDraft((d) => (d ? { ...d, line: { ...d.line, ...p } } : d));
    setError("");
  };
  const save = () => {
    if (!draft) return;
    if (disabled) return;
    if (!draft.line.teamId && !draft.line.pillarId) {
      setError("Choose a labor team or pillar.");
      return;
    }
    if (!Number.isFinite(draft.line.hours) || draft.line.hours <= 0) {
      setError("Enter labor hours greater than zero.");
      return;
    }
    if (
      draft.identity !== null &&
      !value.some(
        (e) =>
          JSON.stringify([e.teamId, e.pillarId ?? null, e.positionId]) ===
          draft.identity,
      )
    ) {
      setError(
        "This labor line changed elsewhere. Cancel and reopen it before editing.",
      );
      return;
    }
    const next =
      draft.identity === null
        ? [...value, draft.line]
        : value.map((e) =>
            JSON.stringify([e.teamId, e.pillarId ?? null, e.positionId]) ===
            draft.identity
              ? draft.line
              : e,
          );
    const parsed = teamEffortsInput.safeParse(next);
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => i.message).join(". "));
      return;
    }
    onChange(parsed.data);
    setDraft(null);
    onDraftChange?.(false);
    setError("");
  };
  return (
    <section aria-labelledby={heading} className="min-w-0 space-y-3">
      <h3 id={heading} className="text-dense font-semibold">
        Team and role effort
      </h3>
      <p className="text-meta text-muted-foreground">
        A breakdown replaces the summary estimate. Select a position to use its
        existing team or pillar, or enter a whole-unit estimate. A position can
        appear once; positions with the same title remain separate.
      </p>
      {value.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-dense">
            <thead>
              <tr className="text-left text-meta text-muted-foreground">
                <th className="p-2">Team / pillar</th>
                <th className="p-2">Role</th>
                <th className="p-2 text-right">Hours</th>
                <th className="p-2 text-right">Ongoing h/month</th>
                <th className="p-2">Contribution / order</th>
                <th className="p-2">Dates / notes</th>
                <th className="p-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {value.map((e, i) => (
                <tr
                  key={`${e.teamId}:${e.pillarId}:${e.positionId}`}
                  className="border-t border-hairline"
                >
                  <td className="max-w-56 p-2 break-words">
                    {laborUnitLabel(e, teams, pillars)}
                  </td>
                  <td className="max-w-48 p-2 break-words">
                    {e.role ||
                      (e.pillarId ? "Pillar-level positions" : "Whole team")}
                  </td>
                  <td className="p-2 text-right tabular">
                    {e.hours.toLocaleString()} h
                  </td>
                  <td className="p-2 text-right tabular">
                    {e.recurringHoursPerMonth?.toLocaleString() ?? "—"}
                  </td>
                  <td className="p-2">
                    {e.contributionRole ?? "—"}
                    {e.supportOrder != null ? ` · ${e.supportOrder}` : ""}
                  </td>
                  <td className="max-w-64 p-2 text-meta break-words">
                    {e.startDate || e.endDate
                      ? `Committed ${e.startDate ?? "start inherited"} → ${e.endDate ?? "finish inherited"}`
                      : "Placed by capacity"}
                    {e.notes && <span className="block">{e.notes}</span>}
                  </td>
                  <td className="p-2">
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={disabled || !!draft}
                        aria-label={`Edit labor line ${i + 1}`}
                        onClick={() => {
                          onDraftChange?.(true);
                          setDraft({
                            identity: JSON.stringify([
                              e.teamId,
                              e.pillarId ?? null,
                              e.positionId,
                            ]),
                            line: { ...e },
                          });
                          setError("");
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={disabled || !!draft}
                        aria-label={`Remove labor line ${i + 1}`}
                        onClick={() =>
                          onChange(value.filter((_, j) => j !== i))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {draft && (
        <div
          className="space-y-3 rounded-md border border-hairline bg-card p-3"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(null);
              onDraftChange?.(false);
              setError("");
            }
          }}
        >
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(6rem,1fr)] gap-3">
            <div className="space-y-2 min-w-0">
              <label className="block text-dense">
                Labor level
                <select
                  className="form-input mt-1 w-full"
                  value={draft.line.pillarId != null ? "pillar" : "team"}
                  onChange={(e) =>
                    patch(
                      e.target.value === "pillar"
                        ? {
                            teamId: null,
                            pillarId: "",
                            positionId: null,
                            role: "",
                          }
                        : {
                            teamId: "",
                            pillarId: null,
                            positionId: null,
                            role: "",
                          },
                    )
                  }
                >
                  <option value="team">Team</option>
                  <option value="pillar">Pillar</option>
                </select>
              </label>
              <label className="block text-dense">
                {draft.line.pillarId != null ? "Labor pillar" : "Labor team"}
                <select
                  autoFocus
                  className="form-input mt-1 w-full"
                  value={draft.line.pillarId ?? draft.line.teamId ?? ""}
                  onChange={(e) =>
                    patch(
                      draft.line.pillarId != null
                        ? {
                            pillarId: e.target.value,
                            teamId: null,
                            positionId: null,
                            role: "",
                          }
                        : {
                            teamId: e.target.value,
                            pillarId: null,
                            positionId: null,
                            role: "",
                          },
                    )
                  }
                >
                  <option value="">
                    {draft.line.pillarId != null
                      ? "Choose a pillar"
                      : "Choose a team"}
                  </option>
                  {(draft.line.pillarId != null
                    ? pillars
                    : teams.filter(
                        (t) => t.active || t.id === draft.line.teamId,
                      )
                  ).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="min-w-0 text-dense">
              Position (optional)
              <select
                className="form-input mt-1 w-full"
                value={draft.line.positionId ?? ""}
                onChange={(e) =>
                  patch({
                    ...(e.target.value
                      ? {
                          teamId:
                            positions.find((p) => p.id === e.target.value)
                              ?.teamId ?? null,
                          pillarId: positions.find(
                            (p) => p.id === e.target.value,
                          )?.teamId
                            ? null
                            : (positions.find((p) => p.id === e.target.value)
                                ?.pillarId ?? null),
                        }
                      : {}),
                    positionId: e.target.value || null,
                    role:
                      positions.find((p) => p.id === e.target.value)?.label ??
                      "",
                  })
                }
              >
                <option value="">
                  {draft.line.pillarId != null
                    ? "Pillar-level positions"
                    : "Whole team"}
                </option>
                {positions
                  .filter(
                    (p) =>
                      (p.teamId || p.pillarId) &&
                      (p.status !== "eliminated" ||
                        p.id === draft.line.positionId),
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
              </select>
            </label>
            <label className="text-dense">
              Labor hours
              <input
                type="number"
                min="0.01"
                max="100000000"
                step="any"
                className="form-input mt-1 w-full"
                value={draft.line.hours || ""}
                onChange={(e) => patch({ hours: Number(e.target.value) })}
              />
            </label>
          </div>
          <label className="block text-dense">
            Labor notes
            <input
              className="form-input mt-1"
              maxLength={4000}
              value={draft.line.notes}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="text-dense">
              Ongoing hours per month
              <input
                type="number"
                step="any"
                min="-100000"
                max="100000"
                className="form-input mt-1 w-full"
                value={draft.line.recurringHoursPerMonth ?? ""}
                onChange={(e) =>
                  patch({
                    recurringHoursPerMonth:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </label>
            <label className="text-dense">
              Contribution role
              <select
                className="form-input mt-1 w-full"
                value={draft.line.contributionRole ?? ""}
                onChange={(e) =>
                  patch({
                    contributionRole:
                      (e.target.value as TeamEffort["contributionRole"]) ||
                      null,
                  })
                }
              >
                <option value="">Not specified</option>
                <option>Responsible</option>
                <option>Supporting</option>
              </select>
            </label>
            <label className="text-dense">
              Support order (0 = owner)
              <input
                type="number"
                min="0"
                step="1"
                className="form-input mt-1 w-full"
                value={draft.line.supportOrder ?? ""}
                onChange={(e) =>
                  patch({
                    supportOrder:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="text-dense text-critical">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={save}>
              {draft.identity === null ? "Add labor line" : "Save labor line"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setDraft(null);
                onDraftChange?.(false);
                setError("");
              }}
            >
              Cancel labor edit
            </Button>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={
            disabled ||
            !!draft ||
            value.length >= 100 ||
            (!teams.some((t) => t.active) && !pillars.length)
          }
          onClick={() => {
            setError("");
            onDraftChange?.(true);
            setDraft({
              identity: null,
              line: {
                teamId: initialTeamId ?? "",
                pillarId: null,
                positionId: null,
                role: "",
                hours: value.length ? 0 : (initialHours ?? 0),
                startDate: null,
                endDate: null,
                notes: "",
              },
            });
          }}
        >
          {value.length ? "Add team or role" : "Add labor breakdown"}
        </Button>
        <span className="text-dense tabular">
          Total effort {value.reduce((s, e) => s + e.hours, 0).toLocaleString()}{" "}
          h
        </span>
      </div>
      {!teams.some((t) => t.active) && !pillars.length && (
        <p className="text-meta text-caution">
          Add a pillar or an active team on the Workforce page first.
        </p>
      )}
      {value.length >= 100 && (
        <p className="text-meta text-muted-foreground">
          Maximum 100 labor lines per initiative.
        </p>
      )}
    </section>
  );
}
