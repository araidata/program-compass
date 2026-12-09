import type { CapabilityView } from "./capabilities";
import type { ContextData } from "./context";
import type { FinanceData } from "./finance";
import type { PlanningData, TeamEffort } from "./planning";
import type { WorkforceData } from "./workforce";

export const proposalKinds = [
  "capability",
  "issue",
  "initiative",
  "technology",
  "objective",
  "position",
  "bau",
  "scenario",
  "scenarioDecisions",
  "budgetLine",
] as const;
export type ProposalKind = (typeof proposalKinds)[number];

export type WorkPackage = {
  deliverable: string;
  quantity: number;
  hoursPerUnit: number;
  teamId: string | null;
  pillarId?: string | null;
  positionId?: string | null;
  assumptions: string;
  uncertainty: string;
  frequency: "implementation" | "monthly";
};
export type ProposalOperation = {
  displayTitle?: string;
  id: string;
  kind: ProposalKind;
  recordId: string | null;
  /** Reserved by the application so native scheduling uses the same tie-break before and after acceptance. */
  createId?: string;
  revision?: string;
  values: Record<string, unknown>;
  dependsOn: string[];
  teamEfforts?: TeamEffort[];
  workBreakdown?: WorkPackage[];
};
export type ProposalBatch = {
  version: number;
  operations: ProposalOperation[];
};
export type AssistantSnapshot = {
  planning: PlanningData;
  finance: FinanceData;
  workforce: WorkforceData;
  capabilities: CapabilityView[];
  context: ContextData;
};
