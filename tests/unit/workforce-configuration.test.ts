import assert from "node:assert/strict";
import test from "node:test";
import {
  capacityConfiguration,
  emptyWorkforceConfiguration,
  productiveHours,
} from "../../src/lib/domain/workforce-configuration";
import { teamEffortsInput } from "../../src/lib/domain/planning";

test("workforce configuration keeps unknown hours unknown and rejects impossible deductions", () => {
  assert.equal(productiveHours(emptyWorkforceConfiguration.capacity), null);
  const values = {
    gross_hours: 2080,
    holidays: 80,
    vacation: 160,
    sick: 40,
    training: 80,
    administration: 220,
  };
  assert.equal(productiveHours(values), 1500);
  assert.equal(
    capacityConfiguration.safeParse({ ...values, administration: 3000 })
      .success,
    false,
  );
  assert.equal(
    capacityConfiguration.safeParse({ ...values, gross_hours: -1 }).success,
    false,
  );
});

test("labor identities distinguish identical position titles and reject duplicate assignments", () => {
  const line = {
    teamId: "team",
    role: "Architect",
    hours: 120,
    startDate: null,
    endDate: null,
    notes: "",
  };
  assert.equal(
    teamEffortsInput.safeParse([
      { ...line, positionId: "slot-1" },
      { ...line, positionId: "slot-2" },
    ]).success,
    true,
  );
  assert.equal(
    teamEffortsInput.safeParse([
      { ...line, positionId: "slot-1" },
      { ...line, positionId: "slot-1" },
    ]).success,
    false,
  );
  assert.equal(
    teamEffortsInput.safeParse([
      { ...line, positionId: null },
      { ...line, positionId: null },
    ]).success,
    false,
  );
});
