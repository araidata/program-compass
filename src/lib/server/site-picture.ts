/** Takes the website pictures shown on Technology. Shared by the app and the bulk script. */
import { chromium, type Browser } from "playwright-core";
import sharp from "sharp";
import { startPublicProxy, type Resolve } from "./public-proxy";

const WIDTH = 1320;
const tidy = `
  #onetrust-consent-sdk, #CybotCookiebotDialog, #CybotCookiebotDialogBodyUnderlay,
  .osano-cm-window, #usercentrics-root, #truste-consent-track, .truste_overlay,
  .truste_box_overlay, #hs-eu-cookie-confirmation, #hs-banner-parent, #ketch-consent-banner,
  #transcend-consent-manager, .cky-consent-container, .cky-overlay, #cookiescript_injected,
  #wcpConsentBannerCtrl, #awsccc-sb-ux-c, .iubenda-cs-container, #cmplz-cookiebanner-container,
  #drift-widget-container, #hubspot-messages-iframe-container, #intercom-container,
  .grecaptcha-badge { display: none !important; }
  html, body { overflow: visible !important; }`;

/** Relaxed web rules the serverless build asks for, which untrusted pages must not get. */
const unwanted =
  /^--(disable-web-security|allow-running-insecure-content|disable-site-isolation-trials|disable-features=.*IsolateOrigins)/;

async function launch(proxy: string) {
  const common = {
    proxy: { server: proxy, bypass: "<-loopback>" },
    timeout: 20_000,
  };
  const guard = [
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    "--disable-quic",
  ];
  if (!process.env.VERCEL)
    return chromium.launch({ ...common, channel: "chromium", args: guard });
  const { default: serverless } = await import("@sparticuz/chromium");
  const executablePath = await serverless.executablePath();
  // The browser gets only what it needs to run, never the app's secrets.
  const env = Object.fromEntries(
    ["PATH", "HOME", "TMPDIR", "LD_LIBRARY_PATH", "FONTCONFIG_PATH"].flatMap(
      (k) => (process.env[k] ? [[k, process.env[k] as string]] : []),
    ),
  );
  return chromium.launch({
    ...common,
    executablePath,
    env,
    args: [...serverless.args.filter((a) => !unwanted.test(a)), ...guard],
  });
}

export async function openPictureBrowser(resolve?: Resolve, maxBytes?: number) {
  const proxy = await startPublicProxy({ resolve, maxBytes });
  try {
    const browser = await launch(proxy.url);
    return {
      browser,
      close: async () => {
        await browser.close().catch(() => {});
        await proxy.close();
      },
    };
  } catch (error) {
    await proxy.close();
    throw error;
  }
}

/** Height without the empty tail some pages leave when content waits for scroll. */
async function usedHeight(shot: Buffer, height: number) {
  const { data, info } = await sharp(shot)
    .greyscale()
    .resize({ width: 66 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let last = info.height - 1;
  for (; last > 0; last--) {
    const row = data.subarray(last * info.width, (last + 1) * info.width);
    if (Math.max(...row) - Math.min(...row) > 14) break;
  }
  return Math.min(height, Math.max(900, (last + 3) * 20));
}

/** WebP bytes of the page, or an error when the site refuses the visit. */
export async function takePicture(browser: Browser, url: string) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: 900 },
    locale: "en-US",
    reducedMotion: "reduce",
    acceptDownloads: false,
    serviceWorkers: "block",
  });
  try {
    // Chat widgets reflow the page around an empty panel.
    await context.route(
      /\/\/[^/]*\b(qualified|drift|driftt|intercom|intercomcdn)\.(com|io)\//,
      (r) => r.abort(),
    );
    const page = await context.newPage();
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 25_000,
    });
    if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
    await page.waitForTimeout(2500);
    // Optional cookies are declined where the site offers it.
    await page
      .getByRole("button", {
        name: /^(reject|decline|deny|refuse)( all| optional| non-essential)?( cookies)?$/i,
      })
      .first()
      .click({ timeout: 700 })
      .catch(() => {});
    await page.addStyleTag({ content: tidy }).catch(() => {});
    await page.keyboard.press("Escape");
    // Hide pop-ups, chat panels and notices that float over the page.
    const unfloat = () =>
      page.evaluate(() => {
        for (const e of document.querySelectorAll<HTMLElement>(
          "body *, body ~ *",
        )) {
          const s = getComputedStyle(e);
          if (s.position !== "fixed" && !e.matches("dialog[open]")) continue;
          const r = e.getBoundingClientRect();
          if (r.top > 100 || r.height > 320)
            e.style.setProperty("display", "none", "important");
        }
        for (const e of [document.documentElement, document.body]) {
          e.style.setProperty("margin-right", "0", "important");
          e.style.setProperty("width", "100%", "important");
          e.style.setProperty("max-width", "none", "important");
        }
      });
    await unfloat();
    for (const y of [900, 1800, 2700, 0]) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(450);
    }
    await unfloat();
    const height = await page.evaluate(() =>
      Math.min(2800, Math.max(900, document.documentElement.scrollHeight)),
    );
    const shot = await page.screenshot({
      fullPage: true,
      clip: { x: 0, y: 0, width: WIDTH, height },
      timeout: 20_000,
    });
    return await sharp(shot)
      .extract({
        left: 0,
        top: 0,
        width: WIDTH,
        height: await usedHeight(shot, height),
      })
      .resize({ width: 660 })
      .webp({ quality: 52, effort: 5 })
      .toBuffer();
  } finally {
    await context.close().catch(() => {});
  }
}
