"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/metric";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { DataTable, Th, Td, Tr, EmptyRow } from "@/components/ui/table";
import { useMethods } from "@/components/planning/method-provider";
import { useScope } from "@/components/use-scope";
import { useHistorical } from "@/components/planning/historical-provider";
import { AssistantLink } from "@/components/assistant/assistant-link";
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
  capabilities,
  planning,
  timing,
  canEdit,
  onEdit,
  asOf,
}: {
  objectives: Objective[];
  capabilities: CapabilityView[];
  planning: PlanningData | null;
  timing?: { id: string; start: string | null; end: string | null }[];
  canEdit: boolean;
  onEdit: (o: Objective) => void;
  asOf: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const methods = useMethods();
  const scope = useScope();
  const historical = useHistorical();
  const href = (path: string) =>
    withCycle(withScope(path, scope), historical?.cycleId ?? null);
  const objective = objectives.find((o) => o.id === selected);
  const delivery = (o: Objective) =>
    objectiveDelivery(
      o,
      planning,
      asOf,
      methods.values.fiscalStartMonth,
      timing,
      scope?.id ?? null,
    );
  const participants = (o: Objective) => {
    const r = delivery(o).resources;
    return (
      [
        ...r.pillarIds.map(
          (id) =>
            planning?.options.pillars?.find((p) => p.id === id)?.label ?? id,
        ),
        ...r.teamIds.map(
          (id) =>
            planning?.options.teams?.find((t) => t.id === id)?.label ??
            planning?.options.functions.find((t) => t.id === id)?.label ??
            id,
        ),
        ...r.positionIds.map(
          (id) =>
            planning?.options.positions.find((p) => p.id === id)?.label ?? id,
        ),
      ].join(" · ") || "No initiative resources specified"
    );
  };
  const details = objective ? (
    <ObjectiveDetails
      objective={objective}
      d={delivery(objective)}
      caps={capabilities.filter((c) =>
        delivery(objective).capabilityIds.includes(c.id),
      )}
      planning={planning}
      href={href}
    />
  ) : null;
  return (
    <>
      <style>{`@media print { body:has([data-objective-panel]) [data-slot="sheet-overlay"] { display: none !important; } }`}</style>
      <DataTable
        caption="Strategic objectives"
        tableClassName="table-fixed [&_th]:whitespace-normal"
      >
        <thead>
          <tr>
            <Th className="w-[24%]">Objective</Th>
            <Th className="w-[14%]">Participating resources</Th>
            <Th className="w-[9%]">Target period</Th>
            <Th className="w-[13%]">Delivery status</Th>
            <Th className="w-[14%]">Progress</Th>
            <Th className="w-[13%]">Supporting domains</Th>
            <Th className="w-[13%]">Direct initiatives</Th>
          </tr>
        </thead>
        <tbody>
          {objectives.map((o) => {
            const d = delivery(o);
            const count = capabilities.filter((c) =>
              d.capabilityIds.includes(c.id),
            ).length;
            return (
              <Tr key={o.id} id={`objective-${o.id}`}>
                <Td>
                  <button
                    className="text-left font-medium text-link hover:underline"
                    aria-haspopup="dialog"
                    onClick={() => setSelected(o.id)}
                  >
                    {o.title}
                  </button>
                  {!o.active && (
                    <p className="text-meta text-muted-foreground">Archived</p>
                  )}
                </Td>
                <Td>{participants(o)}</Td>
                <Td>{o.targetPeriod || "Not set"}</Td>
                <Td>
                  <p>{objectiveStatuses[o.lifecycleStatus ?? "not-started"]}</p>
                  <p className="text-meta text-muted-foreground">{d.health}</p>
                </Td>
                <Td>
                  {!planning ? (
                    "Delivery unavailable"
                  ) : d.percent === null ? (
                    "No delivery basis"
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="font-medium">{d.percent}%</span>
                        <span className="text-meta text-muted-foreground">
                          {d.completed} / {d.total}
                        </span>
                      </div>
                      <ProgressBar
                        value={d.percent}
                        max={100}
                        label={o.title + " delivery completion"}
                      />
                      <span className="sr-only">
                        {d.completed} / {d.total} complete
                      </span>
                    </div>
                  )}
                </Td>
                <Td>
                  <span aria-label={count + " supporting domains"}>
                    {count}
                  </span>
                </Td>
                <Td>
                  {planning ? (
                    <span
                      aria-label={
                        d.direct.length + " directly associated initiatives"
                      }
                    >
                      {d.direct.length}
                    </span>
                  ) : (
                    "Unavailable"
                  )}
                </Td>
              </Tr>
            );
          })}
          {!objectives.length && (
            <EmptyRow
              colSpan={7}
              title="No objectives to show"
              description="Add a strategic outcome and its supporting domains to guide investment decisions."
            />
          )}
        </tbody>
      </DataTable>
      <Sheet
        open={!!objective}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent
          data-objective-panel=""
          side="right"
          className="gap-0 overflow-hidden p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[min(1040px,85vw)]"
        >
          {objective && (
            <>
              <header className="shrink-0 border-b border-hairline px-6 pt-5 pb-4 pr-14">
                <p className="text-meta text-muted-foreground">
                  Strategic objective
                </p>
                <SheetTitle className="mt-1">{objective.title}</SheetTitle>
                <SheetDescription className="mt-2">
                  {participants(objective)} ·{" "}
                  {objective.targetPeriod || "Target period not set"} ·{" "}
                  {
                    objectiveStatuses[
                      objective.lifecycleStatus ?? "not-started"
                    ]
                  }
                </SheetDescription>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto p-6">
                {details}
              </div>
              <footer className="flex shrink-0 items-center gap-2 border-t border-hairline px-6 py-3">
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelected(null);
                      onEdit(objective);
                    }}
                  >
                    Edit objective
                  </Button>
                )}
                {!historical && (
                  <AssistantLink
                    kind="objective"
                    recordId={objective.id}
                    title={objective.title}
                  />
                )}
              </footer>
            </>
          )}
        </SheetContent>
      </Sheet>
      {objective && (
        <section
          className="print-only mt-4"
          aria-label="Selected objective details"
        >
          <h2 className="mb-3 font-semibold">{objective.title}</h2>
          <ObjectiveDetails
            objective={objective}
            d={delivery(objective)}
            caps={capabilities.filter((c) =>
              delivery(objective).capabilityIds.includes(c.id),
            )}
            planning={planning}
            href={href}
            print
          />
        </section>
      )}
    </>
  );
}

