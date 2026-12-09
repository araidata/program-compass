import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { db } from "../src/lib/server/db";
import {
  saveWorkforce,
  deleteWorkforce,
  loadWorkforce,
} from "../src/lib/server/workforce";
import {
  loadPlanning,
  savePlanningInTransaction,
} from "../src/lib/server/planning";
import { readBundle } from "../src/lib/server/exchange-core";
import { persistSpreadsheetPlan } from "../src/lib/server/spreadsheet-persistence";
import { compileSpreadsheet } from "../src/lib/domain/spreadsheet-import";
import {
  spreadsheetFormat,
  spreadsheetVersion,
  type SpreadsheetRow,
} from "../src/lib/domain/spreadsheet-contract";
import { validateRestoredData } from "../src/lib/server/exchange-validation";

import { emptyWorkforceConfiguration } from "../src/lib/domain/workforce-configuration";
import { defaultMethodValues } from "../src/lib/domain/methods";
import { Prisma } from "../src/generated/prisma/client";

if (
  process.env.RUN_DATABASE_TESTS !== "true" ||
  process.env.DATABASE_ENVIRONMENT !== "development" ||
  process.env.DATABASE_URL !== process.env.DIRECT_URL ||
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.DATABASE_URL ?? "https://invalid").hostname,
  )
)
  throw new Error(
    "Organization integrity fixtures require an isolated loopback database",
  );
const client = db();
after(() => client.$disconnect());

// Keep test fixture creation, application writes and verification in one rolled-back transaction.
const rollback = new Error("Fixture verified");
async function isolated(work: (tx: Prisma.TransactionClient) => Promise<void>) {
  await assert.rejects(
    client.$transaction(
      async (tx) => {
        await work(tx);
        throw rollback;
      },
      { timeout: 90000 },
    ),
    (err) => {
      if (err !== rollback) throw err;
      return true;
    },
  );
}
async function hierarchy(tx: Prisma.TransactionClient) {
  const old = await tx.pillar.create({
    data: { key: randomUUID(), name: randomUUID() },
  });
  const next = await tx.pillar.create({
    data: { key: randomUUID(), name: randomUUID() },
  });
  const team = await tx.organizationalFunction.create({
    data: { name: "Named team", pillarId: old.id },
  });
  const person = await tx.position.create({
    data: {
      title: "Named person",
      teamId: team.id,
      pillarId: old.id,
      status: "filled",
      fte: 1,
    },
  });
  const initiative = await tx.initiative.create({
    data: {
      title: "Named work",
      teamId: team.id,
      description: "",
      justification: "",
      outcomes: "",
      deferral: "",
      effortHours: 120,
    },
  });
  const effort = await tx.initiativeTeamEffort.create({
    data: {
      initiativeId: initiative.id,
      teamId: team.id,
      positionId: person.id,
      hours: 104,
      notes: "Named effort",
      role: "",
    },
  });
  return { old, next, team, person, initiative, effort };
}
test("a populated team moves with its positions, named labor, team lead and BAU", () =>
  isolated(async (tx) => {
    const { next, team, person, effort } = await hierarchy(tx);
    const bau = await tx.bauWork.create({
      data: { positionId: person.id, title: "Operations", hoursPerYear: 10 },
    });
    const led = await tx.organizationalFunction.update({
      where: { id: team.id },
      data: { leadPositionId: person.id },
    });
    await saveWorkforce(
      null,
      team.id,
      {
        kind: "team",
        revision: led.updatedAt.toISOString(),
        values: {
          name: team.name,
          pillarId: next.id,
          leadPositionId: person.id,
          description: "",
          active: true,
        },
      },
      tx,
    );
    assert.equal(
      (await tx.position.findUniqueOrThrow({ where: { id: person.id } }))
        .pillarId,
      next.id,
    );
    assert.equal(
      (
        await tx.organizationalFunction.findUniqueOrThrow({
          where: { id: team.id },
        })
      ).leadPositionId,
      person.id,
    );
    assert.deepEqual(
      await tx.initiativeTeamEffort.findUniqueOrThrow({
        where: { id: effort.id },
      }),
      effort,
    );
    assert.deepEqual(
      await tx.bauWork.findUniqueOrThrow({ where: { id: bau.id } }),
      bau,
    );
  }));
