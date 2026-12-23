import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";

test("a product's website is one click away and safe to edit", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(90000);
  page.setDefaultTimeout(12000);
  const db = database();
  const suffix = randomUUID();
  const url = "https://www.wiz.io/";
  const base = { category: "", description: "", source: "", alternatives: "" };
  const made = await Promise.all(
    [
      { title: `Linked ${suffix}`, websiteUrl: url },
      { title: `Blank ${suffix}` },
    ].map((d) =>
      db.technology.create({ data: { ...base, vendor: "Synthetic", ...d } }),
    ),
  );
  const outside: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1") && /^http/.test(r.url()))
      outside.push(r.url());
  });
  await context.route(
    (u) => u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ contentType: "text/html", body: "<title>site</title>" }),
  );
  const dialog = page.locator('[role="dialog"][data-slot="sheet-content"]');
  const open = async (title: string) => {
    await page.getByRole("row").filter({ hasText: title }).click();
    await expect(dialog).toBeVisible();
  };
  const box = dialog.getByLabel("Website link", { exact: true });
  const visit = dialog.getByRole("link", { name: /^Visit/ });
  const save = dialog.getByRole("button", { name: "Save changes" });
  const stored = async (i: number) =>
    (await db.technology.findUniqueOrThrow({ where: { id: made[i].id } }))
      .websiteUrl;
  try {
    for (const width of [1280, 1440])
      for (const theme of ["light", "dark"]) {
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript(
          (t) => localStorage.setItem("theme", t),
          theme,
        );
        await page.goto("/technology");
        await page
          .getByRole("searchbox", { name: "Search technology" })
          .fill(suffix);
        await open(`Linked ${suffix}`);
        await expect(box).toHaveValue(url);
        expect(
          await dialog.evaluate((e) => e.scrollWidth - e.clientWidth),
        ).toBeLessThanOrEqual(0);
        await page.waitForTimeout(400);
        await page.screenshot({
          path: testInfo.outputPath(`website-${width}-${theme}.png`),
        });
        if (width === 1440 && theme === "dark") break;
        await dialog
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
      }

    await expect(visit).toHaveAttribute("rel", "noopener noreferrer");
    const [tab] = await Promise.all([
      context.waitForEvent("page"),
      visit.click(),
    ]);
    await tab.waitForLoadState();
    expect(tab.url()).toBe(url);
    await tab.close();

    await box.fill("javascript:alert(1)");
    await box.blur();
    await expect(dialog.getByRole("alert")).toContainText("not a web address");
    await expect(save).toBeDisabled();
    await expect(visit).toHaveCount(0);
    await box.fill("");
    await save.click();
    await expect(dialog).not.toBeVisible();
    expect(await stored(0)).toBe("");

    await open(`Blank ${suffix}`);
    await expect(visit).toHaveCount(0);
    await box.fill("www.example.org/new");
    await expect(visit).toHaveAttribute("href", "https://www.example.org/new");
    await save.click();
    await expect(dialog).not.toBeVisible();
    expect(await stored(1)).toBe("https://www.example.org/new");
    await open(`Blank ${suffix}`);
    await expect(visit).toHaveText(/Visit example\.org/);
    expect(outside).toHaveLength(0);
  } finally {
    await db.technology.deleteMany({
      where: { id: { in: made.map((t) => t.id) } },
    });
    await db.$disconnect();
  }
});
