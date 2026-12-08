import { expect, test } from "@playwright/test";

test("retained AI drafts do not expose retired Domain or Objective relationship editors", async ({
  page,
}) => {
  const operations = [
    {
      id: "objective",
      kind: "objective",
      recordId: null,
      dependsOn: [],
      values: {
        title: "Retained objective",
        ownerId: "legacy-position",
        capabilityIds: ["legacy-domain"],
      },
    },
    {
      id: "domain",
      kind: "capability",
      recordId: "legacy-domain",
      revision: "r",
      dependsOn: [],
      values: {
        name: "Retained domain",
        ownerPositionId: "legacy-position",
        accountableFunctionId: "legacy-team",
      },
    },
  ];
  await page.route("**/api/assistant", (route) =>
    route.fulfill({
      json: {
        data: {
          configured: true,
          model: "test",
          conversations: [{ id: "retained", title: "Retained planning" }],
        },
      },
    }),
  );
  await page.route("**/api/assistant/retained", (route) =>
    route.fulfill({
      json: {
        data: {
          id: "retained",
          title: "Retained planning",
          messages: [],
          runs: [],
          references: [],
          receipts: [],
          revision: 1,
          proposal: { version: 1, operations },
        },
      },
    }),
  );
  await page.goto("/assistant?conversation=retained");
  await page.getByRole("button", { name: "Proposals", exact: true }).click();
  await page
    .getByRole("button", { name: "Edit Retained objective", exact: true })
    .click();
  const editor = page
    .locator("form")
    .filter({ has: page.getByText("Edit draft fields", { exact: true }) });
  await expect(
    page.getByRole("textbox", { name: "Title", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Owner id", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Remove Impacted domains 1",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    editor.getByText("Impacted domains", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel edit", exact: true }).click();
  await page
    .getByRole("button", { name: "Edit Retained domain", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Name", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Owner position id", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Accountable function id", exact: true }),
  ).toHaveCount(0);
});
