import { test } from "node:test";
import assert from "node:assert/strict";
import {
  findNavItem,
  findWorkspace,
  navigation,
  workspaces,
} from "../../src/lib/navigation";

test("every business workspace is directly reachable and nested routes select the correct destination", () => {
  for (const path of [
    "/assistant",
    "/objectives/effort",
    "/roadmap/plan",
    "/reports/data",
    "/renewals",
  ]) {
    assert.ok(navigation.some((item) => item.href === path));
    assert.equal(findNavItem(path)?.href, path);
    assert.equal(findNavItem(`${path}/detail`)?.href, path);
  }
  assert.equal(findNavItem("/capabilities")?.href, "/capabilities");
  assert.equal(findNavItem("/")?.href, "/capabilities");
  // Responsibilities & Deficiencies has no tab; its deep links stay under Domains.
  assert.equal(findNavItem("/capabilities/planning")?.href, "/capabilities");
  assert.equal(findNavItem("/roadmapping"), undefined);
});

test("Strategy retains Objectives and exposes Effort Estimates as a distinct section", () => {
  assert.deepEqual(
    workspaces.find((w) => w.id === "strategy")!.items.map((i) => i.href),
    ["/objectives", "/objectives/effort"],
  );
  assert.equal(findNavItem("/objectives/effort")?.title, "Effort Estimates");
});

test("Resources exposes only Workforce and Technology", () => {
  assert.deepEqual(
    workspaces.find((w) => w.id === "resources")!.items.map((i) => i.href),
    ["/workforce", "/technology"],
  );
  assert.equal(findNavItem("/workforce/planning")?.href, "/workforce");
});

test("Technology has its own rail entry and selects it", () => {
  assert.deepEqual(
    workspaces.find((w) => w.id === "technology")!.items.map((i) => i.href),
    ["/technology"],
  );
  assert.equal(findWorkspace("/technology")?.id, "technology");
  assert.equal(findWorkspace("/workforce")?.id, "resources");
  assert.equal(findWorkspace("/guide")?.id, "settings");
});
