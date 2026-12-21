import assert from "node:assert/strict";
import test from "node:test";
import {
  grantedApplications,
  signInReason,
} from "../../src/lib/sign-in-reason";

test("only a missing or expired session signs in automatically", () => {
  assert.equal(signInReason("expired"), "auto");
  assert.equal(signInReason(undefined), "signed-out");
  assert.equal(signInReason("anything"), "signed-out");
  assert.equal(signInReason(["expired", "expired"]), "signed-out");
});

test("errors never restart sign-in", () => {
  assert.equal(signInReason("denied", "access_denied"), "denied");
  assert.equal(signInReason("denied", "state_mismatch"), "failed");
  assert.equal(signInReason("denied"), "failed");
  assert.equal(signInReason("expired", "access_denied"), "denied");
  assert.equal(signInReason("unavailable"), "unavailable");
});

test("the menu lists known, granted applications only", () => {
  assert.deepEqual(grantedApplications(true, ["program", "ai", "other"]), [
    "rock",
    "ai",
    "program",
  ]);
  assert.deepEqual(grantedApplications(false, ["program"]), ["program"]);
  assert.deepEqual(grantedApplications(true, undefined), ["rock"]);
});
