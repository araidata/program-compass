import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { database } from "../scripts/database";
import { websiteKey } from "../src/lib/domain/website";
import previews from "../src/components/technology/website-previews.json";

test("a product's website is one click away, previews lazily and is safe to edit", async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(12000);
  const db = database();
  const suffix = randomUUID();
  const url = "https://www.wiz.io/";
  expect((previews as Record<string, string>)[websiteKey(url)]).toBeTruthy();
  const base = { category: "", description: "", source: "", alternatives: "" };
  const made = await Promise.all(
    [
      { title: `Pictured ${suffix}`, websiteUrl: url },
      { title: `Plain ${suffix}`, websiteUrl: "https://tool.invalid/" },
      { title: `Blank ${suffix}` },
    ].map((d) =>
      db.technology.create({ data: { ...base, vendor: "Synthetic", ...d } }),
    ),
  );
  const pictures: string[] = [];
  const outside: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/technology-previews/")) pictures.push(r.url());
    else if (!r.url().startsWith("http://127.0.0.1") && /^http/.test(r.url()))
      outside.push(r.url());
  });
  await context.route(
    (u) => u.hostname !== "127.0.0.1",
    (r) => r.fulfill({ contentType: "text/html", body: "<title>site</title>" }),
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const dialog = page.locator('[role="dialog"][data-slot="sheet-content"]');
  const open = async (title: string) => {
    await page.getByRole("row").filter({ hasText: title }).click();
    await expect(dialog).toBeVisible();
  };
  const cancel = () =>
    dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  const box = dialog.getByLabel("Website link", { exact: true });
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
        await expect(
          page.getByRole("row").filter({ hasText: suffix }),
        ).toHaveCount(3);
        pictures.length = 0;
        await page.waitForTimeout(300);
        expect(pictures).toHaveLength(0);
        await open(`Pictured ${suffix}`);
        const img = dialog.locator(".tech-shot img");
        await expect
          .poll(() => img.evaluate((e: HTMLImageElement) => e.naturalWidth))
          .toBe(660);
        expect(pictures).toHaveLength(1);
        const overflow = await dialog.evaluate(
          (e) => e.scrollWidth - e.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
        await page.waitForTimeout(400);
        await page.screenshot({
          path: testInfo.outputPath(`website-${width}-${theme}.png`),
        });
        await cancel();
      }

    await open(`Pictured ${suffix}`);
    const visit = dialog.getByRole("link", { name: /^Visit wiz\.io/ });
    await expect(visit).toHaveAttribute("rel", "noopener noreferrer");
    const [tab] = await Promise.all([
      context.waitForEvent("page"),
      visit.click(),
    ]);
    await tab.waitForLoadState();
    expect(tab.url()).toBe(url);
    await tab.close();

    // Hover and keyboard focus glide the picture; reduced motion keeps it still.
    const shot = dialog.getByRole("link", { name: /website in a new tab$/ });
    const shift = () =>
      dialog
        .locator(".tech-shot img")
        .evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m42);
    await shot.hover();
    await expect.poll(shift).toBeLessThan(-100);
    await page.screenshot({ path: testInfo.outputPath("website-hover.png") });
    await page.mouse.move(5, 5);
    await expect.poll(shift).toBe(0);
    await visit.focus();
    for (let i = 0; i < 40; i++) {
      if (await shot.evaluate((e) => e === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(shot).toBeFocused();
    await expect.poll(shift).toBeLessThan(-100);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(shift).toBe(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await dialog.getByRole("button", { name: "Copy website link" }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);

    // Escape abandons only the edit; a bad link holds Save.
    const save = dialog.getByRole("button", { name: "Save changes" });
    await dialog.getByRole("button", { name: "Edit website link" }).click();
    await box.fill("javascript:alert(1)");
    await box.press("Enter");
    await expect(dialog.getByRole("alert")).toContainText("not a web address");
    await expect(save).toBeDisabled();
    await box.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(box).toHaveCount(0);
    await expect(save).toBeEnabled();
    await expect(visit).toBeVisible();

    // A changed link drops the old picture at once; typing then saving keeps it.
    await dialog.getByRole("button", { name: "Edit website link" }).click();
    await box.fill("www.example.invalid/new");
    await save.click();
    await expect(dialog).not.toBeVisible();
    const stored = () =>
      db.technology.findUniqueOrThrow({ where: { id: made[0].id } });
    expect((await stored()).websiteUrl).toBe("https://www.example.invalid/new");
    await open(`Pictured ${suffix}`);
    await expect(dialog.locator(".tech-shot .plain")).toContainText(
      "example.invalid",
    );
    await expect(dialog.locator(".tech-shot img")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Edit website link" }).click();
    await box.fill("");
    await box.press("Enter");
    await expect(
      dialog.getByRole("button", { name: "Add website" }),
    ).toBeVisible();
    await save.click();
    await expect(dialog).not.toBeVisible();
    expect((await stored()).websiteUrl).toBe("");

    await open(`Plain ${suffix}`);
    // A site that cannot be pictured says so once, and takes a screenshot instead.
    await expect(dialog.getByText(/could not be pictured/)).toBeVisible({
      timeout: 45000,
    });
    await page.screenshot({ path: testInfo.outputPath("website-plain.png") });
    const png = await page.screenshot();
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "site.png",
      mimeType: "image/png",
      buffer: png,
    });
    const stored2 = dialog.locator(".tech-shot img");
    await expect
      .poll(() => stored2.evaluate((e: HTMLImageElement) => e.naturalWidth))
      .toBe(660);
    await expect(dialog.getByText(/could not be pictured/)).toHaveCount(0);
    expect(
      await db.technologyPreview.findUniqueOrThrow({
        where: { urlKey: websiteKey("https://tool.invalid/") },
        select: { status: true, source: true },
      }),
    ).toEqual({ status: "ready", source: "uploaded" });
    const refused = await page.request.put("/api/technology/previews", {
      data: {
        url: "https://tool.invalid/",
        image: Buffer.from("<svg/>").toString("base64"),
      },
    });
    expect(refused.status()).toBe(400);
    await cancel();
    await open(`Blank ${suffix}`);
    await expect(dialog.getByRole("link", { name: /^Visit/ })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Add website" }).click();
    await page.screenshot({ path: testInfo.outputPath("website-add.png") });
    expect(outside).toHaveLength(0);
  } finally {
    await db.technologyPreview.deleteMany({
      where: { url: { contains: ".invalid" } },
    });
    await db.technology.deleteMany({
      where: { id: { in: made.map((t) => t.id) } },
    });
    await db.$disconnect();
  }
});
