import test from "node:test";
import assert from "node:assert/strict";
import { teamEffortsInput } from "../../src/lib/domain/planning";
import { improvementLabor } from "../../src/lib/domain/improvements";

const line = {
  teamId: null,
  pillarId: "security",
  positionId: "leader",
  role: "Pillar leader",
  hours: 40,
  startDate: null,
  endDate: null,
  notes: "",
};
test("labor accepts a pillar leader without a team and keeps all hours", () => {
  const parsed = teamEffortsInput.safeParse([line]);
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  const labor = improvementLabor({
    effortHours: 999,
    teamEfforts: parsed.data,
  });
  assert.equal(labor.totalHours, 40);
  assert.equal(labor.lines[0].teamId, "pillar:security");
});
test("labor requires exactly one organizational scope and unique position estimates", () => {
  assert.equal(
    teamEffortsInput.safeParse([{ ...line, teamId: "soc" }]).success,
    false,
  );
  assert.equal(
    teamEffortsInput.safeParse([{ ...line, pillarId: null }]).success,
    false,
  );
  assert.equal(
    teamEffortsInput.safeParse([line, { ...line, hours: 20 }]).success,
    false,
  );
  assert.equal(
    teamEffortsInput.safeParse([
      { ...line, positionId: null },
      { ...line, positionId: null },
    ]).success,
    false,
  );
  assert.equal(
    teamEffortsInput.safeParse([
      line,
      { ...line, pillarId: "engineering", positionId: null },
    ]).success,
    true,
  );
});
