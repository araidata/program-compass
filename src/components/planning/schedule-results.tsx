"use client";
import { laborResourceId } from "@/lib/domain/labor";
import { useState } from "react";
import type { ScenarioSchedule } from "@/lib/domain/scenario-schedule";
import type { PlanningData } from "@/lib/domain/planning";
import type { WorkforceData } from "@/lib/domain/workforce";
import { quarterOf } from "@/lib/domain/improvements";
import { buildRoadmapItems } from "./roadmap-model";
import { RoadmapTimeline } from "./roadmap-timeline";
import { scheduleCapacity } from "@/lib/domain/capacity-strip";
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
import { humanize } from "@/lib/presentation/labels";
const hours = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export function ScheduleResults({
  schedule,
  planning,
  workforce,
  timeline = false,
}: {
  schedule: ScenarioSchedule;
  planning: PlanningData;
  workforce: WorkforceData;
  timeline?: boolean;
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
    previous.productiveHours += p.productiveHours;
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
  const items = timeline
    ? buildRoadmapItems(
        planning.rows,
        {
          fiscalStartMonth: Number(schedule.start.slice(5, 7)),
          currentQ: quarterOf(schedule.start),
          firstFy: Number(schedule.start.slice(0, 4)),
          defaultHoursPerFte: schedule.defaultProductiveHours,
          forecasts: {},
          readiness: {},
          teams: [],
          unassignedHours: 0,
          missingEstimates: 0,
        },
        planning,
        () => [],
      )
        .filter((i) => visible.some((r) => r.id === i.row.id))
        .map((i) => {
          const r = visible.find((r) => r.id === i.row.id)!;
          return {
            ...i,
            fill:
              r.state === "completed"
                ? ("complete" as const)
                : r.feasible
                  ? ("tentative" as const)
                  : ("paused" as const),
            start: r.start,
            end: r.end,
            basis: r.fixed ? "Committed scenario" : "Calculated scenario",
            forecastText: r.end ?? humanize(r.state),
            forecast: undefined,
            flags: r.constraints.map((c) => c.message),
            late: r.late,
          };
        })
    : [];
  return (
    <div className="space-y-4" aria-label="Resource-constrained schedule">
      <InlineNotice>
        Monthly planning uses {hours(schedule.defaultProductiveHours)}{" "}
        productive hours/FTE/year unless a position overrides it. Leave and
        administration are already excluded. Team effort uses residual position
        capacity; resource streams may run independently. Dependencies finish in
        a preceding month. Scenario results do not change source dates or
        assessments. Funding gates conservatively require the selected portfolio
        to fit known annual limits; change investment timing to test a later
        acquisition.
      </InlineNotice>
      <MetricStrip columns={4}>
        <Metric
          label="Staffing"
          value={`${schedule.staffing.filled} filled / ${schedule.staffing.authorized} authorized`}
          detail={`${schedule.staffing.vacant} vacant · ${schedule.staffing.proposed} scenario proposed`}
        />
        <Metric
          label="Available FTE"
          value={hours(annual.fte)}
          detail="Annual average, including dated scenario hires"
        />
        <Metric
          label="Completed by year 3 / 5"
          value={`${schedule.annual[2].completed} / ${schedule.annual[4].completed}`}
        />
        <Metric
          label="Unscheduled / deferred"
          value={`${schedule.improvements.filter((i) => i.state === "unscheduled").length} / ${schedule.improvements.filter((i) => i.state === "deferred").length}`}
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
              label:
                Number(schedule.start.slice(5, 7)) === 1
                  ? `${a.year} calendar/fiscal year`
                  : `${a.year}–${a.year + 1} fiscal period`,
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
            ...(workforce.teams ?? []).map((t) => ({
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
            ...workforce.positions.map((p) => ({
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
        title="Resource capacity"
        description={`Selected period: ${hours(sum("productive"))} productive − ${hours(sum("operational"))} operational − ${hours(sum("allocated"))} improvement = ${hours(sum("remaining"))} remaining hours. Negative remaining hours include operational overload and fixed commitments.`}
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Resource</Th>
              <Th>FTE</Th>
              <Th>Productive h</Th>
              <Th>Operational h</Th>
              <Th>Strategic h</Th>
              <Th>Planned h</Th>
              <Th>Remaining h</Th>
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
                  <Td>{hours(g.fte)}</Td>
                  <Td>{hours(g.productive)}</Td>
                  <Td>{hours(g.operational)}</Td>
                  <Td>{hours(g.productive - g.operational)}</Td>
                  <Td>{hours(g.allocated)}</Td>
                  <Td>
                    {hours(g.remaining)}
                    {g.remaining < 0 && !g.unknown && (
                      <p className="text-meta">
                        Illustrative additional FTE:{" "}
                        {hours(
                          (-g.remaining /
                            (group === "position"
                              ? g.productiveHours
                              : schedule.defaultProductiveHours)) *
                            (quarter ? 4 : 1),
                        )}
                      </p>
                    )}
                  </Td>
                  <Td>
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
          label="Schedule capability"
          value={capability}
          onChange={setCapability}
        >
          {[
            { value: "", label: "All capabilities" },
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
      {timeline && (
        <RoadmapTimeline
          items={items}
          startYear={Number(schedule.start.slice(0, 4))}
          fiscalStartMonth={Number(schedule.start.slice(5, 7))}
          maturityNotes={Object.fromEntries(
            schedule.improvements.map((i) => [
              i.id,
              (schedule.maturity?.capabilities ?? []).flatMap((c) =>
                c.outcomes
                  .filter((o) => o.improvementId === i.id)
                  .map(
                    (o) =>
                      `${c.code}: projected level ${o.level} recognition ${o.date ?? "not established"}${o.issues.length ? `; ${o.issues.join("; ")}` : ""}`,
                  ),
              ),
            ]),
          )}
          today={schedule.start}
          capacity={scheduleCapacity(
            schedule,
            (teamId) =>
              workforce.teams?.find((t) => t.id === teamId)?.name ??
              workforce.pillars.find((x) => `pillar:${x.id}` === teamId)
                ?.name ??
              "Positions without a team",
          )}
          capacityStorageId="scenario-schedule"
          scope={null}
          scopedCapIds={new Set()}
          onOpen={(row) => {
            const element = document.getElementById(`schedule-${row.id}`);
            element?.scrollIntoView({ block: "center" });
            element?.focus();
          }}
        />
      )}
      <Section
        title="Calculated improvement schedule"
        description="Requested dates remain distinct. Fixed demand may exceed capacity and is labelled as a conflict; automatic allocation respects known capacity. Missing external capacity prevents a feasible completion."
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Improvement</Th>
              <Th>Requested / committed</Th>
              <Th>Earliest eligible</Th>
              <Th>Calculated start / finish</Th>
              <Th>Constraints</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((i) => (
              <Tr key={i.id} id={`schedule-${i.id}`} tabIndex={-1}>
                <RowHeader>
                  {i.title}
                  <p className="text-meta font-normal">
                    {humanize(i.state)} ·{" "}
                    {i.fixed ? "Fixed commitment" : "Preferred dates"}
                  </p>
                </RowHeader>
                <Td>
                  {i.requestedStart ?? "No start"}
                  <br />
                  {i.targetEnd ?? "No target"}
                </Td>
                <Td>{i.earliestStart ?? "Unverified"}</Td>
                <Td>
                  {i.start ?? "Unscheduled"}
                  <br />
                  {i.end ?? "Beyond horizon / unverified"}
                  <p className="text-meta">
                    {i.durationMonths == null
                      ? ""
                      : `${i.durationMonths} months`}
                    {i.feasible
                      ? " · Feasible under stated assumptions"
                      : " · Feasibility unverified"}
                  </p>
                </Td>
                <Td>
                  {i.constraints.map((c, n) => (
                    <p key={n}>
                      {humanize(c.type)}: {c.message}
                      {c.hours == null ? "" : ` (${hours(c.hours)} h)`}
                    </p>
                  ))}
                  {i.unmetHours > 0 && (
                    <p>
                      {hours(i.unmetHours)} h unmet · illustrative{" "}
                      {hours(i.unmetHours / schedule.defaultProductiveHours)}{" "}
                      FTE-years, not a staffing recommendation.
                    </p>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </DataTable>
      </Section>
      <Section
        title="Strategic objective dependencies"
        description="Completion support is a projection, not confirmation that an objective or maturity state has been achieved."
      >
        <DataTable>
          <thead>
            <tr>
              <Th>Objective</Th>
              <Th>Supporting improvements feasible by year 5</Th>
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
                    "All linked improvements feasible"}
                  <br />
                  {o.constraints.map(humanize).join(", ")}
                </Td>
              </Tr>
            ))}
            {!schedule.objectives.length && (
              <EmptyRow
                colSpan={3}
                title="No objective links"
                description="Link improvements to existing strategic objectives to evaluate their delivery dependencies."
              />
            )}
          </tbody>
        </DataTable>
      </Section>
    </div>
  );
}
