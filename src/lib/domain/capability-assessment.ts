import { z } from "zod";
export const coverageOptions = [
  {
    value: "None",
    definition: "Not implemented anywhere within the applicable scope.",
  },
  {
    value: "Limited",
    definition: "Implemented within a small portion of the applicable scope.",
  },
  {
    value: "Partial",
    definition:
      "Implemented across a meaningful portion of the applicable scope, with significant gaps remaining.",
  },
  {
    value: "Substantial",
    definition:
      "Implemented across most of the applicable scope, with limited gaps remaining.",
  },
  {
    value: "Complete",
    definition: "Implemented across the entire applicable scope.",
  },
  {
    value: "Not Applicable",
    definition: "Coverage is not a meaningful measurement for this capability.",
  },
  {
    value: "Unknown",
    definition: "Insufficient information exists to determine coverage.",
  },
] as const;
export const riskOptions = [
  {
    value: "Low",
    definition:
      "Current capability deficiencies present minimal organizational exposure.",
  },
  {
    value: "Moderate",
    definition:
      "Deficiencies create meaningful exposure but are reasonably mitigated by existing safeguards.",
  },
  {
    value: "High",
    definition:
      "Significant deficiencies expose the organization to substantial security, operational, or regulatory consequences.",
  },
  {
    value: "Critical",
    definition:
      "Deficiencies expose the organization to potentially severe consequences, including disruption of critical services, significant data compromise, or public safety impacts.",
  },
  {
    value: "Not Assessed",
    definition: "Risk exposure has not been evaluated.",
  },
] as const;
export const priorityOptions = [
  {
    value: "Low",
    definition: "Improvement is desirable but can reasonably be deferred.",
  },
  {
    value: "Moderate",
    definition:
      "Improvement should be incorporated into normal strategic planning and resource allocation.",
  },
  {
    value: "High",
    definition:
      "Improvement is important to organizational risk reduction, compliance, or strategic objectives and should receive prioritized resources.",
  },
  {
    value: "Critical",
    definition:
      "Improvement requires urgent attention due to significant exposure, mandatory requirements, critical dependencies, or organizational necessity.",
  },
  {
    value: "Not Assigned",
    definition: "Planning priority has not been established.",
  },
] as const;
export const decisionOptions = [
  {
    value: "Maintain",
    definition: "Sustain the existing capability at an appropriate level.",
  },
  {
    value: "Improve",
    definition:
      "Enhance the maturity, coverage, effectiveness, or efficiency of an existing capability.",
  },
  {
    value: "Establish",
    definition: "Create a capability that does not currently exist.",
  },
  {
    value: "Replace",
    definition:
      "Replace an existing technology, process, or delivery approach.",
  },
  {
    value: "Consolidate",
    definition: "Combine overlapping technologies, processes, or services.",
  },
  {
    value: "Retire",
    definition:
      "Discontinue a capability or supporting technology that is no longer required.",
  },
  {
    value: "Defer",
    definition:
      "Postpone improvement or investment based on organizational priorities or constraints.",
  },
  {
    value: "Not Determined",
    definition: "A planning decision has not yet been established.",
  },
] as const;
export const componentStatusOptions = [
  {
    value: "Established",
    definition: "The component is implemented and meets current expectations.",
  },
  {
    value: "Needs Improvement",
    definition: "The component exists but has identifiable deficiencies.",
  },
  {
    value: "Not Established",
    definition: "The component has not been implemented.",
  },
  {
    value: "Not Applicable",
    definition: "The component is outside the applicable organizational scope.",
  },
  {
    value: "Not Assessed",
    definition: "The component has not yet been evaluated.",
  },
] as const;
export const functionalOwners = [
  "CISO",
  "SecOps",
  "SA&E",
  "GRC",
  "IT Operations",
  "Shared ownership",
] as const;
export const operationalOwners = [
  "Executive Leadership",
  "Governance, Risk & Compliance",
  "Security Monitoring / Security Operations",
  "Security Architecture",
  "Security Engineering",
  "Network",
  "Server",
  "Applications",
  "Endpoint",
  "Asset Management",
  "Service Desk",
  "Administration",
  "Other",
  "Shared",
  "Unassigned",
] as const;
export const componentSchema = z
  .object({
    id: z.string().min(1).max(100),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000).nullable(),
    status: z.enum(componentStatusOptions.map((o) => o.value)),
    notes: z.string().trim().max(4000).nullable(),
  })
  .strict();
export const componentsSchema = z
  .array(componentSchema)
  .max(200)
  .refine(
    (v) => new Set(v.map((c) => c.id)).size === v.length,
    "Component IDs must be unique",
  );
export type CapabilityComponent = z.infer<typeof componentSchema>;
