import assert from "node:assert/strict";
import test from "node:test";
import {
  pageRecords,
  referencePage,
  referencePassages,
  safeResearchQuery,
} from "../../src/lib/domain/assistant-context";

test("bulk pages preserve explicit coverage and never truncate silently", () => {
  const rows = Array.from({ length: 27 }, (_, i) => ({
    id: String(i),
    title: `Improvement ${i}`,
  }));
  const first = pageRecords(rows, { offset: 0, limit: 10 });
  assert.equal(first.total, 27);
  assert.equal(first.nextOffset, 10);
  assert.equal(first.complete, false);
  const last = pageRecords(rows, { offset: 20, limit: 10 });
  assert.equal(last.records.length, 7);
  assert.equal(last.nextOffset, null);
  assert.equal(last.complete, false);
  assert.equal(
    pageRecords(rows, { ids: ["3"], offset: 0, limit: 10 }).complete,
    true,
  );
  assert.throws(
    () => pageRecords(rows, { offset: 10000, limit: 10 }),
    /offset/i,
  );
  assert.throws(() => pageRecords(rows, { offset: -1, limit: 100 }));
});

test("reference retrieval returns cited relevant sections within a bounded budget", () => {
  const refs = [
    {
      id: "ref",
      title: "Operating principles",
      sections: [
        { label: "1", text: "Cloud security architecture standards" },
        { label: "2", text: "Email operations" },
      ],
    },
  ];
  const result = referencePassages(refs, "cloud architecture");
  assert.equal(result[0].referenceId, "ref");
  assert.equal(result[0].section, "1");
  assert.equal(result.length, 1);
  assert.equal(referencePassages(refs, "unmatched").length, 0);
});

test("external research takes a bounded explicit query rather than serialized application data", () => {
  assert.equal(
    safeResearchQuery("  cloud security platforms  "),
    "cloud security platforms",
  );
  assert.throws(() => safeResearchQuery("x".repeat(501)));
  assert.throws(() =>
    safeResearchQuery('{"positions":[{"annualSalary":200000}]}'),
  );
  assert.throws(() =>
    safeResearchQuery(
      "Find options for project 2a3e2670-50ac-4473-9b5a-e7d08d032b83",
    ),
  );
  assert.throws(() =>
    safeResearchQuery(
      "Our department's confidential initiative: retire all systems",
      ["retire all systems"],
    ),
  );
  assert.throws(() =>
    safeResearchQuery("Email user@company.example about security"),
  );
  assert.equal(
    safeResearchQuery("Microsoft Defender cloud security pricing", [
      "Internal staffing plan",
    ]),
    "Microsoft Defender cloud security pricing",
  );
});

test("long source passages expose the matching text and can be read to the last character", () => {
  const ref = {
    id: "r",
    title: "Continuity",
    sections: [
      {
        label: "Page 1",
        text:
          "x".repeat(12500) +
          " essential restoration deadline " +
          "q".repeat(2000),
      },
      { label: "Page 2", text: "Final observation" },
    ],
  };
  const result = referencePassages([ref], "restoration deadline")[0];
  assert.ok(result.text.includes("essential restoration deadline"));
  assert.ok(result.characterOffset > 0);
  const first = referencePage(ref),
    second = referencePage(ref, first.nextOffset!, first.nextCharacterOffset!);
  assert.equal(first.nextOffset, 0);
  assert.ok(first.sections[0].text.length <= 10000);
  assert.equal(
    first.sections[0].text + second.sections[0].text,
    ref.sections[0].text,
  );
  const last = referencePage(
    ref,
    second.nextOffset!,
    second.nextCharacterOffset!,
  );
  assert.equal(last.nextOffset, null);
  assert.equal(last.sections[0].text, "Final observation");
  assert.throws(() => referencePage(ref, 0, 999999), /offset/i);
});
test("public research rejects credential material and copied internal sentences without exposing them in errors", () => {
  for (const input of [
    "look up database_url=postgres://db/db",
    "renew bearer AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    "our proposed annual salary is $174,980",
  ]) {
    assert.throws(
      () => safeResearchQuery(input),
      (err) => err instanceof Error && !err.message.includes(input),
    );
  }
  assert.throws(() =>
    safeResearchQuery("Compare BLUE—VAULT: remediation sequencing", [
      "Blue Vault remediation sequencing",
    ]),
  );
  assert.throws(() =>
    safeResearchQuery(
      "options: restore transportation radios within four hours",
      [
        "Our objective is to restore transportation radios within four hours after a complete outage.",
      ],
    ),
  );
  assert.equal(
    safeResearchQuery("API key rotation guidance and public vendor pricing"),
    "API key rotation guidance and public vendor pricing",
  );
});
