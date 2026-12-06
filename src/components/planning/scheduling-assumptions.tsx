"use client";
import type { ScenarioAssumptions } from "@/lib/domain/scenario-assumptions";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { priorityLabels } from "@/lib/domain/improvements";
import { DataTable, Th, Td, Tr, RowHeader } from "@/components/ui/table";
type Assumptions = ScenarioAssumptions["scheduling"];
export function SchedulingAssumptions({
  value,
  onChange,
  planning,
  workforce,
  disabled,
}: {
  value: Assumptions;
  onChange: (v: Assumptions) => void;
  planning: PlanningData;
  workforce: WorkforceData;
  disabled: boolean;
}) {
  const patch = (v: Partial<Assumptions>) => onChange({ ...value, ...v });
  return (
    <details className="pc-disclosure">
      <summary>Staffing and scheduling assumptions</summary>
      <fieldset disabled={disabled} className="space-y-4 p-3">
        <p className="text-dense text-muted-foreground">
          Filled positions supply capacity unless excluded. To fill a vacancy or
          add a proposed position, include it in Investments and enter its
          availability start date; a selection without a date supplies no
          capacity. Position costs reuse the financial ledger and its monthly
          proration. Unknown personnel costs remain in the financial
          constraints.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <label>
            Productive annual hours per FTE
            <input
              aria-label="Productive annual hours per FTE"
              className="form-input"
              type="number"
              min="1"
              max="8784"
              placeholder={String(workforce.defaultProductiveHours ?? 1500)}
              value={value.productiveHours ?? ""}
              onChange={(e) =>
                patch({
                  productiveHours: e.target.value
                    ? Number(e.target.value)
                    : null,
                })
              }
            />
            <span className="text-meta text-muted-foreground">
              Blank inherits position/global settings, then 1,500. Includes
              leave/admin deductions already.
            </span>
          </label>
          <label>
            Recurring workload multiplier
            <input
              aria-label="Recurring workload multiplier"
              className="form-input"
              type="number"
              min="0"
              max="10"
              step="0.1"
              value={value.operationalMultiplier}
              onChange={(e) =>
                patch({ operationalMultiplier: Number(e.target.value) })
              }
            />
            <span className="text-meta text-muted-foreground">
              1 keeps recorded operations; 0.8 tests a 20% reduction.
            </span>
          </label>
        </div>
        <details className="pc-disclosure">
          <summary>Position productivity and external resources</summary>
          <DataTable>
            <thead>
              <tr>
                <Th>Position / team</Th>
                <Th>Scenario assumption</Th>
              </tr>
            </thead>
            <tbody>
              {workforce.positions.map((p) => (
                <Tr key={p.id}>
                  <RowHeader>{p.title}</RowHeader>
                  <Td>
                    <input
                      aria-label={`${p.title} productive hours`}
                      className="form-input"
                      type="number"
                      min="1"
                      max="8784"
                      placeholder={String(
                        p.productiveHours ??
                          workforce.defaultProductiveHours ??
                          1500,
                      )}
                      value={value.positionHours[p.id] ?? ""}
                      onChange={(e) => {
                        const next = { ...value.positionHours };
                        if (e.target.value) next[p.id] = Number(e.target.value);
                        else delete next[p.id];
                        patch({ positionHours: next });
                      }}
                    />
                  </Td>
                </Tr>
              ))}
              {(workforce.teams ?? []).map((t) => (
                <Tr key={t.id}>
                  <RowHeader>{t.name}</RowHeader>
                  <Td>
                    <select
                      aria-label={`${t.name} capacity basis`}
                      className="form-input"
                      value={value.teamKinds[t.id] ?? "managed"}
                      onChange={(e) =>
                        patch({
                          teamKinds: {
                            ...value.teamKinds,
                            [t.id]: e.target.value as
                              "managed" | "external" | "vendor",
                          },
                        })
                      }
                    >
                      <option value="managed">Managed position capacity</option>
                      <option value="external">
                        External capacity unverified
                      </option>
                      <option value="vendor">
                        Vendor / services capacity unverified
                      </option>
                    </select>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </DataTable>
        </details>
        <details className="pc-disclosure">
          <summary>Improvement scheduling overrides</summary>
          <DataTable>
            <thead>
              <tr>
                <Th>Improvement</Th>
                <Th>Earliest start</Th>
                <Th>Priority</Th>
                <Th>Effort factor</Th>
                <Th>Commitment / deferral</Th>
              </tr>
            </thead>
            <tbody>
              {planning.rows
                .filter((r) => r.kind === "initiative")
                .map((r) => {
                  const v = value.improvements[r.id] ?? {
                    earliestStart: null,
                    priority: null,
                    fixed: false,
                    deferred: false,
                    effortMultiplier: 1,
                  };
                  const change = (p: Partial<typeof v>) =>
                    patch({
                      improvements: {
                        ...value.improvements,
                        [r.id]: { ...v, ...p },
                      },
                    });
                  return (
                    <Tr key={r.id}>
                      <RowHeader>{String(r.values.title)}</RowHeader>
                      <Td>
                        <input
                          aria-label={`${r.values.title} earliest start`}
                          className="form-input"
                          type="date"
                          value={v.earliestStart ?? ""}
                          onChange={(e) =>
                            change({ earliestStart: e.target.value || null })
                          }
                        />
                      </Td>
                      <Td>
                        <select
                          aria-label={`${r.values.title} scenario priority`}
                          className="form-input"
                          value={v.priority ?? ""}
                          onChange={(e) =>
                            change({
                              priority: e.target.value
                                ? Number(e.target.value)
                                : null,
                            })
                          }
                        >
                          <option value="">Inherit</option>
                          {Object.entries(priorityLabels).map(([n, label]) => (
                            <option key={n} value={n}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </Td>
                      <Td>
                        <input
                          aria-label={`${r.values.title} effort factor`}
                          className="form-input"
                          type="number"
                          min="0.01"
                          max="10"
                          step="0.1"
                          value={v.effortMultiplier}
                          onChange={(e) =>
                            change({ effortMultiplier: Number(e.target.value) })
                          }
                        />
                      </Td>
                      <Td>
                        <label className="block">
                          <input
                            type="checkbox"
                            checked={v.fixed}
                            onChange={(e) =>
                              change({ fixed: e.target.checked })
                            }
                          />{" "}
                          Fixed scenario dates
                        </label>
                        <label className="block">
                          <input
                            type="checkbox"
                            checked={v.deferred}
                            onChange={(e) =>
                              change({ deferred: e.target.checked })
                            }
                          />{" "}
                          Defer
                        </label>
                      </Td>
                    </Tr>
                  );
                })}
            </tbody>
          </DataTable>
        </details>
        <p className="text-meta text-muted-foreground">
          Source committed dates stay fixed. Scenario proposed start/target
          completion are edited in Investments. Adjust resource estimates on the
          existing improvement editor; no task decomposition is required.
        </p>
      </fieldset>
    </details>
  );
}
