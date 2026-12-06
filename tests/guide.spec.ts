import { expect, test } from "@playwright/test";
import { loginPage } from "./helpers";
import { authenticationDisabled } from "../src/lib/auth-mode";

test.beforeEach(async ({ page }) => {
  if (!authenticationDisabled) await loginPage(page);
});

test("guide explains scenarios, scheduling and the timeline", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/guide");
  await expect(
    page.getByRole("heading", { name: "How to use Program Compass" }),
  ).toBeVisible();
  const steps = page.getByRole("navigation", { name: "Planning guide steps" });
  for (const [title, term] of [
    ["Plan and compare funding scenarios", "Funding surplus / (shortfall)"],
    ["How the scenario schedule is calculated", "Earliest eligible start"],
    ["Read and adjust the Roadmap timeline", "Timing not committed"],
  ] as const) {
    await steps.getByRole("link", { name: title }).click();
    const section = page.getByRole("region", { name: title });
    await expect(section).toBeInViewport();
    await expect(section.getByText(term, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("in explicit steps")).toHaveCount(0);
  await page
    .getByRole("region", { name: "How the scenario schedule is calculated" })
    .screenshot({ path: testInfo.outputPath("guide-scheduling.png") });
  expect(errors).toEqual([]);
});