test("a team move retains its old pillar leader until explicitly reassigned", () =>
  isolated(async (tx) => {
    const { old, next, team, person } = await hierarchy(tx);
    await tx.pillar.update({
      where: { id: old.id },
      data: { leadPositionId: person.id },
    });
    await assert.rejects(
      saveWorkforce(
        null,
        team.id,
        {
          kind: "team",
          revision: team.updatedAt.toISOString(),
          values: {
            name: team.name,
            pillarId: next.id,
            description: "",
            active: true,
          },
        },
        tx,
      ),
      /leadership|leader/i,
    );
    assert.equal(
      (await tx.position.findUniqueOrThrow({ where: { id: person.id } }))
        .pillarId,
      old.id,
    );
  }));
test("a position move or elimination identifies incompatible named initiative labor", () =>
  isolated(async (tx) => {
    const { old, next, person, initiative, effort } = await hierarchy(tx);
    const workforce = (await loadWorkforce(tx))!;
    const { id, revision, statusReview, ...values } = workforce.positions.find(
      (x) => x.id === person.id,
    )!;
    void statusReview;
    for (const patch of [
      { teamId: null, pillarId: old.id },
      { status: "eliminated" as const },
    ])
      await assert.rejects(
        saveWorkforce(
          null,
          id,
          { kind: "position", revision, values: { ...values, ...patch } },
          tx,
        ),
        new RegExp(initiative.id),
      );
    const direct = await tx.position.update({
      where: { id },
      data: { teamId: null },
    });
    await tx.initiativeTeamEffort.update({
      where: { id: effort.id },
      data: { teamId: null, pillarId: old.id },
    });
    await assert.rejects(
      saveWorkforce(
        null,
        id,
        {
          kind: "position",
          revision: direct.updatedAt.toISOString(),
          values: { ...values, teamId: null, pillarId: next.id },
        },
        tx,
      ),
      new RegExp(initiative.id),
    );
  }));
test("restore checks custom pillars, team fields, leader membership and named labor eligibility", () =>
  isolated(async (tx) => {
    const { old, next, team, person } = await hierarchy(tx);
    await tx.capability.create({
      data: {
        code: randomUUID(),
        name: "Unclassified",
        catalogue: "synthetic",
        groupCode: "custom",
      },
    });
    const classified = await tx.capability.create({
      data: {
        code: randomUUID(),
        name: "Custom Domain",
        catalogue: "synthetic",
        groupCode: "custom",
        pillars: { create: { pillarId: next.id } },
      },
    });
    const bundle = await readBundle(tx);
    const workforce = await loadWorkforce(tx);
    assert.ok(
      [old, next].every((p) =>
        workforce?.pillars.some((row) => row.id === p.id),
      ),
    );
    await validateRestoredData(tx, bundle);
    assert.deepEqual(
      (
        await tx.capabilityPillar.findMany({
          where: { capabilityId: classified.id },
        })
      ).map((row) => row.pillarId),
      [next.id],
    );
    await tx.organizationalFunction.update({
      where: { id: team.id },
      data: { name: "  " },
    });
    await assert.rejects(validateRestoredData(tx, bundle));
    const other = await tx.position.create({
      data: { title: "Other", pillarId: next.id, status: "filled", fte: 1 },
    });
    await tx.organizationalFunction.update({
      where: { id: team.id },
      data: { name: team.name, leadPositionId: other.id },
    });
    await assert.rejects(validateRestoredData(tx, bundle), /leader/i);
    await tx.organizationalFunction.update({
      where: { id: team.id },
      data: { leadPositionId: null },
    });
    await tx.position.update({
      where: { id: person.id },
      data: { status: "eliminated" },
    });
    await assert.rejects(validateRestoredData(tx, bundle), /labor/i);
  }));