function ObjectiveDetails({
  objective,
  d,
  caps,
  planning,
  href,
  print = false,
}: {
  objective: Objective;
  d: ReturnType<typeof objectiveDelivery>;
  caps: CapabilityView[];
  planning: PlanningData | null;
  href: (path: string) => string;
  print?: boolean;
}) {
  const related = (
    <>
      <p className="text-meta text-muted-foreground">
        Context only; excluded from this objective&apos;s progress and effort.
      </p>
      <ul>
        {d.indirect.map((r) => (
          <li key={r.id}>{String(r.values.title)}</li>
        ))}
      </ul>
      {!d.indirect.length && <p>None recorded.</p>}
    </>
  );
  return (
    <div className="space-y-5 text-dense">
      <dl className="grid grid-cols-2 gap-4">
        <div>
          <dt className="text-meta text-muted-foreground">
            Completion statement
          </dt>
          <dd>{objective.completionStatement || "Not recorded"}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">Responsible team</dt>
          <dd>
            {planning?.options.teams?.find(
              (t) => t.id === objective.responsibleTeamId,
            )?.label ?? "Not recorded"}
          </dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">Desired outcome</dt>
          <dd>{objective.desiredOutcome || "Not recorded"}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">
            Business rationale
          </dt>
          <dd>{objective.rationale || "Not recorded"}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">
            Outcome confirmation
          </dt>
          <dd>{objective.outcomeConfirmation || "Not confirmed"}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">
            Committed delivery effort
          </dt>
          <dd>
            {planning
              ? `${d.knownHours.toLocaleString("en-US")} known hours · ${d.committedCount} approved direct initiatives${d.missingHours ? ` · ${d.missingHours} not estimated` : ""}`
              : "Unavailable"}
          </dd>
        </div>
      </dl>
      <section>
        <h3 className="font-medium">
          Initiative resource requirements and timing
        </h3>
        <p>
          {d.resourceHours.toLocaleString("en-US")} known hours
          {d.missingResourceHours
            ? ` · ${d.missingResourceHours} initiatives not estimated`
            : ""}
        </p>
        <p>
          Initiative timing (committed, intended or forecast):{" "}
          {d.startDate ?? "Not set"} →{" "}
          {d.endDate ?? "Completion not fully scheduled"}
          {d.unscheduledCount
            ? ` · ${d.unscheduledCount} with incomplete timing`
            : ""}
        </p>
        <p>
          {[
            ...d.resources.pillarIds.map(
              (id) =>
                planning?.options.pillars?.find((p) => p.id === id)?.label ??
                id,
            ),
            ...d.resources.teamIds.map(
              (id) =>
                planning?.options.teams?.find((t) => t.id === id)?.label ?? id,
            ),
            ...d.resources.positionIds.map(
              (id) =>
                planning?.options.positions.find((p) => p.id === id)?.label ??
                id,
            ),
            ...d.resources.roles,
          ].join(" · ") || "No initiative resources specified"}
        </p>
      </section>
      <section>
        <h3 className="font-medium">Supporting domain maturity</h3>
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
        {!caps.length && <p>No supporting domains linked.</p>}
      </section>
      <section>
        <h3 className="font-medium">Directly associated initiatives</h3>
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
        {!d.direct.length && <p>No direct initiatives attributed.</p>}
      </section>
      {print ? (
        <section>
          <h3 className="font-medium">
            Related initiatives through domains or deficiencies
          </h3>
          {related}
        </section>
      ) : (
        <details className="border-t border-hairline pt-3">
          <summary className="cursor-pointer font-medium">
            Related initiatives through domains or deficiencies (
            {d.indirect.length})
          </summary>
          {related}
        </details>
      )}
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
  );
}
