/** Shared, task-oriented instructions. Guidance never creates or assesses records. */
export const planningSteps = [
  {
    id: "assessment",
    title: "Record where you are and where you need to be",
    area: "Capabilities",
    href: "/capabilities",
    first:
      "Open a capability, record its current maturity, then set a target and explain your rating.",
    steps: [
      "Use Cards to explore the topics or Assessment to enter ratings. Open a topic for its details and level definitions.",
      "Current means assessed today; target means the level you want to reach. Leave unknown values unassessed.",
      "Record KPI measurements separately. Use Gaps to find the difference between current and target.",
    ],
    result: "An assessed gap you can explain and prioritize.",
    next: "/objectives",
    nextLabel: "Explain which gaps matter to the business",
  },
  {
    id: "context",
    title: "Explain what the business needs",
    area: "Objectives",
    href: "/objectives",
    first: "Add a strategic outcome and its supporting capabilities.",
    steps: [
      "Describe the outcome you need to protect or enable, and why it matters.",
      "Choose supporting capabilities, an accountable position and a target period.",
      "Attribute improvements directly to track delivery; confirm the desired outcome before marking Achieved.",
    ],
    result: "A business reason for improving specific capabilities.",
    next: "/capabilities/planning?view=issue",
    nextLabel: "Describe the deficiencies to address",
  },
  {
    id: "ownership",
    title: "Describe the gap and who will address it",
    area: "Responsibilities & Deficiencies",
    href: "/capabilities/planning?view=issue",
    first:
      "Record each deficiency on the capability's detail panel with why it matters and its risk. Ownership comes from the capability; unresolved and accepted deficiencies set its risk exposure.",
    steps: [
      "Use Deficiencies for a specific gap in a capability. Objectives and improvements then record which deficiencies they address.",
      "Use Responsibilities for ongoing work: connect the team, position and capability.",
      "Reuse the same responsibility across mappings. Add positions in Workforce when an owner is missing.",
    ],
    result: "An owned deficiency with a clear consequence if work is deferred.",
    next: "/workforce",
    nextLabel: "Identify the resources needed",
  },
  {
    id: "positions",
    title: "Record your authorized and planned positions",
    area: "Workforce",
    href: "/workforce",
    first:
      "Add the authorized positions involved in your plan, including vacancies.",
    steps: [
      "Each position has a stable identifier and may be filled, vacant, or proposed. No employee name is needed.",
      "Record reporting relationships and position allocations. Link owners to capabilities and responsibilities.",
      "Then open workload and capacity to calculate whether available productive time can meet the work.",
    ],
    result:
      "A reusable roster and position structure, with actual vacancies distinguished from available capacity.",
    next: "/workforce/planning",
    nextLabel: "Calculate workload and capacity",
  },
  {
    id: "capacity",
    title: "Calculate whether you have enough capacity",
    area: "Workload & capacity",
    href: "/workforce/planning",
    first:
      "Add a sourced work activity, then enter productive hours and dated allocations for the positions doing it.",
    steps: [
      "Describe each activity once. Enter its volume, annual frequency, hours per unit, fixed or project hours, and the basis for your estimate.",
      "Enter productive hours and allocated FTE for the planning year. Vacant positions contribute no actual capacity.",
      "Review demand, capacity, and shortfall. Add coverage constraints separately, then use the justification view to explain a proposed position.",
    ],
    result:
      "A staffing justification tied to work and available time. Missing inputs remain incomplete; NICE roles are not staffing ratios.",
    next: "/technology",
    nextLabel: "Review technology needs",
  },
  {
    id: "technology",
    title: "Decide what technology investment is needed",
    area: "Technology",
    href: "/technology",
    first:
      "Record what you already use and which capabilities it supports before proposing another investment.",
    steps: [
      "Add ownership, deployment, utilization, lifecycle dates, and sourced costs for existing tools.",
      "Explain whether the gap is missing technology, underutilization, staffing, or process.",
      "Compare an investment with optimization, consolidation, replacement, retirement, or managed services. Link the relevant capabilities and deficiencies.",
    ],
    result:
      "A technology decision justified against existing coverage and alternatives.",
    next: "/roadmap",
    nextLabel: "Create the improvement",
  },
  {
    id: "initiatives",
    title: "Define the work that closes the gap",
    area: "Roadmap",
    href: "/roadmap",
    first:
      "Choose Add improvement and link the capabilities and deficiencies it addresses, the team effort, and any technology or new positions it needs.",
    steps: [
      "Record effort, outcomes, prerequisites and the impact if it is not done. A desired completion is optional; priority and timing are decided in Planning & Funding.",
      "Status covers both decision and progress: Proposed, Planned, Approved, In progress, Completed. Optional start and completion dates are intended timing for proposed or planned work and commitments once approved.",
      "Record the maturity level the improvement is expected to reach, with a rationale. Switch to Timeline to check dates, prerequisite conflicts and uncovered gaps; see Read and adjust the Roadmap timeline below.",
    ],
    result:
      "A sequenced proposal with resource needs. Completing it does not change actual maturity; reassess the capability after validating the outcome.",
    next: "/roadmap/plan",
    nextLabel: "Compare funding scenarios",
  },
  {
    id: "funding",
    title: "Choose the improvements, their order and timing",
    area: "Planning & Funding",
    href: "/roadmap/plan",
    first:
      "Create or select a scenario. On Plan, tick the improvements in this plan; their technology, new positions and prerequisites are added automatically.",
    steps: [
      "Set priority per improvement for this scenario, or keep the default from the improvement or its objectives. Mark work Not in this plan period, or set scenario dates in its details.",
      "Read What this plan needs: plan cost, what Annual Budget already approves or requests, additional funding required and FTE needed to meet target dates, with the reasons any improvement is late.",
      "Timeline and capacity shows the calculated schedule; Outcomes the projected maturity. Nothing is stored until you choose Save changes.",
      "Duplicate the scenario to try a different order or timing, then Compare cost, funding need, staffing and outcomes.",
    ],
    result:
      "A five-year plan showing the funding and staffing it takes. Shortfalls, incomplete costs and late work remain visible.",
    next: "/reports",
    nextLabel: "Prepare the leadership report",
  },
  {
    id: "reports",
    title: "Explain the plan and track progress",
    area: "Reports",
    href: "/reports",
    first:
      "Choose an executive or management pack and the scenario you want to explain.",
    steps: [
      "Review the scope, assumptions, maturity gaps, capacity, improvements, annual costs, and unresolved deficiencies.",
      "Follow source links to correct incomplete inputs. Export the filtered CSV or use Print for a leadership pack.",
      "At a review checkpoint, open Capabilities and choose Capture cycle. Later select that frozen record using Planning cycle, or compare cycles in Capabilities.",
    ],
    result:
      "A report backed by linked records, plus a repeatable review process.",
    next: "/",
    nextLabel: "Review the Overview",
  },
] as const;

export type PlanningStep = (typeof planningSteps)[number];
