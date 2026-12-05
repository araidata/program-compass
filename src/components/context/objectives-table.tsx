"use client";
import { Fragment, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DataTable, Th, Td, Tr, EmptyRow } from "@/components/ui/table";
import { useMethods } from "@/components/planning/method-provider";
import { useScope } from "@/components/use-scope";
import { useHistorical } from "@/components/planning/historical-provider";
import { withCycle, withScope } from "@/lib/pillars";
import {
  objectiveDelivery,
  objectiveStatuses,
  deficiencyCoverage,
  type Objective,
} from "@/lib/domain/context";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { PlanningData } from "@/lib/domain/planning";

export function ObjectivesTable({
  objectives,
  positions,
  capabilities,
  planning,
  canEdit,
  onEdit,
  asOf,
}: {
  objectives: Objective[];
  positions: { id: string; title: string }[];
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  canEdit: boolean;
  onEdit: (o: Objective) => void;
  asOf: string;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const methods = useMethods();
  const scope = useScope();
  const historical = useHistorical();
  const href = (path: string) =>
    withCycle(withScope(path, scope), historical?.cycleId ?? null);
  const today = asOf;
  return (
    <DataTable
      caption="Strategic objectives"
      tableClassName="table-fixed [&_th]:whitespace-normal"
    >
      <thead>
        <tr>
          <Th className="w-[24%]">Objective</Th>
          <Th className="w-[14%]">Accountable position</Th>
          <Th className="w-[9%]">Target period</Th>
          <Th className="w-[13%]">Delivery status</Th>
          <Th className="w-[12%]">Progress</Th>
          <Th className="w-[14%]">Supporting capabilities</Th>
          <Th className="w-[14%]">Direct improvements</Th>
        </tr>
      </thead>
      <tbody>
        {objectives.map((o) => {
          const d = objectiveDelivery(
            o,
            planning,
            today,
            methods.values.fiscalStartMonth,
          );
          const caps = capabilities.filter((c) =>
            o.capabilityIds.includes(c.id),
          );
          const open = expanded === o.id;
          return (
            <Fragment key={o.id}>
              <Tr>
                <Td>
                  <button
                    className="text-left font-medium text-link hover:underline"
                    aria-expanded={open}
                    aria-controls={`objective-${o.id}`}
                    onClick={() => setExpanded(open ? null : o.id)}
                  >
                    {o.title}
                  </button>
                  {!o.active && (
                    <p className="text-meta text-muted-foreground">Archived</p>
                  )}
                </Td>
                <Td>
                  {positions.find((p) => p.id === o.ownerId)?.title ??
                    "Unassigned"}
                </Td>
                <Td>{o.targetPeriod || "Not set"}</Td>
                <Td>
                  <p>{objectiveStatuses[o.lifecycleStatus ?? "not-started"]}</p>
                  <p className="text-meta text-muted-foreground">{d.health}</p>
                </Td>
                <Td>
                  {planning ? (
                    d.percent === null ? (
                      "No delivery basis"
                    ) : (
                      <>
                        <span>
                          {d.completed} / {d.total} complete
                        </span>
                        <p className="text-meta text-muted-foreground">
                          {d.percent}% of direct improvements
                        </p>
                      </>
                    )
                  ) : (
                    "Delivery unavailable"
                  )}
                </Td>
                <Td>
                  {caps.length ? (
                    <>
                      <ul>
                        {caps.slice(0, 2).map((c) => (
                          <li
                            key={c.id}
                            className="max-w-44 truncate"
                            title={c.name}
                          >
                            {c.name}
                          </li>
                        ))}
                      </ul>
                      {caps.length > 2 && (
                        <p className="text-meta text-muted-foreground">
                          +{caps.length - 2} more in details
                        </p>
                      )}
                    </>
                  ) : (
                    "None linked"
                  )}
                </Td>
                <Td>
                  {planning ? (
                    d.direct.length ? (
                      <>
                        <ul>
                          {d.direct.slice(0, 2).map((r) => (
                            <li
                              key={r.id}
                              className="max-w-44 truncate"
                              title={String(r.values.title)}
                            >
                              {String(r.values.title)}
                            </li>
                          ))}
                        </ul>
                        {d.direct.length > 2 && (
                          <p className="text-meta text-muted-foreground">
                            +{d.direct.length - 2} more in details
                          </p>
                        )}
                      </>
                    ) : (
                      "None attributed"
                    )
                  ) : (
                    "Unavailable"
                  )}
                </Td>
              </Tr>
              {open && (
                <tr id={`objective-${o.id}`}>
                  <Td colSpan={7} className="bg-muted/30">
                    <div className="space-y-4 py-2">
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onEdit(o)}
                        >
                          Edit objective
                        </Button>
                      )}
                      <dl className="grid grid-cols-2 gap-4">
                        <div>
                          <dt className="text-meta text-muted-foreground">
                            Desired outcome
                          </dt>
                          <dd>{o.desiredOutcome || "Not recorded"}</dd>
                        </div>
                        <div>
                          <dt className="text-meta text-muted-foreground">
                            Business rationale
                          </dt>
                          <dd>{o.rationale || "Not recorded"}</dd>
                        </div>
                        <div>
                          <dt className="text-meta text-muted-foreground">
                            Outcome confirmation
                          </dt>
                          <dd>{o.outcomeConfirmation || "Not confirmed"}</dd>
                        </div>
                        <div>
                          <dt className="text-meta text-muted-foreground">
                            Committed delivery effort
                          </dt>
                          <dd>
                            {planning
                              ? `${d.knownHours.toLocaleString("en-US")} known hours · ${d.committedCount} approved direct improvements${d.missingHours ? ` · ${d.missingHours} not estimated` : ""}`
                              : "Unavailable"}
                          </dd>
                        </div>
                      </dl>
                      <section>
                        <h3 className="font-medium">
                          Supporting capability maturity
                        </h3>
                        <ul className="mt-1 space-y-1">
                          {caps.map((c) => (
                            <li key={c.id}>
                              <Link
                                className="text-link hover:underline"
                                href={href(`/capabilities?topic=${c.id}`)}
                              >
                                {c.name}
                              </Link>{" "}
                              ·{" "}
                              {c.applicable
                                ? `${c.currentLevel ?? "Not Assessed"} → ${c.targetLevel ?? "No target"}`
                                : "Not applicable"}
                            </li>
                          ))}
                        </ul>
                        {!caps.length && (
                          <p>No supporting capabilities linked.</p>
                        )}
                      </section>
                      <section>
                        <h3 className="font-medium">
                          Directly associated improvements
                        </h3>
                        <ul className="mt-1 space-y-1">
                          {d.direct.map((r) => (
                            <li key={r.id}>
                              <Link
                                className="text-link hover:underline"
                                href={href(
                                  `/roadmap?search=${encodeURIComponent(String(r.values.title))}`,
                                )}
                              >
                                {String(r.values.title)}
                              </Link>{" "}
                              · {String(r.values.status)}
                            </li>
                          ))}
                        </ul>
                        {!d.direct.length && (
                          <p>No direct improvements attributed.</p>
                        )}
                      </section>
                      <section>
                        <h3 className="font-medium">
                          Related improvements through capabilities or
                          deficiencies
                        </h3>
                        <p className="text-meta text-muted-foreground">
                          Context only; excluded from this objective&apos;s
                          progress and effort.
                        </p>
                        <ul>
                          {d.indirect.map((r) => (
                            <li key={r.id}>{String(r.values.title)}</li>
                          ))}
                        </ul>
                        {!d.indirect.length && <p>None recorded.</p>}
                      </section>
                      <section>
                        <h3 className="font-medium">Supporting deficiencies</h3>
                        <ul>
                          {d.deficiencies.map((r) => (
                            <li key={r.id}>
                              {String(r.values.title)} ·{" "}
                              {deficiencyCoverage(r, planning?.rows ?? [])}
                            </li>
                          ))}
                        </ul>
                        {!d.deficiencies.length && <p>None recorded.</p>}
                      </section>
                    </div>
                  </Td>
                </tr>
              )}
            </Fragment>
          );
        })}
        {!objectives.length && (
          <EmptyRow
            colSpan={7}
            title="No objectives to show"
            description="Add a strategic outcome and its supporting capabilities to guide investment decisions."
          />
        )}
      </tbody>
    </DataTable>
  );
}
