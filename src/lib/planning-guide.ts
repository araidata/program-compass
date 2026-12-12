/** Shared, task-oriented instructions. Guidance never creates or assesses records. */
export const planningSteps = [
  {
    id: "assessment",
    title: "Record where you are and where you need to be",
    area: "Domains",
    href: "/capabilities",
    first:
      "Open a domain, record its current maturity, then set a target and explain your rating.",
    steps: [
      "Use Assessment to enter ratings; select a domain to see its maturity path, links and deficiencies. Analysis shows where exposure and gaps coincide.",
      "Current means assessed today; target means the level you want to reach. Leave unknown values unassessed.",
      "Use the Below target and High-exposure gaps figures to filter to the domains that need a plan.",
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
    first: "Add a strategic outcome and its supporting domains.",
    steps: [
      "Describe the outcome you need to protect or enable, and why it matters.",
      "Associate initiatives and set the desired outcome and target period. Domains and resources derive from initiatives.",
      "Attribute initiatives directly to track delivery; confirm the desired outcome before marking Achieved.",
    ],
    result: "A business reason for improving specific domains.",
    next: "/capabilities/planning?view=issue",
    nextLabel: "Describe the deficiencies to address",
  },
  {
    id: "ownership",
    title: "Describe the gap and who will address it",
    area: "Responsibilities & Deficiencies",
    href: "/capabilities/planning?view=issue",
    first:
      "Record each deficiency on the domain's detail panel with why it matters and its risk. Ownership comes from the domain; unresolved and accepted deficiencies set its risk exposure.",
    steps: [
      "Use Deficiencies for a specific gap in a domain. Objectives and initiatives then record which deficiencies they address.",
      "Use Responsibilities for ongoing work: connect the team, position and domain.",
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
      "Record reporting relationships and BAU position allocations. Define execution resources on initiatives.",
      "Record recurring operational work once in Teams & workload, then review delivery feasibility in Capacity Plan.",
    ],
    result:
      "A reusable roster and position structure, with actual vacancies distinguished from available capacity.",
    next: "/workforce?view=teams",
    nextLabel: "Record operational workload",
  },
  {
    id: "capacity",
    title: "Calculate whether you have enough capacity",
    area: "Workforce",
    href: "/workforce?view=teams",
    first:
      "Record operational work against a position or team, using annual hours or the effort calculator.",
    steps: [
      "Record each existing recurring obligation once. Keep implementation and new service operations on their initiatives.",
      "Configure productive hours on positions. Vacancies provide no actual capacity; team work remains visible before hiring.",
      "Use Capacity Plan for delivery and sustaining requirements. Explain proposed staffing in the position justification.",
    ],
    result:
      "One operational workload baseline shared by strategic forecasts, scenarios and staffing requirements.",
    next: "/technology",
    nextLabel: "Review technology needs",
  },
  {
    id: "technology",
    title: "Decide what technology investment is needed",
    area: "Technology",
    href: "/technology",
    first:
      "Record what you already use and which domains it supports before proposing another investment.",
    steps: [
      "Add ownership, deployment, utilization, lifecycle dates, and sourced costs for existing tools.",
      "Explain whether the gap is missing technology, underutilization, staffing, or process.",
      "Compare an investment with optimization, consolidation, replacement, retirement, or managed services. Link the relevant domains and deficiencies.",
    ],
    result:
      "A technology decision justified against existing coverage and alternatives.",
    next: "/roadmap",
    nextLabel: "Create the initiative",
  },
  {
    id: "initiatives",
    title: "Define the work that closes the gap",
    area: "Roadmap",
    href: "/roadmap",
    first:
      "Choose Add initiative and link the domains and deficiencies it addresses, the team effort, and any technology or new positions it needs.",
    steps: [
      "Record effort, outcomes, prerequisites and the impact if it is not done. A desired completion is optional; priority and timing are decided in Planning & Funding.",
      "Status covers both decision and progress: Proposed, Planned, Approved, In progress, Completed. Optional start and completion dates are intended timing for proposed or planned work and commitments once approved.",
      "Record the maturity level the initiative is expected to reach, with a rationale. Switch to Timeline to check dates, prerequisite conflicts and uncovered gaps; see Read and adjust the Roadmap timeline below.",
    ],
    result:
      "A sequenced proposal with resource needs. Completing it does not change actual maturity; reassess the domain after validating the outcome.",
    next: "/roadmap/plan",
    nextLabel: "Compare funding scenarios",
  },
  {
    id: "funding",
    title: "Choose the initiatives, their order and timing",
    area: "Planning & Funding",
    href: "/roadmap/plan",
    first:
      "Choose New scenario, then tick the objectives to take on. Their initiatives, prerequisites and technology come with them.",
    steps: [
      "See which objectives finish on time and which teams are full. Do an objective first, remove one, or add a person to a full team to see what changes.",
      "On Initiatives and dates, change an initiative's dates or priority for this scenario only.",
      "On Staff and funding, enter the funding you have for each year. Changes save on their own.",
      "Duplicate the scenario to try something different, then Compare.",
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
      "Review the scope, assumptions, maturity gaps, capacity, initiatives, annual costs, and unresolved deficiencies.",
      "Follow source links to correct incomplete inputs. Export the filtered CSV or use Print for a leadership pack.",
      "At a review checkpoint, open Domains and choose Capture cycle. Later select that frozen record using Planning cycle, or compare cycles in Domains.",
    ],
    result:
      "A report backed by linked records, plus a repeatable review process.",
    next: "/capabilities",
    nextLabel: "Review Domains",
  },
] as const;

export type PlanningStep = (typeof planningSteps)[number];
