import type { PlanningKind, FieldValue } from "./planning";
import type { MethodValues } from "./methods";
export function newPlanningValues(
  kind: PlanningKind,
  methods: MethodValues,
  day: string,
): Record<string, FieldValue> {
  const base = {
    title: "",
    description: "",
    ownerId: null,
    capabilityIds: [],
  };
  if (kind === "responsibility")
    return {
      ...base,
      source: "",
      functionId: "",
      positionIds: [],
      active: true,
    };
  if (kind === "issue")
    return {
      ...base,
      source: "",
      consequence: "",
      openedDate: day,
      dueDate: null,
      status: "open",
      risk: "Not Assessed",
      initiativeIds: [],
      objectiveIds: [],
    };
  if (kind === "technology")
    return {
      ...base,
      recordType: "need",
      procurementStatus: "considering",
      maintenanceHoursPerMonth: null,
      owningDepartmentId: null,
      payingDepartmentId: null,
      decision: "inventory",
      deploymentState: "unknown",
      retirementDate: null,
      alternativeIds: [],
      vendor: "",
      category: "",
      source: "",
      alternatives: "",
      deficiencyType: "technology",
      state: "proposed",
      coveragePercent: null,
      utilizationPercent: null,
      startDate: null,
      renewalDate: null,
      annualLicenseCost: null,
      annualOperatingCost: null,
      implementationCost: null,
      productOptions: [],
      selectedOption: null,
      currency: methods.currency,
      responsibilityIds: [],
      dependencyIds: [],
    };
  return {
    ...base,
    justification: "",
    outcomes: "",
    deferral: "",
    investmentState: "proposed",
    status: "proposed",
    priority: null,
    expectedMaturity: null,
    maturityRationale: "",
    maturityPrerequisiteIds: [],
    teamId: null,
    targetPeriod: null,
    recurringHoursPerMonth: null,
    enhancementCapabilityIds: [],
    startDate: null,
    endDate: null,
    effortHours: null,
    oneTimeCost: null,
    recurringCost: null,
    currency: methods.currency,
    issueIds: [],
    objectiveIds: [],
    positionIds: [],
    technologyIds: [],
    dependencyIds: [],
  };
}
