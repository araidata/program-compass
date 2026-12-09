import assert from "node:assert/strict";
import test from "node:test";
import { allocateProposalIds } from "../../src/lib/server/assistant-drafts";
import type { ProposalBatch } from "../../src/lib/domain/assistant";

test("native draft identities are allocated once and client replacements cannot change them", () => {
  const batch: ProposalBatch = {
    version: 1,
    operations: [
      {
        id: "work",
        kind: "initiative",
        recordId: null,
        values: { title: "Work" },
        dependsOn: [],
      },
    ],
  };
  const first = allocateProposalIds(batch, null);
  assert.match(first.operations[0].createId!, /^[\da-f-]{36}$/);
  const next = allocateProposalIds(
    {
      ...first,
      version: 2,
      operations: first.operations.map((o) => ({
        ...o,
        createId: "00000000-0000-0000-0000-000000000001",
      })),
    },
    first,
  );
  assert.equal(next.operations[0].createId, first.operations[0].createId);
  assert.notEqual(
    allocateProposalIds(batch, null).operations[0].createId,
    first.operations[0].createId,
  );
  assert.equal(batch.operations[0].createId, undefined);
});
