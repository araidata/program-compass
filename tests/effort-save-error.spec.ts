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
  await page.getByRole("button", { name: title, exact: true }).click();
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
  await expect(
    page.getByRole("row").filter({ hasText: title }).first(),
  ).toContainText("56");
  await page.reload();
  await page.getByLabel("Search all initiatives").fill(title);
  await expect(
    page.getByRole("row").filter({ hasText: title }).first(),
  ).toContainText("56");
  expect(errors).toEqual([]);
});
