"use client";
import type { ResourceSchedule } from "@/lib/domain/resource-schedule";
import { useScope } from "@/components/use-scope";
import { resourceInScope } from "@/lib/domain/context";
import { laborResourceId } from "@/lib/domain/labor";
import { useState } from "react";
import type { ScenarioSchedule } from "@/lib/domain/scenario-schedule";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { summarizeConstraints } from "@/lib/domain/resource-schedule";
import { Section } from "@/components/ui/section";
import { Metric, MetricStrip } from "@/components/ui/metric";
import {
  DataTable,
  Th,
  Td,
  Tr,
  RowHeader,
  EmptyRow,
} from "@/components/ui/table";
import { FilterSelect, Toolbar } from "@/components/ui/toolbar";
import { Badge } from "@/components/ui/badge";
import { InlineNotice } from "@/components/ui/states";
import { readableDate } from "@/lib/domain/report-presentation";
import { humanize } from "@/lib/presentation/labels";
const hours = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function ScheduleResults({
  schedule,
  planning,
  workforce,
}: {
  schedule: ScenarioSchedule;
  planning: PlanningData;
  workforce: WorkforceData;
}) {
  const [year, setYear] = useState("0"),
    [quarter, setQuarter] = useState(""),
    [group, setGroup] = useState("position");
  const [team, setTeam] = useState(""),
    [position, setPosition] = useState(""),
    [constraint, setConstraint] = useState("");
  const [capability, setCapability] = useState(""),
    [objective, setObjective] = useState(""),
    [status, setStatus] = useState("");
  const first = Number(year) * 12 + (quarter ? Number(quarter) * 3 : 0),
    last = first + (quarter ? 3 : 12);
  const scopedResources = schedule.resources.filter(
    (p) => (!team || p.teamId === team) && (!position || p.id === position),
  );
  const groups = new Map<
    string,
    {
      title: string;
      productive: number;
      operational: number;
      allocated: number;
      remaining: number;
      fte: number;
      productiveHours: number;
      unknown: boolean;
    }
  >();
  for (const p of scopedResources) {
    const key = group === "team" ? (p.teamId ?? "unassigned") : p.id;
    const values = p.months.slice(first, last);
    const previous = groups.get(key) ?? {
      title:
        group === "team"
          ? (workforce.teams?.find((t) => t.id === p.teamId)?.name ??
            workforce.pillars.find((x) => `pillar:${x.id}` === p.teamId)
              ?.name ??
            "Unassigned resource")
          : p.title,
      productive: 0,
      operational: 0,
      allocated: 0,
      remaining: 0,
      fte: 0,
      productiveHours: 0,
      unknown: false,
    };
    for (const m of values) {
      previous.productive += m.productive;
      previous.operational += m.operational;
      previous.allocated += m.allocated;
      previous.remaining += m.remaining;
      previous.fte += m.fte / values.length;
    }
    previous.productiveHours += p.productiveHours ?? 0;
    previous.unknown ||= !!p.uncertainty;
    groups.set(key, previous);
  }
  const visible = schedule.improvements.filter((i) => {
    const row = planning.rows.find((r) => r.id === i.id);
    return (
      (!constraint || i.constraints.some((c) => c.type === constraint)) &&
      (!capability ||
        ((row?.values.capabilityIds as string[]) ?? []).includes(capability)) &&
      (!objective ||
        ((row?.values.objectiveIds as string[]) ?? []).includes(objective)) &&
      (!status || row?.values.status === status) &&
      (!team ||
        row?.values.teamId === team ||
        row?.teamEfforts?.some((e) => laborResourceId(e) === team)) &&
      (!position ||
        ((row?.values.positionIds as string[]) ?? []).includes(position) ||
        row?.teamEfforts?.some((e) => e.positionId === position))
    );
  });
  const sum = (key: "productive" | "operational" | "allocated" | "remaining") =>
    [...groups.values()].reduce((s, g) => s + g[key], 0);
  const annual = schedule.annual[Number(year)];
  return (
    <div className="space-y-4" aria-label="Resource-constrained schedule">
      <MetricStrip columns={4}>
        <Metric
          label="Planning boundary staffing"
          value={`${schedule.staffing.filled} filled / ${schedule.staffing.authorized} authorized`}
          detail={`${schedule.staffing.vacant} vacant · ${schedule.staffing.proposed} scenario proposed`}
        />
        <Metric
          label="Available FTE"
          value={hours(annual.fte)}
          detail="Annual average, including dated scenario hires"
        />
        <Metric
          label="Internal work scheduled"
          value={`${schedule.improvements.filter((i) => i.internalScheduled || i.feasible).length} / ${schedule.improvements.filter((i) => i.state !== "deferred").length}`}
        />
        <Metric
          label="External coordination"
          value={
            schedule.improvements.filter((i) =>
              i.constraints.some((c) => c.type === "external"),
            ).length
          }
          detail={`${schedule.improvements.filter((i) => i.constraints.some((c) => c.type === "assignment")).length} need internal assignment`}
        />
      </MetricStrip>
      {schedule.resources
        .filter((p) => p.uncertainty)
        .map((p) => (
          <InlineNotice key={p.id} tone="caution">
            {p.title}: {p.uncertainty}
          </InlineNotice>
        ))}
      <Toolbar>
        <FilterSelect label="Capacity year" value={year} onChange={setYear}>
          {schedule.annual
            .map((a, n) => ({
              value: String(n),
              label: `FY${a.year}`,
            }))
            .map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
        </FilterSelect>
        <FilterSelect
          label="Capacity quarter"
          value={quarter}
          onChange={setQuarter}
        >
          {[
            { value: "", label: "Whole year" },
            ...Array.from({ length: 4 }, (_, n) => ({
              value: String(n),
              label: `Q${n + 1}`,
            })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Capacity grouping"
          value={group}
          onChange={setGroup}
        >
          {[
            { value: "position", label: "By position" },
            { value: "team", label: "By team" },
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Schedule team" value={team} onChange={setTeam}>
          {[
            { value: "", label: "All teams and pillar positions" },
            ...workforce.pillars
              .filter((p) =>
                workforce.positions.some(
                  (x) => !x.teamId && x.pillarId === p.id,
                ),
              )
              .map((p) => ({
                value: `pillar:${p.id}`,
                label: `${p.name} (pillar positions)`,
              })),
            ...(workforce.teams ?? [])
              .filter((t) => schedule.resources.some((r) => r.teamId === t.id))
              .map((t) => ({
                value: t.id,
                label: t.name,
              })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Schedule position"
          value={position}
          onChange={setPosition}
        >
          {[
            { value: "", label: "All positions" },
            ...workforce.positions
              .filter((p) => schedule.resources.some((r) => r.id === p.id))
              .map((p) => ({
                value: p.id,
                label: p.title,
              })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
      </Toolbar>
      <Section
        title="Planning boundary capacity"
        description={`${hours(sum("productive"))} productive hours · ${hours(sum("operational"))} BAU · ${hours(sum("allocated"))} projects · ${hours(sum("remaining"))} remaining. Capacity is specific to each team and skill.`}
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Resource</Th>
              <Th>Productive capacity</Th>
              <Th>BAU workload</Th>
              <Th>Available for projects</Th>
              <Th>Planned projects</Th>
              <Th>Remaining capacity</Th>
              <Th>Utilization</Th>
            </tr>
          </thead>
          <tbody>
            {[...groups].map(([id, g]) => {
              const utilization =
                g.productive > 0
                  ? (g.operational + g.allocated) / g.productive
                  : null;
              const label = g.unknown
                ? "Unknown capacity"
                : g.remaining < -0.001
                  ? "Overallocated"
                  : utilization === null
                    ? "No staffed capacity"
                    : utilization >= 0.999
                      ? "Fully allocated"
                      : utilization >= 0.85
                        ? "Approaching capacity"
                        : "Available";
              return (
                <Tr key={id}>
                  <RowHeader>{g.title}</RowHeader>
                  <Td>{hours(g.productive)}</Td>
                  <Td>{hours(g.operational)}</Td>
                  <Td>{hours(g.productive - g.operational)}</Td>
                  <Td>{hours(g.allocated)}</Td>
                  <Td>{hours(g.remaining)}</Td>
                  <Td>
                    <div
                      className="mb-1.5 flex h-2 w-40 overflow-hidden rounded-full bg-muted"
                      role="img"
                      aria-label={`${hours(g.operational)} BAU hours, ${hours(g.allocated)} project hours, ${hours(Math.max(0, g.remaining))} remaining hours`}
                    >
                      <span
                        className="bg-neutral"
                        style={{
                          width: `${g.productive > 0 ? Math.min(100, Math.max(0, (g.operational / g.productive) * 100)) : 0}%`,
                        }}
                      />
                      <span
                        className={
                          g.remaining < 0 ? "bg-caution" : "bg-primary"
                        }
                        style={{
                          width: `${g.productive > 0 ? Math.min(100, Math.max(0, (g.allocated / g.productive) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                    <Badge tone={g.remaining < 0 ? "caution" : "neutral"}>
                      {label}
                    </Badge>{" "}
                    {utilization === null
                      ? "—"
                      : `${Math.round(utilization * 100)}%`}
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </DataTable>
      </Section>
      <Toolbar>
        <FilterSelect
          label="Schedule constraint"
          value={constraint}
          onChange={setConstraint}
        >
          {[
            { value: "", label: "All constraints" },
            ...[
              "capacity",
              "funding",
              "dependency",
              "estimate",
              "external",
              "assignment",
              "commitment",
              "target",
              "invalid",
              "horizon",
            ].map((s) => ({ value: s, label: humanize(s) })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Schedule domain"
          value={capability}
          onChange={setCapability}
        >
          {[
            { value: "", label: "All domains" },
            ...planning.options.capabilities.map((c) => ({
              value: c.id,
              label: c.label,
            })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Schedule objective"
          value={objective}
          onChange={setObjective}
        >
          {[
            { value: "", label: "All objectives" },
            ...planning.options.objectives.map((o) => ({
              value: o.id,
              label: o.label,
            })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Schedule status"
          value={status}
          onChange={setStatus}
        >
          {[
            { value: "", label: "All statuses" },
            ...[
              "proposed",
              "planned",
              "in-progress",
              "blocked",
              "completed",
              "deferred",
              "cancelled",
            ].map((s) => ({ value: s, label: humanize(s) })),
          ].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
      </Toolbar>
      <Section
        title="Full scenario schedule"
        description="Internal work uses available team capacity. External participation is coordinated separately; completion remains conditional where dependencies are unresolved."
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Initiative</Th>
              <Th>Intended implementation</Th>
              <Th>Internal work schedule</Th>
              <Th>Needs attention</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((i) => (
              <Tr key={i.id} id={`schedule-${i.id}`} tabIndex={-1}>
                <RowHeader>
                  {i.title}
                  <p className="text-meta font-normal">
                    {i.state === "completed"
                      ? "Completed"
                      : i.state === "deferred"
                        ? "Deferred"
                        : i.feasible
                          ? "Scheduled"
                          : i.allocations.length
                            ? "Internal work planned"
                            : "Planning needed"}
                  </p>
                </RowHeader>
                <Td>
                  {readableDate(i.requestedStart)}
                  <br />
                  {readableDate(i.targetEnd)}
                </Td>
                <Td>
                  {i.start ? readableDate(i.start) : "Needs planning"}
                  {(i.end || i.internalEnd) && (
                    <>
                      <br />
                      {readableDate(i.end ?? i.internalEnd)}
                    </>
                  )}
                  {!i.feasible && i.allocations.length > 0 && (
                    <p className="text-meta text-muted-foreground">
                      Overall completion depends on coordination
                    </p>
                  )}
                </Td>
                <Td>
                  {summarizeConstraints(i.constraints).map((c, n) => (
                    <p key={n}>
                      {humanize(c.type)}: {c.message}
                    </p>
                  ))}
                  {!i.constraints.length && (
                    <span className="text-muted-foreground">—</span>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      </Section>
      <Section
        title="Strategic objective dependencies"
        description="Supporting implementation progress across the selected plan."
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Objective</Th>
              <Th>Supporting delivery by plan end</Th>
              <Th>Outstanding / constraints</Th>
            </tr>
          </thead>
          <tbody>
            {schedule.objectives.map((o) => (
              <Tr key={o.id}>
                <RowHeader>{o.title}</RowHeader>
                <Td>
                  {o.completed} / {o.total}
                </Td>
                <Td>
                  {o.outstanding.join(", ") ||
                    "All linked initiatives feasible"}
                  <br />
                  {o.constraints.map(humanize).join(", ")}
                </Td>
              </Tr>
            ))}
            {!schedule.objectives.length && (
              <EmptyRow
                colSpan={3}
                title="No objective links"
                description="Link initiatives to existing strategic objectives to evaluate their delivery dependencies."
              />
            )}
          </tbody>
        </DataTable>
      </Section>
    </div>
  );
}

/** Full workload requirements remain visible even when the existing-resource schedule cannot finish. */
export function ResourceRequirements({
  schedule,
  planning,
  workforce,
}: {
  schedule: ResourceSchedule;
  planning: PlanningData;
  workforce: WorkforceData;
}) {
  const scope = useScope();
  const result = schedule.resourceRequirements;
  if (!result)
    return (
      <InlineNotice>
        Whole-plan resource requirements were not recorded in this capture.
      </InlineNotice>
    );
  const teams = result.teams.filter((t) =>
    resourceInScope(t.teamId, planning, scope?.id ?? null),
  );
  const name = (id: string | null) =>
    workforce.teams?.find((t) => t.id === id)?.name ??
    workforce.pillars.find((p) => `pillar:${p.id}` === id)?.name ??
    "Unassigned work";
  const total = (
    key:
      | "implementationHours"
      | "scheduledHours"
      | "unscheduledHours"
      | "ongoingHoursPerMonth",
  ) => hours(teams.reduce((n, t) => n + t[key], 0));
  return (
    <Section
      title={`Resource requirements � ${result.years} years`}
      description="All required implementation is counted, including work awaiting prerequisites or capacity. Demand follows organizational scope; available supply follows the saved planning boundary."
    >
      <p className="text-dense">
        {total("implementationHours")} implementation hours �{" "}
        {total("scheduledHours")} allocated � {total("unscheduledHours")} not
        allocated � {total("ongoingHoursPerMonth")} ongoing hours/month when the
        plan is operational.
      </p>
      <DataTable caption="Complete plan resource requirements">
        <thead>
          <Tr>
            <Th>Team</Th>
            <Th align="right">Implementation h</Th>
            <Th align="right">Not allocated h</Th>
            <Th align="right">Ongoing h/mo</Th>
            <Th align="right">Additional FTE, at least</Th>
            <Th align="right">Whole positions, at least</Th>
          </Tr>
        </thead>
        <tbody>
          {teams.map((t) => (
            <Tr key={t.teamId ?? "none"}>
              <Td>
                {name(t.teamId)}
                {t.additionalFte === null && (
                  <span className="block text-meta text-caution">
                    {t.managed
                      ? "Confirm productive hours / staffing assumptions"
                      : "Outside planning boundary or unassigned: confirm availability"}
                  </span>
                )}
              </Td>
              <Td align="right">{hours(t.implementationHours)}</Td>
              <Td align="right">{hours(t.unscheduledHours)}</Td>
              <Td align="right">{hours(t.ongoingHoursPerMonth)}</Td>
              <Td align="right">
                {t.additionalFte === null
                  ? "Unknown"
                  : t.additionalFte.toLocaleString("en-US", {
                      maximumFractionDigits: 2,
                    })}
              </Td>
              <Td align="right">{t.minimumPositions ?? "Unknown"}</Td>
            </Tr>
          ))}
        </tbody>
      </DataTable>
      {!result.complete && (
        <InlineNotice tone="caution">
          The staffing total is incomplete. Confirm the indicated team
          availability, ownership, productive hours and any missing effort
          estimates; unknown requirements are not zero.
        </InlineNotice>
      )}
      <p className="text-meta text-muted-foreground">
        FTE uses {schedule.defaultProductiveHours ?? "unknown"} productive hours
        per additional full-time position per year. FTE is a lower bound: the
        greater of the full implementation/recorded operating deficit averaged
        over this period and the ongoing run-rate deficit at the end. BAU and
        existing supply are deducted once. Unknown contributors are not zero.
        Use Add headcount to verify dependency timing, named roles and hiring
        dates; these minimums do not guarantee completion within three years.
      </p>
    </Section>
  );
}