test("initiative audit stores the persisted reconciled labor summary and normalized lines", () =>
  isolated(async (tx) => {
    const { initiative } = await hierarchy(tx);
    const before = (await loadPlanning(tx)).rows.find(
      (r) => r.id === initiative.id,
    )!;
    await savePlanningInTransaction(
      tx,
      null,
      "initiative",
      initiative.id,
      before.values,
      before.revision,
      before.teamEfforts!.map((line) => ({
        ...line,
        role: "Pasted role",
        recurringHoursPerMonth: 3,
      })),
    );
    const after = (await loadPlanning(tx)).rows.find(
      (r) => r.id === initiative.id,
    )!;
    const event = await tx.changeEvent.findFirstOrThrow({
      where: { entityId: initiative.id, action: "initiative.updated" },
    });
    const details = event.details as { after: unknown; teamEfforts: unknown };
    assert.deepEqual(details.after, after.values);
    assert.deepEqual(details.teamEfforts, after.teamEfforts);
    // An unrelated subsequent edit must describe the saved line, even after a position rename.
    await tx.position.update({
      where: { id: after.teamEfforts![0].positionId! },
      data: { title: "Renamed person" },
    });
    await savePlanningInTransaction(
      tx,
      null,
      "initiative",
      initiative.id,
      { ...after.values, title: "Edited title" },
      after.revision,
    );
    const events = await tx.changeEvent.findMany({
      where: { entityId: initiative.id, action: "initiative.updated" },
    });
    const renamed = events
      .map(
        (e) =>
          e.details as {
            after: { title: string };
            teamEfforts: { role: string }[];
          },
      )
      .find((d) => d.after.title === "Edited title");
    const persisted = await tx.initiativeTeamEffort.findFirstOrThrow({
      where: { initiativeId: initiative.id },
    });
    assert.equal(renamed?.teamEfforts[0].role, persisted.role);
  }));

for (const mixed of [false, true]) {
  test(`spreadsheet ${mixed ? "mixed" : "create-only"} audit uses each final persisted record without changing the reviewed preview`, () =>
    isolated(async (tx) => {
      const { team, person, old, initiative } = await hierarchy(tx);
      const saved = (await loadPlanning(tx)).rows.find(
        (r) => r.id === initiative.id,
      )!;
      const rows: SpreadsheetRow[] = [
        {
          sheet: "Initiatives",
          row: 6,
          cells: { key: "added", title: "Imported work" },
        },
        {
          sheet: "Labor",
          row: 6,
          cells: {
            record: "added",
            action: "Add/Update",
            teamId: team.id,
            positionId: person.id,
            hours: 5,
          },
        },
      ];
      if (mixed)
        rows.push({
          sheet: "Initiatives",
          row: 7,
          cells: {
            id: initiative.id,
            revision: saved.revision,
            title: "Updated work",
          },
        });
      const plan = compileSpreadsheet(
        {
          format: spreadsheetFormat,
          version: spreadsheetVersion,
          kind: "planning",
          namespace: randomUUID(),
          rows,
        },
        {
          rows: [saved],
          capabilities: [],
          positions: [person],
          teams: [team],
          pillars: [old],
          objectives: [],
          currency: "USD",
        },
      );
      const reviewed = structuredClone(plan);
      await persistSpreadsheetPlan(tx, plan, null);
      assert.deepEqual(plan, reviewed);
      const actual = (await loadPlanning(tx)).rows;
      for (const change of plan.changes) {
        const action = change.action === "create" ? "created" : "updated";
        const record = actual.find((r) => r.id === change.id)!;
        const event = await tx.changeEvent.findFirstOrThrow({
          where: { entityId: change.id, action: "initiative." + action },
        });
        const details = event.details as {
          after: unknown;
          before: unknown;
          source: string;
        };
        assert.equal(details.source, "spreadsheet");
        assert.deepEqual(details.before, change.before);
        assert.deepEqual(details.after, record);
        if (action === "updated") assert.equal(record.values.effortHours, 104);
      }
    }));
}

