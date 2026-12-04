import "server-only";
import { buildImprovementPlan } from "@/lib/domain/improvement-plan";
import { loadPlanning } from "./planning";
import { loadWorkforce } from "./workforce";
import { loadMethods } from "./methods";

export async function loadImprovementPlan(
  today = new Date().toISOString().slice(0, 10),
) {
  const [planning, workforce, methods] = await Promise.all([
    loadPlanning(),
    loadWorkforce(),
    loadMethods(),
  ]);
  return buildImprovementPlan(planning, workforce, methods, today);
}
