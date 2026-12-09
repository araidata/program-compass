import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { database } from "../scripts/database";

test("native organization writes and restore preserve relationships", () => {
  test.setTimeout(120000);
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--import",
      "tsx",
      "--test",
      "tests/organization-integrity.mts",
    ],
    { encoding: "utf8", timeout: 110000 },
  );
  expect(result.status, result.stdout + result.stderr).toBe(0);
});

test("a pasted batch resolves every team before creating any initiative", async ({
  page,
}) => {
  test.setTimeout(120000);
  const db = database();
  const run = randomUUID();
  const teamName = "Duplicate " + run;
  const titles = ["First " + run, "Second " + run];
  const pillars = await Promise.all(
    [0, 1].map((i) =>
      db.pillar.create({
        data: { name: "Paste " + i + " " + run, key: randomUUID() },
      }),
    ),
  );
  const teams = await Promise.all(
    pillars.map((p) =>
      db.organizationalFunction.create({
        data: { pillarId: p.id, name: teamName },
      }),
    ),
  );
  const domain = await db.capability.create({
    data: {
      code: run,
      name: "Paste domain " + run,
      catalogue: "synthetic-test",
      groupCode: "PR",
      pillars: { create: { pillarId: pillars[0].id } },
    },
  });
  try {
    await page.goto("/capabilities?topic=" + domain.id);
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: /^Initiatives/ }).click();
    const input = panel.getByRole("textbox", {
      name: "New initiative",
      exact: true,
    });
    const paste = async (lastTeam: string) =>
      input.evaluate(
        (element, text) => {
          const data = new DataTransfer();
          data.setData("text/plain", text);
          element.dispatchEvent(
            new ClipboardEvent("paste", {
              bubbles: true,
              cancelable: true,
              clipboardData: data,
            }),
          );
        },
        titles[0] +
          "\t" +
          teams[0].id +
          "\t12\n" +
          titles[1] +
          "\t" +
          lastTeam +
          "\t3",
      );
    await paste(teamName);
    await expect(panel.getByRole("alert")).toContainText("row 2");
    expect(
      await db.initiative.count({ where: { title: { in: titles } } }),
    ).toBe(0);
    await paste(pillars[1].name + " · " + teamName);
    await expect(
      panel.getByRole("button", {
        name: "Details for " + titles[1],
        exact: true,
      }),
    ).toBeVisible();
    const saved = await db.initiative.findMany({
      where: { title: { in: titles } },
      orderBy: { title: "asc" },
      select: { title: true, teamId: true },
    });
    expect(saved).toEqual(
      titles.map((title, i) => ({ title, teamId: teams[i].id })),
    );
  } finally {
    const records = await db.initiative.findMany({
      where: { title: { in: titles } },
      select: { id: true },
    });
    await db.changeEvent.deleteMany({
      where: { entityId: { in: records.map((x) => x.id) } },
    });
    await db.initiative.deleteMany({
      where: { id: { in: records.map((x) => x.id) } },
    });
    await db.capability.delete({ where: { id: domain.id } });
    await db.organizationalFunction.deleteMany({
      where: { id: { in: teams.map((t) => t.id) } },
    });
    await db.pillar.deleteMany({
      where: { id: { in: pillars.map((p) => p.id) } },
    });
    await db.$disconnect();
  }
});
