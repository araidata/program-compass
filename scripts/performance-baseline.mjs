// Repeatable performance baseline for a running production build (npm run start).
// Read-only: GET requests and browser typing/focus only; nothing is saved.
// Usage: node scripts/performance-baseline.mjs [baseUrl] [--label name] [--compare file.json]
// Results: outputs/performance/baseline-<label>-<timestamp>.json
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const label = flag("--label") ?? "local";
const compare = flag("--compare");
const base = (args[0] ?? "http://127.0.0.1:3100").replace(/\/$/, "");
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw new Error("Measure a local production build (npm run start)");
const runs = Number(process.env.PERF_RUNS ?? 5);

const pages = [
  "/capabilities",
  "/objectives",
  "/objectives/effort",
  "/roadmap",
  "/roadmap/capacity",
  "/roadmap/plan",
  "/workforce",
  "/budgets",
  "/renewals",
  "/technology",
  "/reports",
  "/settings",
];
const apis = [
  "/api/planning",
  "/api/context",
  "/api/workforce",
  "/api/finance",
  "/api/capacity",
  "/api/methods",
  "/api/search?q=sec",
];
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function timeGet(path) {
  const times = [],
    ttfbs = [];
  let bytes = 0;
  for (let i = 0; i <= runs; i++) {
    const start = performance.now();
    const response = await fetch(base + path, { redirect: "manual" });
    const reader = response.body.getReader();
    const first = await reader.read();
    const ttfb = performance.now() - start;
    let size = first.value?.length ?? 0;
    for (let r = await reader.read(); !r.done; r = await reader.read())
      size += r.value.length;
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    if (i === 0) continue; // warm-up
    ttfbs.push(ttfb);
    times.push(performance.now() - start);
    bytes = size;
  }
  return {
    ttfbMs: Math.round(median(ttfbs)),
    totalMs: Math.round(median(times)),
    maxMs: Math.round(Math.max(...times)),
    bytes,
  };
}

// Long tasks and slow input events, collected from page start.
const observe = () => {
  window.__perf = { longTasks: [], events: [] };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      window.__perf.longTasks.push(Math.round(e.duration));
  }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      if (/key|input|click|pointer/.test(e.name))
        window.__perf.events.push(Math.round(e.duration));
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
};
const settle = (page) => page.waitForTimeout(2500);
const reset = (page) =>
  page.evaluate(() => {
    window.__perf.longTasks = [];
    window.__perf.events = [];
  });
const collect = (page) =>
  page.evaluate(() => {
    const { longTasks, events } = window.__perf;
    return {
      longTaskCount: longTasks.length,
      longTaskMs: longTasks.reduce((a, b) => a + b, 0),
      maxLongTaskMs: Math.max(0, ...longTasks),
      maxEventMs: Math.max(0, ...events),
    };
  });

async function browserMetrics() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  await context.addInitScript(observe);
  const page = await context.newPage();
  const loads = {};
  for (const path of pages) {
    await page.goto(base + path, { waitUntil: "load" });
    await settle(page);
    loads[path] = {
      ...(await page.evaluate(() => {
        const n = performance.getEntriesByType("navigation")[0];
        const js = performance
          .getEntriesByType("resource")
          .filter((r) => r.name.endsWith(".js"));
        return {
          ttfbMs: Math.round(n.responseStart),
          domContentLoadedMs: Math.round(n.domContentLoadedEventEnd),
          jsKB: Math.round(
            js.reduce((a, r) => a + r.decodedBodySize, 0) / 1024,
          ),
          domNodes: document.getElementsByTagName("*").length,
        };
      })),
      ...(await collect(page)),
    };
  }
  const interactions = {};
  async function typing(name, path, placeholder) {
    await page.goto(base + path, { waitUntil: "load" });
    await settle(page);
    const box = page.getByPlaceholder(placeholder);
    await box.click();
    await reset(page);
    await box.pressSequentially("secu", { delay: 150 });
    await settle(page);
    interactions[name] = { keystrokes: 4, ...(await collect(page)) };
  }
  await typing("roadmapTimelineSearch", "/roadmap", "Search initiatives");
  await typing("roadmapListSearch", "/roadmap?mode=list", "Search initiatives");
  await typing("domainsFilter", "/capabilities", "Filter domains");
  for (const [name, path] of [
    ["roadmapWindowFocus", "/roadmap"],
    ["capacityWindowFocus", "/roadmap/capacity"],
  ]) {
    await page.goto(base + path, { waitUntil: "load" });
    await settle(page);
    await reset(page);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForTimeout(4000);
    interactions[name] = await collect(page);
  }
  await browser.close();
  return { loads, interactions };
}

const server = {};
for (const path of [...pages, ...apis]) server[path] = await timeGet(path);
const result = {
  label,
  measuredAt: new Date().toISOString(),
  base,
  runs,
  server,
  browser: await browserMetrics(),
};
mkdirSync("outputs/performance", { recursive: true });
const file = `outputs/performance/baseline-${label}-${result.measuredAt.replace(/[:.]/g, "-")}.json`;
writeFileSync(file, JSON.stringify(result, null, 2) + "\n");
console.log(`Saved ${file}`);

const rows = [
  ...Object.entries(server).map(([k, v]) => [`server ${k}`, v.totalMs]),
  ...Object.entries(result.browser.loads).map(([k, v]) => [
    `load ${k} longtasks`,
    v.longTaskMs,
  ]),
  ...Object.entries(result.browser.interactions).map(([k, v]) => [
    `interaction ${k}`,
    v.longTaskMs,
  ]),
];
const before = compare ? JSON.parse(readFileSync(compare, "utf8")) : null;
const prior = (key) => {
  if (!before) return undefined;
  const [kind, name] = key.split(" ");
  if (kind === "server") return before.server[name]?.totalMs;
  if (kind === "load") return before.browser.loads[name]?.longTaskMs;
  return before.browser.interactions[name]?.longTaskMs;
};
console.table(
  Object.fromEntries(
    rows.map(([key, ms]) => [
      key,
      before
        ? { ms, before: prior(key), change: ms - (prior(key) ?? 0) }
        : { ms },
    ]),
  ),
);
