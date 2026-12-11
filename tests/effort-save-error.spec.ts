import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { effortGridFixture } from "./fixtures/effort-grid";

// Teams left in a shared column would change the next test's list.
test.afterEach(async () => {
  const db = database();
  const owned = { pillar: { key: { startsWith: "infra-test-" } } };
  await db.initiative.deleteMany({
    where: { teamEfforts: { some: { team: owned } } },
  });
  await db.organizationalFunction.deleteMany({ where: owned });
  await db.pillar.deleteMany({ where: owned.pillar });
  await db.$disconnect();
});

test("a rejected effort save shows the reason instead of breaking the grid", async ({
  page,
  request,
}) => {
  const origin = { Origin: test.info().project.use.baseURL! };
  const title = `Effort error ${randomUUID()}`;
  const created = await request.post("/api/planning", {
    headers: origin,
    data: {
      kind: "initiative",
      values: {
        ...effortGridFixture().rows[1].values,
        title,
        teamId: null,
        objectiveIds: [],
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/planning/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 409,
          json: { error: { message: "Changed elsewhere. Reload and retry." } },
        })
      : route.continue(),
  );
  await page.goto("/objectives/effort");
  await page.getByLabel("Search all initiatives").fill(title);
  const cell = page.getByLabel(`Implementation hours for ${title}`);
  await cell.fill("55");
  await cell.press("Enter");
  await expect(
    page.getByText("Changed elsewhere. Reload and retry."),
  ).toBeVisible();
  await page.unroute("**/api/planning/*");
  const refreshed = page.waitForRequest(
    (r) =>
      r.method() === "GET" && /\/api\/planning\/[^/]+\?kind=/.test(r.url()),
  );
  await cell.fill("55");
  await cell.press("Enter");
  await refreshed;
  await expect(page.getByText(`Saved ${title}`)).toBeVisible();
  await expect(cell).toHaveValue("55");
  // A second edit proves the refreshed revision is used.
  await cell.fill("56");
  await cell.press("Enter");
  await expect(page.getByText(`Saved ${title}`)).toBeVisible();
  await expect(page.getByText("Saving…")).toBeHidden();
  await page.reload();
  await page.getByLabel("Search all initiatives").fill(title);
  await expect(cell).toHaveValue("56");
  expect(errors).toEqual([]);
});

test("teams sharing a column are added, edited and removed in its list", async ({
  page,
  request,
}) => {
  const origin = { Origin: test.info().project.use.baseURL! };
  const title = `Effort teams ${randomUUID()}`;
  const db = database();
  const run = randomUUID();
  const pillar = await db.pillar.create({
    data: {
      key: `infra-test-${run}`,
      name: "Infrastructure test",
      sortOrder: 99,
    },
  });
  for (const name of ["Alpha", "Bravo", "Charlie"])
    await db.organizationalFunction.create({
      data: { name: `${name} ${run}`, pillarId: pillar.id },
    });
  await db.$disconnect();
  const planning = await (await request.get("/api/planning")).json();
  const [one, two, three] = (
    planning.data.options.teams as { id: string; label: string }[]
  )
    .filter((t) => t.label.includes(run))
    .sort((a, b) => a.label.localeCompare(b.label));
  const line = (teamId: string, hours: number) => ({
    teamId,
    positionId: null,
    role: "",
    hours,
    startDate: null,
    endDate: null,
    notes: "",
  });
  const created = await request.post("/api/planning", {
    headers: origin,
    data: {
      kind: "initiative",
      values: {
        ...effortGridFixture().rows[1].values,
        title,
        teamId: null,
        objectiveIds: [],
      },
      teamEfforts: [line(one.id, 40)],
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()).data;
  const saved = async () => {
    const r = await request.get(`/api/planning/${id}?kind=initiative`);
    return Object.fromEntries(
      (await r.json()).data.teamEfforts.map(
        (e: { teamId: string; hours: number }) => [e.teamId, e.hours],
      ),
    );
  };
  await page.goto("/objectives/effort");
  await page.getByLabel("Search all initiatives").fill(title);
  await page
    .getByRole("button", { name: `40 hours on ${title}. Edit by team` })
    .click();
  const hours = (label: string) =>
    page.getByLabel(`Implementation hours for ${label} on ${title}`, {
      exact: true,
    });
  // One team has hours; the others in the group are added in the same list.
  await expect(hours(one.label)).toBeFocused();
  await hours(two.label).fill("20");
  await hours(two.label).press("Enter");
  await expect(hours(three.label)).toBeFocused();
  await page.keyboard.type("10");
  await page.keyboard.press("Enter");
  await expect
    .poll(saved)
    .toEqual({ [one.id]: 40, [two.id]: 20, [three.id]: 10 });
  await expect(hours(three.label)).toBeHidden();
  await page
    .getByRole("button", { name: `70 hours on ${title}. Edit by team` })
    .click();
  await hours(one.label).fill("45");
  await hours(one.label).press("Enter");
  await hours(two.label).fill("");
  await hours(two.label).press("Enter");
  await expect.poll(saved).toEqual({ [one.id]: 45, [three.id]: 10 });
  await expect(hours(two.label)).toHaveValue("");
});

test("0 hours saves for lead and supporting teams, by Enter or by clicking away", async ({
  page,
  request,
}) => {
  const origin = { Origin: test.info().project.use.baseURL! };
  const run = randomUUID();
  const title = `Effort zero ${run}`;
  const db = database();
  const pillar = await db.pillar.create({
    data: {
      key: `infra-test-${run}`,
      name: "Infrastructure test",
      sortOrder: 99,
    },
  });
  const ids: string[] = [];
  for (const name of ["Lead", "Monthly", "Plain"])
    ids.push(
      (
        await db.organizationalFunction.create({
          data: { name: `${name} ${run}`, pillarId: pillar.id },
        })
      ).id,
    );
  await db.$disconnect();
  const [lead, monthly, plain] = ids;
  const line = (teamId: string, more: object = {}) => ({
    teamId,
    positionId: null,
    role: "",
    hours: 40,
    startDate: null,
    endDate: null,
    notes: "",
    contributionRole: "Supporting",
    ...more,
  });
  const created = await request.post("/api/planning", {
    headers: origin,
    data: {
      kind: "initiative",
      values: {
        ...effortGridFixture().rows[1].values,
        title,
        teamId: null,
        objectiveIds: [],
      },
      teamEfforts: [
        line(lead, { contributionRole: "Responsible" }),
        line(monthly, { recurringHoursPerMonth: 6 }),
        line(plain),
      ],
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()).data;
  const saved = async () => {
    const r = await request.get(`/api/planning/${id}?kind=initiative`);
    return Object.fromEntries(
      (await r.json()).data.teamEfforts.map(
        (e: {
          teamId: string;
          hours: number;
          recurringHoursPerMonth?: number | null;
        }) => [e.teamId, [e.hours, e.recurringHoursPerMonth ?? null]],
      ),
    );
  };
  await page.goto("/objectives/effort");
  await page.getByLabel("Search all initiatives").fill(title);
  await page.getByRole("button", { name: /120 hours.*Edit by team/ }).click();
  const hours = (name: string) =>
    page.getByLabel(new RegExp(`hours.* for .*${name} ${run} on`));
  await hours("Lead").fill("0");
  await hours("Lead").press("Enter");
  await expect.poll(async () => (await saved())[lead]).toEqual([0, null]);
  await hours("Monthly").fill("0");
  await hours("Monthly").press("Tab");
  await hours("Plain").fill("0");
  await hours("Plain").blur();
  // The lead and the team with monthly hours stay; the plain one is removed.
  await expect.poll(saved).toEqual({ [lead]: [0, null], [monthly]: [0, 6] });
  await expect(hours("Lead")).toHaveValue("0");
  await page.reload();
  await page.getByRole("button", { name: "Ongoing hours per month" }).click();
  await page.getByLabel("Search all initiatives").fill(title);
  await page.getByRole("button", { name: /6 hours.*Edit by team/ }).click();
  await hours("Monthly").fill("0");
  await hours("Monthly").blur();
  await expect.poll(saved).toEqual({ [lead]: [0, null], [monthly]: [0, 0] });
  // A mistake stays visible instead of silently reverting.
  await hours("Monthly").fill("abc");
  await hours("Monthly").blur();
  await expect(hours("Monthly")).toHaveAttribute("aria-invalid", "true");
});