test("team, position and department deletion protects live references and planning assumptions", async () => {
  const old = await client.pillar.create({
    data: { key: randomUUID(), name: randomUUID() },
  });
  const team = await client.organizationalFunction.create({
    data: { name: randomUUID(), pillarId: old.id },
  });
  const person = await client.position.create({
    data: { title: randomUUID(), fte: 1 },
  });
  const department = await client.workforceDepartment.create({
    data: { name: randomUUID() },
  });
  const method = await client.planningMethodVersion.create({
    data: {
      values: defaultMethodValues,
      basis: "integrity fixture",
      effectiveDate: new Date(),
    },
  });
  const scenario = await client.planningScenario.create({
    data: {
      title: randomUUID(),
      kind: "test",
      source: "test",
      methodVersionId: method.id,
      startYear: 2026,
      fiscalStartMonth: 1,
      currency: "USD",
      assumptions: JSON.stringify({
        planningBoundary: {
          kind: "department",
          id: department.id,
          sharedPositions: [{ positionId: person.id, allocation: 0.5 }],
        },
      }),
    },
  });
  const initiative = await client.initiative.create({
    data: {
      title: randomUUID(),
      description: "",
      justification: "",
      outcomes: "",
      deferral: "",
      teamId: team.id,
      ownerId: person.id,
    },
  });
  try {
    await assert.rejects(
      deleteWorkforce(null, "team", team.id),
      /initiative|improvement/i,
    );
    await assert.rejects(
      deleteWorkforce(null, "position", person.id),
      /initiative|improvement/i,
    );
    assert.equal(
      (
        await client.initiative.findUniqueOrThrow({
          where: { id: initiative.id },
        })
      ).ownerId,
      person.id,
    );
    await client.initiative.delete({ where: { id: initiative.id } });
    const technology = await client.technology.create({
      data: {
        title: randomUUID(),
        vendor: "",
        category: "",
        description: "",
        source: "",
        alternatives: "",
        ownerId: person.id,
        owningDepartmentId: team.id,
        payingDepartmentId: team.id,
      },
    });
    try {
      await assert.rejects(
        deleteWorkforce(null, "position", person.id),
        /owned technologies/i,
      );
      await assert.rejects(
        deleteWorkforce(null, "team", team.id),
        /owned technologies.*funded technologies/i,
      );
      const saved = await client.technology.findUniqueOrThrow({
        where: { id: technology.id },
      });
      assert.equal(saved.ownerId, person.id);
      assert.equal(saved.owningDepartmentId, team.id);
      assert.equal(saved.payingDepartmentId, team.id);
    } finally {
      await client.technology.delete({ where: { id: technology.id } });
    }
    await assert.rejects(
      deleteWorkforce(null, "department", department.id),
      /scenario|boundary/i,
    );
    await assert.rejects(
      deleteWorkforce(null, "position", person.id),
      /scenario|shared/i,
    );
    await client.planningScenario.update({
      where: { id: scenario.id },
      data: {
        assumptions: JSON.stringify({
          scheduling: { positionHours: { [person.id]: 600 } },
        }),
      },
    });
    await assert.rejects(
      deleteWorkforce(null, "position", person.id),
      /scenario|hours/i,
    );
    const config = await client.applicationSettings.findUnique({
      where: { id: "application" },
    });
    const fixtureConfig = {
      capacity: emptyWorkforceConfiguration.capacity,
      budget: {},
      context: {},
      defaultPlanningBoundary: {
        kind: "team",
        id: team.id,
        sharedPositions: [{ positionId: person.id, allocation: 0.5 }],
      },
    };
    const saved = await client.applicationSettings.upsert({
      where: { id: "application" },
      create: { id: "application", workforceConfiguration: fixtureConfig },
      update: { workforceConfiguration: fixtureConfig },
    });
    try {
      await assert.rejects(
        deleteWorkforce(null, "team", team.id),
        /default planning boundary/i,
      );
      await assert.rejects(
        deleteWorkforce(null, "position", person.id),
        /default planning boundary/i,
      );
    } finally {
      const where = { id: "application", updatedAt: saved.updatedAt };
      if (config)
        await client.applicationSettings.update({
          where,
          data: {
            workforceConfiguration:
              config.workforceConfiguration ?? Prisma.DbNull,
          },
        });
      else await client.applicationSettings.delete({ where });
    }
    await client.planningScenario.update({
      where: { id: scenario.id },
      data: { assumptions: "{}" },
    });
    for (const [kind, id] of [
      ["team", team.id],
      ["position", person.id],
      ["department", department.id],
    ] as const)
      assert.deepEqual(await deleteWorkforce(null, kind, id), { id });
  } finally {
    await client.initiative.deleteMany({ where: { id: initiative.id } });
    await client.planningScenario.delete({ where: { id: scenario.id } });
    await client.planningMethodVersion.delete({ where: { id: method.id } });
    await client.organizationalFunction.deleteMany({ where: { id: team.id } });
    await client.workforceDepartment.deleteMany({
      where: { id: department.id },
    });
    await client.position.deleteMany({ where: { id: person.id } });
    await client.pillar.delete({ where: { id: old.id } });
    await client.changeEvent.deleteMany({
      where: { entityId: { in: [team.id, department.id, person.id] } },
    });
  }
});
