import { expect, test } from "@playwright/test";
import { loginPage } from "./helpers";
import { authenticationDisabled } from "../src/lib/auth-mode";

test.beforeEach(async ({ page }) => {
  if (!authenticationDisabled) await loginPage(page);
});

const workspaces = [
  ["Strategy", "/objectives", "Objectives"],
  ["Capabilities", "/capabilities", "Capabilities"],
  ["Plan", "/roadmap", "Roadmap"],
  ["Resources", "/workforce", "Workforce"],
  ["Finance", "/budgets", null],
  ["Assistant", "/assistant", "Assistant"],
  ["Reports", "/reports", "Leadership reports"],
  ["Settings", "/settings", "Settings"],
] as const;

test("command and all workspace navigation work", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Command", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "No assessments recorded yet" }).or(
      page.getByRole("heading", {
        name: "Strategic objectives",
        exact: true,
      }),
    ),
  ).toBeVisible();
  for (const [title, path, heading] of workspaces) {
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: title, exact: true })
      .click();
    await expect(page).toHaveURL(path);
    if (heading)
      await expect(
        page.getByRole("heading", { name: heading, exact: true }),
      ).toBeVisible();
    else await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Resources", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Section navigation" })
    .getByRole("link", { name: "Technology", exact: true })
    .click();
  await expect(page).toHaveURL("/technology");
  await expect(
    page.getByRole("heading", { name: "Technology", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Program Compass home" }).click();
  await expect(
    page.getByRole("heading", { name: "Command", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("command.png"),
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("pillar scope is held in the URL and kept across modules", async ({
  page,
}) => {
  await page.goto("/capabilities");
  await page
    .getByRole("combobox", { name: "Scope", exact: true })
    .selectOption("grc");
  await expect(page).toHaveURL("/capabilities?pillar=grc");
  await expect(
    page.getByRole("main").getByText("Governance, Risk & Compliance"),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Resources", exact: true })
    .click();
  await expect(page).toHaveURL("/workforce?pillar=grc");
});

test("unknown modules return 404", async ({ page }) => {
  const response = await page.goto("/unknown-module");
  expect(response?.status()).toBe(404);
});

test("suspended authentication redirects login and hides sign-out", async ({
  page,
  request,
}) => {
  test.skip(!authenticationDisabled, "Authentication has been restored");
  await page.goto("/login?reason=expired");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  const response = await request.get("/api/auth/get-session");
  expect(response.status()).toBe(404);
  const settings = await request.get("/api/settings");
  expect(settings.status()).toBe(200);
});
