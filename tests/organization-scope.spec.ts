import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { database } from "../scripts/database";

test("saved pillar scopes include domain-free objectives and initiatives and export each contributing unit’s hours", async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  const db = database();
  const run = randomUUID();
  const keys = ["owner", "contributor", "unrelated"].map(
    (role) => role + "-" + run,
  );
  const title = "Scoped initiative " + run;
  const objectiveTitle = "Scoped objective " + run;
  try {
    await db.$transaction(async (tx) => {
      const pillars = await Promise.all(
        keys.map((key) =>
          tx.pillar.create({
            data: { key, name: "Shared pillar label " + run },
          }),
        ),
      );
      const team = await tx.organizationalFunction.create({
        data: { pillarId: pillars[0].id, name: "Delivery" },
      });
      await tx.organizationalFunction.create({
        data: { pillarId: pillars[2].id, name: "Delivery" },
      });
      const objective = await tx.businessObjective.create({
        data: {
          title: objectiveTitle,
          rationale: "Scoped delivery",
          responsibleTeamId: team.id,
        },
      });
      await tx.initiative.create({
        data: {
          title,
          description: "Isolated",
          justification: "",
          outcomes: "",
          deferral: "",
          teamId: team.id,
          effortHours: 20,
          recurringHoursPerMonth: 5,
          objectives: { connect: { id: objective.id } },
          teamEfforts: {
            create: [
              { teamId: team.id, hours: 8, recurringHoursPerMonth: 2 },
              { pillarId: pillars[1].id, hours: 12, recurringHoursPerMonth: 3 },
            ],
          },
        },
      });
    });
    await page.setViewportSize({ width: 1280, height: 960 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [index, hours, monthly] of [
      [0, 8, 2],
      [1, 12, 3],
    ] as const) {
      const query = new URLSearchParams({
        pillar: keys[index],
        search: run,
        mode: "list",
        group: "none",
      });
      await page.goto("/roadmap?" + query);
      await expect(
        page
          .getByRole("region", { name: "Initiatives", exact: true })
          .getByText(title, { exact: true }),
      ).toBeVisible();
      const exported = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Export CSV", exact: true })
        .click();
      const csv = await readFile((await (await exported).path())!, "utf8");
      expect(csv).toContain("Implementation hours in scope");
      expect(csv).toContain(`"${hours}","${monthly}"`);
      await page.goto("/objectives?" + query);
      await expect(
        page.getByText(objectiveTitle, { exact: true }).first(),
      ).toBeVisible();
      const result = await request.get(
        "/api/reports?pack=management&pillar=" + keys[index],
      );
      expect(result.ok()).toBe(true);
      const sections = (await result.json()).data.sections;
      const rows = sections.find(
        (s: { id: string }) => s.id === "initiatives",
      ).rows;
      expect(rows).toHaveLength(1);
      expect(rows[0][4]).toContain(hours + " h · " + monthly + " h/month");
    }
    const unrelated = await request.get(
      "/api/reports?pack=management&pillar=" + keys[2],
    );
    expect(unrelated.ok()).toBe(true);
    expect(
      JSON.stringify((await unrelated.json()).data.sections),
    ).not.toContain(title);
    const invalid = await request.get("/api/reports?pillar=unknown-" + run);
    expect(invalid.status()).toBe(400);
    expect(errors).toEqual([]);
  } finally {
    await db.$transaction(async (tx) => {
      await tx.initiative.deleteMany({ where: { title } });
      await tx.businessObjective.deleteMany({
        where: { title: objectiveTitle },
      });
      await tx.organizationalFunction.deleteMany({
        where: { pillar: { key: { in: keys } } },
      });
      await tx.pillar.deleteMany({ where: { key: { in: keys } } });
    });
    await db.$disconnect();
  }
});

test("repeated unknown pillar parameters fail closed", async ({
  page,
  request,
}) => {
  const response = await request.get(
    "/api/reports?pillar=missing&pillar=missing",
  );
  expect(response.status()).toBe(400);
  await page.goto("/?pillar=missing&pillar=missing");
  await expect(
    page.getByRole("alert").filter({ hasText: "Unknown pillar scope" }),
  ).toBeVisible();
});
