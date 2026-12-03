import { assessmentValues } from "../src/lib/domain/workforce-assessment";
export const legacyWorkforceAssessmentTitle =
  "Acme County workforce assessment — revised planning baseline";
export function workforceImportTitle(
  current: string,
  requested: string,
  renameLegacy: boolean,
) {
  return renameLegacy && current === legacyWorkforceAssessmentTitle
    ? requested
    : current;
}
/** Convert the supplied source model without inventing measurements or roster occupancy. */
export function workforceSource(seed: string, spec: string) {
  const raw = JSON.parse(seed);
  for (const s of raw.scenarios)
    s.conditional = s.additional_role_ids.some((id: string) =>
      raw.roles.some(
        (r: { id: string; conditional_fte: number }) =>
          r.id === id && r.conditional_fte > 0,
      ),
    );
  const section = (heading: string, end: string) =>
    spec.split(heading)[1]?.split(end)[0]?.trim() ?? "";
  const roleScope = section(
    "## Role rationale and scope",
    "## Conditional hiring triggers",
  );
  const bullets = roleScope
    .split(/\r?\n/)
    .filter((line) => line.startsWith("- "));
  const prefix: Record<string, string> = {
    ciso: "- CISO",
    deputy: "- Deputy",
    "ops-manager": "- SecOps",
    "senior-analyst": "- SecOps",
    analyst: "- SecOps",
    architect: "- SAE",
    principal: "- SAE",
    engineer: "- SAE",
    cloud: "- SAE",
    "appsec-senior": "- Application",
    "ai-engineer": "- AI Security",
    "grc-manager": "- GRC",
    "grc-senior": "- GRC",
    "grc-analyst": "- GRC",
    "ai-governance": "- GRC",
  };
  for (const r of raw.roles) {
    r.reports_to =
      r.id === "ciso"
        ? null
        : r.id === "deputy"
          ? "ciso"
          : r.pillar === "SecOps" && r.id !== "ops-manager"
            ? "ops-manager"
            : r.pillar === "GRC" && r.id !== "grc-manager"
              ? "grc-manager"
              : "deputy";
    r.management_share = ["ciso", "deputy"].includes(r.id) ? 1 : 0;
    r.protected_strategy_share = r.id === "principal" ? 1 : 0;
    r.justification_basis = [
      "ciso",
      "deputy",
      "ops-manager",
      "grc-manager",
      "sae-manager",
    ].includes(r.id)
      ? "leadership"
      : "capability";
    r.responsibilities =
      bullets.find((line) => prefix[r.id] && line.startsWith(prefix[r.id])) ??
      r.hiring_trigger ??
      r.justification;
  }
  raw.governance = section(
    "## Governance and operating model",
    "## Staffing baseline",
  );
  raw.technology_context = section(
    "## Technology and workload context",
    "## Capacity and justification model",
  );
  return assessmentValues.parse(raw);
}
