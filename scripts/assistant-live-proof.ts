export function validLiveProof(proof: {
  continuing: boolean;
  status: string;
  errors: number;
  beforeVersion: number;
  afterVersion: number;
  newModelSteps: number;
  newSources: number;
  newResults: number;
  kinds: string[];
  positions: number;
  scenarios: number;
  positionCounts: number[];
  refined?: boolean;
}) {
  if (
    proof.status !== "completed" ||
    proof.errors ||
    proof.afterVersion <= proof.beforeVersion ||
    proof.newModelSteps < 1 ||
    proof.newResults < 1 ||
    ![
      "objective",
      "technology",
      "initiative",
      "scenario",
      "scenarioDecisions",
    ].every((kind) => proof.kinds.includes(kind))
  )
    return false;
  return proof.continuing
    ? proof.positions >= 2 &&
        proof.refined === true &&
        proof.scenarios >= 2 &&
        proof.newResults >= 2 &&
        new Set(proof.positionCounts).size >= 2
    : proof.newSources > 0;
}
