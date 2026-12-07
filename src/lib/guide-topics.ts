/**
 * Reference sections for the in-app guide. Plain descriptions of what each
 * screen does; guidance never creates, changes or assesses records.
 */
export type GuideTopic = {
  id: string;
  title: string;
  area: string;
  href: string;
  intro: string;
  groups: { heading: string; items: [term: string, meaning: string][] }[];
};

export const guideTopics: GuideTopic[] = [
  {
    id: "scenarios",
    title: "Plan and compare funding scenarios",
    area: "Planning & Funding",
    href: "/roadmap/plan",
    intro:
      "A scenario is one version of the five-year plan: which improvements, technology and positions you fund, and when. Every scenario draws on the same shared improvement, technology and position records, so editing a scenario never changes those records or any other scenario.",
    groups: [
      {
        heading: "Create and manage a scenario",
        items: [
          [
            "Create scenario",
            "Choose a starting point. Every option except Duplicate starts with existing obligations and authorized positions (filled, vacant or approved for the future). Current Staffing and Funding and Custom Selection stop there, ready for you to add investments. All Planned Investments also includes every active improvement and technology, proposed positions and all Annual Budget lines. Approved Investments adds approved improvements and budget lines with an approved amount. Duplicate Existing Scenario copies another scenario's choices.",
          ],
          [
            "Horizon and fiscal year",
            "Enter the starting fiscal year. The fiscal start month, currency and compensation rules come from Settings. Every scenario covers five years: years 1–3 are detailed and years 4–5 are directional.",
          ],
          [
            "Working scenario",
            "Pick the scenario you are editing from the Working scenario list. Its menu lets you duplicate, rename, archive or restore, set it as the default, or delete it. A pillar scope filters the improvement list; plan totals stay enterprise-wide.",
          ],
          [
            "Saving",
            "Changes are a preview until you choose Save changes; Discard changes returns to the last saved version. Save before switching scenarios or saving a snapshot for reporting, or the unsaved changes are lost.",
          ],
        ],
      },
      {
        heading: "The four tabs",
        items: [
          [
            "Plan",
            "Headline figures, then What this plan needs by fiscal year: plan cost, approved and requested Annual Budget, additional funding required and FTE needed to meet target dates, with the schedule's reason for any late improvement. Below: the improvements in this plan with their priority for this scenario, requirements, effort and calculated finish, then Scenario Maturity and the annual financial outlook. Current staff, existing technology and renewals are counted automatically; competing technology alternatives count once.",
          ],
          [
            "Timeline and capacity",
            "The calculated schedule and team capacity: hours available, operational work, hours planned for improvements and what remains, by year or quarter.",
          ],
          [
            "Outcomes",
            "Planned maturity for each capability at three and five years, the remaining gap, optional annual target overrides, which improvements are selected, which deficiencies the selection covers, and known constraints.",
          ],
          [
            "Compare",
            "Pick two or more scenarios to see three- and five-year cost, the mix of investment and existing expense, known funding shortfall, investments and workforce, and strategic outcomes side by side.",
          ],
        ],
      },
      {
        heading: "Reading the annual financial outlook",
        items: [
          [
            "Committed costs",
            "Personnel (Workforce), renewals (Maintenance & Renewals) and existing technology and services. Every scenario counts them, each is funded through its own source, and none is compared with Annual Budget. Compensation stays hidden until you reveal it.",
          ],
          [
            "New positions",
            "Fully burdened cost of the new positions the selected improvements need, from each position's start. This is a personnel need funded through Workforce.",
          ],
          [
            "New non-personnel spending",
            "Purchases and services the selected improvements and their technology add. Each cost is matched to the Annual Budget plan for its fiscal year automatically and shown as approved, requested and awaiting approval, in a draft budget, or additional funding required (not yet requested). The figure used is the approved amount, then the submitted request, then the source estimate, but never less than the estimate: when the estimate is higher than what is approved or requested, the plan keeps the estimate and the difference shows as additional funding required. Renewals, personnel and existing technology are never matched, so nothing is counted twice.",
          ],
          [
            "Total program budget (known)",
            "The sum of every known cost for the year. If any cost is missing, the total is a known subtotal and is marked incomplete.",
          ],
          [
            "Incremental investment / reduction",
            "How much more or less this scenario costs than the existing baseline. Unknown when baseline costs are incomplete.",
          ],
          [
            "Applicable separate savings",
            "Recorded savings that apply to the year. They are listed separately and are not netted into the costs above.",
          ],
          [
            "Funding surplus / (shortfall)",
            "The optional funding target you enter minus known costs. It is a comparison only and never changes the plan or delays work. A blank target is unknown, not zero, and the surplus or shortfall stays blank.",
          ],
        ],
      },
    ],
  },
  {
    id: "scheduling",
    title: "How the scenario schedule is calculated",
    area: "Planning & Funding",
    href: "/roadmap/plan",
    intro:
      "Each scenario schedules its selected improvements month by month against the time its positions actually have free. Dates move when capacity or a prerequisite is not ready; funding never delays work, so the schedule shows what the plan requires. The schedule is a planning calculation; it never changes the improvement's own dates or anyone's assessment.",
    groups: [
      {
        heading: "Where capacity comes from",
        items: [
          [
            "Positions",
            "Filled positions supply time from the start of the scenario. Vacant and approved positions supply time from their anticipated fill date in Workforce; without one they supply none. A new position needed by a selected improvement supplies time from when that improvement is requested to start, unless the position records its own start.",
          ],
          [
            "Productive hours",
            "Each FTE supplies productive annual hours, spread evenly by month. These hours already allow for leave and administration. They come from the position's own setting in Workforce, then the workforce default in Settings, then 1,500. Scenarios inherit them and cannot override them.",
          ],
          [
            "Recurring work first",
            "Each position's ongoing operational work is taken from its hours before any improvement is scheduled. Only the remaining strategic hours are available for improvements. A vacant position's recurring work still counts, so unmet operational demand stays visible.",
          ],
          [
            "External and vendor teams",
            "In Position productivity and external resources, mark a team as managed, external or vendor. Work assigned to external or vendor teams is not scheduled, because their capacity has not been confirmed.",
          ],
        ],
      },
      {
        heading: "How improvements are placed",
        items: [
          [
            "Order",
            "Committed work goes first: improvements in progress, and approved improvements with both start and end dates. The rest follow by scenario priority, highest first, then by the earlier intended or desired completion.",
          ],
          [
            "Earliest eligible start",
            "The latest of the scenario start, the requested start, the month after every prerequisite finishes, the date required technology becomes available, and the date a required position becomes available.",
          ],
          [
            "Allocation",
            "From the earliest eligible month, the improvement uses each assigned team's or position's remaining hours until its estimated effort is met. Work that does not fit pushes the finish date later.",
          ],
          [
            "Fixed dates",
            "Fixed work is spread across its committed window even if that exceeds capacity. The overrun is shown as a commitment constraint and the item is never called feasible.",
          ],
          [
            "Funding",
            "Funding never delays the schedule. Required technology and new positions are assumed available when the selected improvements need them, so the plan shows the full funding and staffing it takes. Compare the annual totals with your funding figures in the financial outlook.",
          ],
        ],
      },
      {
        heading: "What a scenario decides",
        items: [
          [
            "Target dates",
            "Open an improvement's details to set its scenario start and target completion; its derived technology and positions move with it.",
          ],
          [
            "Priority",
            "Orders work in this scenario only, so alternative plans can sequence differently. Default: the improvement's recorded priority, else the highest priority of its linked objectives.",
          ],
          [
            "Not in this plan period",
            "Keeps the improvement selected but leaves it out of the schedule. Capacity, effort and team settings are inherited from Settings, Workforce and the Roadmap; change them there.",
          ],
        ],
      },
      {
        heading: "Reading the results",
        items: [
          [
            "Headline figures",
            "Staffing counts, available FTE, how many improvements finish by year 3 and year 5, and how many are unscheduled or deferred.",
          ],
          [
            "Resource capacity",
            "For each position or team, by year or quarter: FTE, productive hours, operational hours, strategic hours, hours planned for improvements, remaining hours and utilization.",
          ],
          [
            "Calculated improvement schedule",
            "Intended or committed dates beside the earliest eligible date and the calculated start and finish. Filter by constraint, capability, objective or status.",
          ],
          [
            "Constraints",
            "Capacity: not enough hours within five years. Funding: costs, limits or a hire are unconfirmed. Dependency: a prerequisite is missing, excluded, blocked or circular. Estimate: effort is not estimated. External: the work belongs to an external or vendor team. Commitment: fixed dates conflict with eligibility or capacity. Invalid: dates or links contradict each other.",
          ],
          [
            "Strategic objective dependencies",
            "For each objective, how many supporting improvements are feasible by year 5, and which are outstanding and why.",
          ],
          [
            "Scenario Maturity",
            "Each improvement can record the absolute maturity level it is expected to reach for a capability. That level is recognized from the improvement's feasible finish date in this scenario, and only after its maturity prerequisites are recognized too. A capability's projected level is the higher of its current level and every outcome recognized by then. Projection is not assessment: reassess the capability once the work is validated.",
          ],
        ],
      },
    ],
  },
  {
    id: "timeline",
    title: "Read and adjust the Roadmap timeline",
    area: "Roadmap",
    href: "/roadmap?mode=timeline",
    intro:
      "On Roadmap, choose Timeline to see improvements on a calendar. By default it shows Enterprise planned dates, the dates on the shared improvement records. Choose a scenario in Roadmap planning scenario to see that scenario's calculated schedule instead.",
    groups: [
      {
        heading: "Layout",
        items: [
          [
            "Lanes",
            "At Enterprise scope there is one lane per pillar, taken from the assigned team or else the linked capabilities; within a pillar, one lane per capability. Improvements with no single pillar appear under Cross-cutting.",
          ],
          [
            "Span",
            "Switch between 5 years, 3 years and the first fiscal year by quarter. Years 4 and 5 are shaded as directional.",
          ],
          [
            "Bars",
            "Each bar runs from start to finish. Hover over a bar for its timing, status, delivery, forecast, prerequisites and the improvements that depend on it. Click it to open the improvement.",
          ],
        ],
      },
      {
        heading: "Where the dates come from",
        items: [
          [
            "Committed",
            "Approved or in-progress work with a start and an end date. The calculated scenario schedule keeps these dates fixed.",
          ],
          [
            "Intended",
            "Proposed or planned work with a start and an end date: the strategic timing you intend to present. It does not approve or commit the work. Schedules aim for it and report the achievable finish and the staff needed to meet it.",
          ],
          [
            "Forecast",
            "No dates, so the bar uses the capacity forecast in quarters.",
          ],
          [
            "Desired",
            "No dates or forecast, so the bar uses the target period.",
          ],
          [
            "Unscheduled",
            "None of the above. Improvements with no dates, or dates outside the span, are listed under the timeline as not shown on this view.",
          ],
        ],
      },
      {
        heading: "Bar colours",
        items: [
          ["Committed", "Committed dates on approved or in-progress work."],
          ["Intended timing", "Intended dates on proposed or planned work."],
          ["Timing not committed", "The bar uses forecast or desired timing."],
          ["Complete", "The improvement is marked completed."],
          ["Blocked or deferred", "Blocked, deferred or cancelled."],
          [
            "Past finish",
            "A red marker at the end of a bar: the planned finish has passed, or the forecast misses the desired period.",
          ],
          [
            "Depends on",
            "Arrows run from a prerequisite to the improvement that needs it.",
          ],
        ],
      },
      {
        heading: "Team capacity under the timeline",
        items: [
          [
            "Capacity cells",
            "One row per team and one cell per timeline column: planned improvement hours as a share of the hours the team has free for improvements. The percentage is always shown; colour only reinforces it. A question mark means capacity is unknown, for example a position with no productive hours.",
          ],
          [
            "Where the hours come from",
            "On Enterprise planned dates, planned hours follow each bar's dates and free hours are filled positions × productive hours, less operational work and the upkeep of finished improvements. On a scenario, both come from that scenario's calculated schedule.",
          ],
          [
            "Teams",
            "Choose which teams to show. Teams with planned work are shown until you choose; your choice is remembered on this device, separately for Enterprise and scenarios.",
          ],
          [
            "Details",
            "Open a team, or choose Show details, to see free, planned and shortfall hours (with FTE where productive hours are set), the positions supplying the hours and each improvement's hours by column. Hover a team to pick out its bars.",
          ],
        ],
      },
      {
        heading: "Fixing prerequisite conflicts",
        items: [
          [
            "Conflict list",
            "When an improvement's intended or committed start falls before a prerequisite finishes, it is listed above the timeline with both dates.",
          ],
          [
            "Move to",
            "Shifts the improvement's start and end forward by whole months until it starts after the prerequisite finishes, keeping its duration. This changes the shared improvement record, which is kept in its history. You need edit access.",
          ],
          [
            "Timeline or scenario schedule?",
            "The Enterprise timeline shows the dates people recorded. A scenario schedule shows when the work could happen with that scenario's staff, funding and choices. Use the timeline to keep commitments consistent, and scenarios to test alternatives.",
          ],
        ],
      },
    ],
  },
];
