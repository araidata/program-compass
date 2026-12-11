import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { effortGridFixture } from "./fixtures/effort-grid";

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

test("teams sharing a column are edited and removed in its pop-up", async ({
  page,
  request,
}) => {
  const origin = { Origin: test.info().project.use.baseURL! };
  const title = `Effort teams ${randomUUID()}`;
  const planning = await (await request.get("/api/planning")).json();
  const [one, two] = (
    planning.data.options.teams as { id: string; label: string }[]
  ).slice(0, 2);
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
      teamEfforts: [line(one.id, 40), line(two.id, 60)],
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
    .getByRole("button", { name: `100 hours on ${title}. Edit by team` })
    .click();
  const hours = (label: string) =>
    page.getByLabel(`Implementation hours for ${label} on ${title}`, {
      exact: true,
    });
  await hours(one.label).fill("45");
  await hours(one.label).press("Enter");
  await expect.poll(saved).toEqual({ [one.id]: 45, [two.id]: 60 });
  await hours(two.label).fill("");
  await hours(two.label).press("Enter");
  await expect.poll(saved).toEqual({ [one.id]: 45 });
  // One team left, so its hours are typed straight into the table.
  await expect(hours(one.label)).toHaveValue("45");
});
