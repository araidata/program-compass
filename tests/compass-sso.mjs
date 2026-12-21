import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import { SignJWT } from "jose";
import { isolatedDatabase } from "./isolated-database.mjs";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { serializeExtendedQueries } from "./pglite-protocol.mjs";
import { compassBrowserProxy } from "./compass-browser-proxy.mjs";
const root = process.cwd();
const rock = process.env.ROCK_CHECKOUT;
assert.ok(rock, "ROCK_CHECKOUT must identify the isolated Rock worktree");
const rockRequire = createRequire(resolve(rock, "package.json"));
const bcrypt = rockRequire("bcryptjs");
const rcDb = await isolatedDatabase("rock"),
  pcDb = await isolatedDatabase("program");
const sockets = [],
  children = [];
const isolated = {
  ...process.env,
  COMPASS_ISOLATED_TEST: "1",
  DATABASE_ENVIRONMENT: "development",
  DATABASE_URL: "postgresql://isolated:isolated@127.0.0.1:1/isolated",
  DATABASE_URL_UNPOOLED: "postgresql://isolated:isolated@127.0.0.1:1/isolated",
  DIRECT_URL: "postgresql://isolated:isolated@127.0.0.1:1/isolated",
};
for (const k of Object.keys(isolated))
  if (/^(VERCEL|UPSTASH_|REDIS_|KV_)/.test(k)) delete isolated[k];
function schema(cwd, cli, flag) {
  return execFileSync(
    process.execPath,
    [
      cli,
      "migrate",
      "diff",
      "--from-empty",
      flag,
      "prisma/schema.prisma",
      "--script",
    ],
    { cwd, env: isolated, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
}
const issuer = "https://www.vrocks.org/api/oidc",
  pcOrigin = "https://pc.vrocks.org",
  rcOrigin = "https://www.vrocks.org";
const clientSecret = randomBytes(32).toString("hex"),
  password = "Synthetic Compass password only 2026!";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const signingKey = {
  ...privateKey.export({ format: "jwk" }),
  kid: "isolated",
  alg: "RS256",
  use: "sig",
};
const logs = [];
async function start(cwd, port, env) {
  const child = spawn(
    process.execPath,
    [
      "--require",
      resolve(root, "tests/compass-isolation.cjs"),
      resolve(cwd, "node_modules/next/dist/bin/next"),
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    {
      cwd,
      env: { ...isolated, ...env },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  children.push(child);
  const log = { value: "" };
  logs.push(log);
  child.stdout.on("data", (x) => (log.value += x));
  child.stderr.on("data", (x) => (log.value += x));
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) throw new Error(log.value);
    if (log.value.includes("Ready in")) return;
    await delay(100);
  }
  throw new Error(log.value);
}
async function socket(db) {
  if (db.connectionString) return db.connectionString;
  const server = new PGLiteSocketServer({
    db,
    host: "127.0.0.1",
    port: 0,
    maxConnections: 16,
  });
  serializeExtendedQueries(server);
  await server.start();
  sockets.push(server);
  return `postgresql://postgres:postgres@${server.getServerConn()}/postgres?connection_limit=1&pgbouncer=true&statement_cache_size=0`;
}
const jars = () => ({ rock: new Map(), program: new Map() });
async function request(jar, url, options = {}) {
  const target = new URL(url);
  const cookies = target.origin === rcOrigin ? jar.rock : jar.program;
  assert.ok(
    [rcOrigin, pcOrigin].includes(target.origin),
    "No external test HTTP",
  );
  const port = target.origin === rcOrigin ? 3298 : 3299;
  target.protocol = "http:";
  target.host = `127.0.0.1:${port}`;
  const response = await fetch(target, {
    ...options,
    redirect: "manual",
    headers: {
      ...options.headers,
      cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
    },
  });
  for (const h of response.headers.getSetCookie()) {
    const part = h.split(";")[0],
      at = part.indexOf("=");
    cookies.set(part.slice(0, at), part.slice(at + 1));
  }
  return response;
}
async function post(jar, origin, path, data) {
  return request(jar, origin + path, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(data),
  });
}
async function rockLogin(jar, email = "owner@example.invalid") {
  const csrf = await request(jar, rcOrigin + "/api/auth/csrf").then((r) =>
    r.json(),
  );
  const response = await request(
    jar,
    rcOrigin + "/api/auth/callback/credentials",
    {
      method: "POST",
      headers: {
        origin: rcOrigin,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        email,
        password,
        csrfToken: csrf.csrfToken,
        callbackUrl: rcOrigin + "/workspace",
        json: "true",
      }),
    },
  );
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.ok(!result.url.includes("error="), JSON.stringify(result));
}
// Compass Authentication screens, driven through the real protocol.
async function signInExperience(browser, page, errors, expect) {
  const shot = async (target, name) => {
    // Unstyled markup passes role checks, so assert the layout itself.
    assert.equal(
      await target
        .locator("main")
        .evaluate((main) => getComputedStyle(main).display),
      "grid",
      `${name} is styled`,
    );
    await target.screenshot({ path: `outputs/sso/compass-${name}.png` });
  };
  const clear = () => pcDb.query('DELETE FROM "RateLimit"');
  await clear();
  // Signing out stays signed out, even though the central session is alive.
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "You’re signed out" }),
  ).toBeVisible();
  await delay(1500);
  assert.equal(new URL(page.url()).pathname, "/login");
  await shot(page, "signed-out");
  // The switcher opens the application without another click.
  await page.goto(rcOrigin + "/applications");
  const card = page.getByRole("link", { name: /^Open Program Compass/ });
  await expect(card).toBeVisible();
  await shot(page, "switcher");
  await card.click();
  await expect(page).toHaveURL(pcOrigin + "/capabilities", { timeout: 30000 });
  await page.goBack();
  await expect(card).toBeVisible();
  // A held request shows the hand-off exactly as a slow network would.
  await page.context().clearCookies({ name: /better-auth/ });
  await page.route(pcOrigin + "/api/auth/sign-in/social", async (route) => {
    await delay(1500);
    await route.continue();
  });
  await card.click();
  await expect(page.getByText("Opening your session")).toBeVisible();
  await page.waitForURL(/pc\.vrocks\.org\/login/);
  await expect(page.locator('[data-state="done"]')).toHaveCount(2);
  await delay(900);
  await shot(page, "hand-off");
  await expect(page).toHaveURL(pcOrigin + "/capabilities", { timeout: 30000 });
  await page.unroute(pcOrigin + "/api/auth/sign-in/social");
  // An unreachable service is reported and retried, not looped.
  await page.context().clearCookies({ name: /better-auth/ });
  await page.route(pcOrigin + "/api/auth/sign-in/social", (route) =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto(pcOrigin + "/");
  await expect(
    page.getByRole("heading", { name: "Sign-in isn’t responding" }),
  ).toBeVisible();
  await expect(page.getByText(/Trying again in/)).toBeVisible();
  await shot(page, "unavailable");
  await page.unroute(pcOrigin + "/api/auth/sign-in/social");
  // A cookie that never sticks must stop after two automatic attempts.
  await page.evaluate(() =>
    sessionStorage.setItem("compass:attempts", `${Date.now()},${Date.now()}`),
  );
  await page.goto(pcOrigin + "/login?reason=expired");
  await expect(
    page.getByRole("heading", { name: "Sign-in didn’t finish" }),
  ).toBeVisible();

  const visitor = async (name) => {
    await clear();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ignoreHTTPSErrors: true,
    });
    const tab = await context.newPage();
    tab.on("pageerror", (e) => errors.push(e.message));
    await tab.goto(pcOrigin + "/");
    await expect(tab.getByRole("heading", { name: "Sign in" })).toBeVisible({
      timeout: 30000,
    });
    assert.equal(new URL(tab.url()).origin, rcOrigin);
    await expect(tab.getByText("Program Compass").first()).toBeVisible();
    await tab.getByLabel("Username").fill(`${name}@example.invalid`);
    return tab;
  };
  const owner = await visitor("owner");
  await owner.getByLabel("Password", { exact: true }).fill("wrong");
  await owner.getByRole("button", { name: "Continue" }).click();
  await expect(owner.getByText("Invalid username or password.")).toBeVisible();
  await shot(owner, "password");
  await owner.getByLabel("Password", { exact: true }).fill(password);
  await owner.getByRole("button", { name: "Continue" }).click();
  await expect(owner).toHaveURL(pcOrigin + "/capabilities", {
    timeout: 30000,
  });
  await owner.context().close();

  // Two-step code: the real page and phase, with a synthetic challenge.
  const coded = await visitor("owner");
  await coded.route(rcOrigin + "/api/auth/callback/credentials*", (route) =>
    route.fulfill({
      json: {
        url: `${rcOrigin}/api/auth/error?error=${encodeURIComponent(
          route.request().postData().includes("challengeToken")
            ? "CredentialsSignin"
            : "TwoFactorRequired:synthetic",
        )}`,
      },
      status: 401,
    }),
  );
  await coded.route(rcOrigin + "/api/auth/two-factor/challenge*", (route) =>
    route.fulfill({ json: { mode: "verify", expiresAt: "" } }),
  );
  await coded.getByLabel("Password", { exact: true }).fill(password);
  await coded.getByRole("button", { name: "Continue" }).click();
  const code = coded.getByLabel("Six-digit verification code");
  await code.pressSequentially("4829");
  await delay(900);
  await shot(coded, "code");
  await code.pressSequentially("17");
  await expect(
    coded.getByText("Invalid or expired verification code."),
  ).toBeVisible();
  await expect(code).toHaveValue("");
  await coded.context().close();

  // A signed-in person without a grant is told so, and is not looped.
  const denied = await visitor("employee");
  await denied.getByLabel("Password", { exact: true }).fill(password);
  await denied.getByRole("button", { name: "Continue" }).click();
  await expect(
    denied.getByRole("heading", { name: "You don’t have access yet" }),
  ).toBeVisible({ timeout: 30000 });
  await delay(900);
  await shot(denied, "denied");
  // The club's own login is unchanged, whatever its parameters claim.
  await denied.context().clearCookies();
  for (const query of ["", "?app=program", "?callbackUrl=/workspace&app=ai"]) {
    await denied.goto(rcOrigin + "/login" + query);
    await expect(
      denied.getByRole("heading", { name: "Member Specimen Log Access" }),
    ).toBeVisible();
  }
  await denied.context().close();
  console.log("PASS: Compass Authentication screens and transitions");
}
let lastCallback;
async function programLogin(jar) {
  // Each scenario is independent; keep the production rate limits intact.
  await pcDb.query('DELETE FROM "RateLimit"');
  let response = await post(jar, pcOrigin, "/api/auth/sign-in/social", {
    provider: "rock",
    callbackURL: "/capabilities",
    errorCallbackURL: "/login?reason=denied",
  });
  assert.equal(response.status, 200, await response.clone().text());
  let url = (await response.json()).url;
  for (let i = 0; i < 12; i++) {
    if (new URL(url).pathname === "/api/auth/callback/rock") lastCallback = url;
    response = await request(jar, url);
    const location = response.headers.get("location");
    if (!location) break;
    url = new URL(location, url).href;
    if (
      url === pcOrigin + "/capabilities" ||
      url.includes("/login?reason=denied")
    )
      return url;
  }
  throw new Error(
    `Unexpected sign-in flow: ${url} ${response.status} ${await response.text()}`,
  );
}
try {
  await rcDb.exec(
    schema(
      rock,
      rockRequire.resolve("prisma/build/index.js"),
      "--to-schema-datamodel",
    ),
  );
  for (const name of (await readdir("prisma/migrations"))
    .filter((name) => /^\d/.test(name))
    .sort()) {
    if (name === "20261212180000_compass_sso") {
      await pcDb.query(
        `INSERT INTO "User" (id,email,name,role,"updatedAt") VALUES ('local-owner','different-owner@example.invalid','Synthetic Owner','admin',CURRENT_TIMESTAMP)`,
      );
      const before = (
        await pcDb.query("SELECT * FROM \"User\" WHERE id='local-owner'")
      ).rows;
      await pcDb.exec(
        await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
      );
      assert.deepEqual(
        (await pcDb.query("SELECT * FROM \"User\" WHERE id='local-owner'"))
          .rows,
        before,
        "Program identity preserved by migration",
      );
    } else
      await pcDb.exec(
        await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
      );
  }
  const hash = await bcrypt.hash(password, 4);
  for (const id of ["owner", "employee"])
    await rcDb.query(
      `INSERT INTO "User" (id,email,name,"passwordHash",role,department,"rockAccess","updatedAt") VALUES ($1,$2,$1,$3,'EXECUTIVE','SEC_OPS',true,CURRENT_TIMESTAMP)`,
      [id, `${id}@example.invalid`, hash],
    );
  await rcDb.query(
    `INSERT INTO "Application" (id,name,"clientId",url,enabled) VALUES ('program','Program Compass','program-compass',$1,true)`,
    [pcOrigin],
  );
  await rcDb.query(
    `INSERT INTO "ApplicationGrant" ("userId","applicationId",enabled,"updatedBy","updatedAt") VALUES ('owner','program',true,'owner',CURRENT_TIMESTAMP)`,
  );
  await pcDb.query(
    `INSERT INTO "Account" (id,"providerId","accountId","userId","updatedAt") VALUES ('owner-mapping','rock','owner','local-owner',CURRENT_TIMESTAMP)`,
  );
  const rcUrl = await socket(rcDb),
    pcUrl = await socket(pcDb);
  if (process.argv.includes("--desktop")) {
    process.env.DIRECT_URL = pcUrl;
    process.env.DATABASE_ENVIRONMENT = "development";
    const { database } = await import("../scripts/database.ts");
    const { seedFoundation } = await import("../scripts/seed-foundation.ts");
    const { seedReferences } = await import("../scripts/seed-references.ts");
    const fixtureClient = database();
    try {
      await seedFoundation(fixtureClient);
      await seedReferences(fixtureClient);
    } finally {
      await fixtureClient.$disconnect();
    }
  }
  await start(rock, 3298, {
    DATABASE_URL: rcUrl,
    DATABASE_URL_UNPOOLED: rcUrl,
    NEXTAUTH_URL: rcOrigin,
    NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
    TWO_FACTOR_SECRET_KEY: randomBytes(32).toString("base64"),
    ROCK_OIDC_ENABLED: "true",
    OIDC_ISSUER: issuer,
    OIDC_PROGRAM_ORIGIN: pcOrigin,
    OIDC_PROGRAM_CLIENT_SECRET: clientSecret,
    OIDC_COOKIE_KEY: randomBytes(32).toString("hex"),
    OIDC_SIGNING_JWKS: JSON.stringify({ keys: [signingKey] }),
    OIDC_ACCESS_OWNER_ID: "owner",
  });
  await start(root, 3299, {
    DATABASE_URL: pcUrl,
    DIRECT_URL: pcUrl,
    BETTER_AUTH_URL: pcOrigin,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    NEXT_PUBLIC_COMPASS_SSO_ENABLED: "true",
    COMPASS_OIDC_ISSUER: issuer,
    COMPASS_OIDC_CLIENT_SECRET: clientSecret,
  });
  const owner = jars();
  assert.equal((await request(owner, pcOrigin + "/api/users")).status, 401);
  assert.equal(
    (
      await post(owner, pcOrigin, "/api/auth/sign-in/email", {
        email: "x",
        password,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await post(owner, pcOrigin, "/api/auth/sign-in/social", {
        provider: "rock",
        idToken: { token: "forged" },
      })
    ).status,
    400,
  );
  await rockLogin(owner);
  assert.equal(await programLogin(owner), pcOrigin + "/capabilities");
  const sessionCount = (
    await pcDb.query('SELECT COUNT(*)::int AS n FROM "Session"')
  ).rows[0].n;
  const replay = await request(owner, lastCallback);
  assert.ok(
    [302, 303, 400, 401].includes(replay.status),
    "OAuth callback replay denied",
  );
  assert.equal(
    (await pcDb.query('SELECT COUNT(*)::int AS n FROM "Session"')).rows[0].n,
    sessionCount,
  );
  assert.equal((await request(owner, pcOrigin + "/api/users")).status, 200);
  const rockLink = 'href="https://www.vrocks.org/workspace?rock=1"';
  assert.ok(
    (await (await request(owner, pcOrigin + "/settings")).text()).includes(
      rockLink,
    ),
  );
  await rcDb.query('UPDATE "User" SET "rockAccess"=false WHERE id=$1', [
    "owner",
  ]);
  const programOnlyPage = await request(owner, pcOrigin + "/settings");
  assert.equal(
    programOnlyPage.status,
    200,
    "Program access remains independent of Rock access",
  );
  assert.ok(
    !(await programOnlyPage.text()).includes(rockLink),
    "Rock link follows live central access",
  );
  await rcDb.query('UPDATE "User" SET "rockAccess"=true WHERE id=$1', [
    "owner",
  ]);
  assert.ok(
    (await (await request(owner, rcOrigin + "/settings")).text()).includes(
      "https://pc.vrocks.org",
    ),
  );
  const rockOnly = jars();
  await rockLogin(rockOnly, "employee@example.invalid");
  assert.ok(
    !(await (await request(rockOnly, rcOrigin + "/settings")).text()).includes(
      "https://pc.vrocks.org",
    ),
    "Rock-only employee cannot see the Program link",
  );
  assert.equal(
    (
      await pcDb.query(
        'SELECT "idToken" FROM "Account" WHERE "providerId"=\'rock\'',
      )
    ).rows[0].idToken,
    null,
    "no account-wide ID token retained",
  );
  if (process.argv.includes("--desktop")) {
    const { chromium, expect } = await import("@playwright/test");
    const { mkdir } = await import("node:fs/promises");
    const { navigation } = await import("../src/lib/navigation.ts");
    const proxy = await compassBrowserProxy();
    let browser;
    try {
      browser = await chromium.launch({ proxy: { server: proxy.server } });
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        ignoreHTTPSErrors: true,
      });
      await context.addCookies(
        [...owner.rock].map(([name, value]) => ({
          name,
          value,
          url: rcOrigin,
          httpOnly: true,
          secure: true,
          sameSite: "Lax",
        })),
      );
      const page = await context.newPage(),
        errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(pcOrigin + "/login");
      await page
        .getByRole("button", { name: "Continue with Compass Authentication" })
        .click();
      await expect(page).toHaveURL(pcOrigin + "/capabilities", {
        timeout: 30000,
      });
      await mkdir("outputs/sso", { recursive: true });
      await page.setViewportSize({ width: 1280, height: 1000 });
      await expect(
        page.getByRole("heading", { name: "Domains", exact: true }),
      ).toBeVisible();
      for (const theme of ["light", "dark"]) {
        await page.getByRole("button", { name: "Theme", exact: true }).click();
        const themeOption = page.getByRole("menuitemradio", {
          name: theme === "dark" ? "Dark" : "Light",
          exact: true,
        });
        await themeOption.focus();
        await themeOption.press("Enter");
        await page.keyboard.press("Escape");
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const logo = page
          .getByRole("link", { name: "Program Compass home" })
          .locator("img:visible");
        await expect(logo).toHaveAttribute(
          "src",
          new RegExp(`program-compass-${theme}-v1`),
        );
        await expect
          .poll(() =>
            logo.evaluate((img) => img.complete && img.naturalWidth > 0),
          )
          .toBe(true);
        await expect(
          page.locator(
            `link[rel="icon"][media="(prefers-color-scheme: ${theme})"]`,
          ),
        ).toHaveAttribute(
          "href",
          `/branding/program-compass-favicon-${theme}-v1.png`,
        );
        await page.screenshot({
          path: `outputs/sso/program-branding-${theme}-1280.png`,
          fullPage: true,
        });
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      for (const item of navigation) {
        await page.goto(pcOrigin + item.href);
        await expect(page.locator("main h1").first()).toBeVisible();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          item.href,
        );
      }
      await mkdir("outputs/sso", { recursive: true });
      await page.goto(pcOrigin + "/reports");
      await page.screenshot({
        path: "outputs/sso/sso-reports-1440.png",
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 1000 });
      for (const item of navigation) {
        await page.goto(pcOrigin + item.href);
        const switcher = page
          .locator("header")
          .getByRole("button", { name: "Switch application" });
        await switcher.click();
        if (item === navigation[0]) {
          await delay(400);
          await page.screenshot({ path: "outputs/sso/compass-menu.png" });
        }
        await expect(
          page
            .locator("header")
            .getByRole("link", { name: "Rock Compass", exact: true }),
        ).toHaveAttribute("href", "https://www.vrocks.org/workspace?rock=1");
        await expect(
          page
            .locator("aside")
            .getByRole("link", { name: "Rock Compass", exact: true }),
        ).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(switcher).toBeFocused();
        const rockBounds = await switcher.boundingBox();
        const themeBounds = await page
          .getByRole("button", { name: "Theme", exact: true })
          .boundingBox();
        assert.ok(
          rockBounds &&
            themeBounds &&
            rockBounds.x + rockBounds.width <= themeBounds.x,
        );
        await page.keyboard.press("Tab");
        await expect(
          page.getByRole("button", { name: "Theme", exact: true }),
        ).toBeFocused();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          item.href,
        );
      }
      await page.getByRole("button", { name: "Switch application" }).click();
      await page
        .getByRole("link", { name: "Rock Compass", exact: true })
        .click();
      await expect(page).toHaveURL(
        new RegExp(`^${rcOrigin.replaceAll(".", "\\.")}/`),
      );
      const programItem = page.getByRole("menuitem", {
        name: "Program Compass",
        exact: true,
      });
      // The first click can land before Rock's top bar hydrates.
      await expect(async () => {
        await page.getByRole("button", { name: "Switch application" }).click();
        await expect(programItem).toBeVisible({ timeout: 1000 });
      })
        .toPass({ timeout: 20000 })
        .catch(async (error) => {
          await page.screenshot({ path: "outputs/sso/failure.png" });
          throw error;
        });
      await programItem.click();
      await expect(page).toHaveURL(
        new RegExp(`^${pcOrigin.replaceAll(".", "\\.")}/`),
      );
      await page.goto(pcOrigin + "/settings");
      await expect(
        page.getByRole("button", { name: "Sign out of all Compass apps" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Sign out", exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: "outputs/sso/sso-settings-1280.png",
        fullPage: true,
      });
      await signInExperience(browser, page, errors, expect);
      assert.deepEqual(errors, []);
      console.log(
        `PASS: browser OIDC login and ${navigation.length} authenticated desktop routes at 1440/1280px`,
      );
    } finally {
      await browser?.close();
      await proxy.close();
    }
  }
  const beforeChecks = logs[1].value.split("COMPASS_INTROSPECTION").length;
  assert.equal((await request(owner, pcOrigin + "/settings")).status, 200);
  await delay(50);
  assert.equal(
    logs[1].value.split("COMPASS_INTROSPECTION").length - beforeChecks,
    1,
    "one central validation per page request",
  );
  const logoutClaims = {
    sid: "test-nonexistent-session",
    events: { "http://schemas.openid.net/event/backchannel-logout": {} },
  };
  async function logoutToken(
    claims = logoutClaims,
    audience = "program-compass",
  ) {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid: signingKey.kid })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setJti("synthetic-replay-test")
      .sign(privateKey);
  }
  async function deliver(token) {
    return request(owner, pcOrigin + "/api/sso/backchannel-logout", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ logout_token: token }),
    });
  }
  const signed = await logoutToken();
  assert.equal((await deliver(signed)).status, 200);
  assert.equal(
    (await deliver(signed)).status,
    400,
    "signed logout replay rejected",
  );
  assert.equal(
    (await deliver(await logoutToken(logoutClaims, "different-client"))).status,
    400,
  );
  assert.equal(
    (await deliver(await logoutToken({ ...logoutClaims, nonce: "invalid" })))
      .status,
    400,
  );
  const local = (
    await pcDb.query(`SELECT * FROM "Session" WHERE "userId"='local-owner'`)
  ).rows[0];
  assert.equal(local.ssoSubject, "owner");
  assert.ok(local.ssoSid);
  assert.ok(local.ssoAccessToken && !local.ssoAccessToken.startsWith("eyJ"));
  const browserSession = await request(
    owner,
    pcOrigin + "/api/auth/get-session",
  ).then((r) => r.text());
  assert.ok(
    !browserSession.includes(local.ssoAccessToken) &&
      !browserSession.includes("ssoIdToken"),
  );
  const csrfAttempt = await request(owner, pcOrigin + "/api/users", {
    method: "POST",
    headers: {
      origin: "https://evil.vrocks.org",
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(csrfAttempt.status, 403);
  const durations = [];
  for (let i = 0; i < 20; i++) {
    const t = performance.now();
    assert.equal((await request(owner, pcOrigin + "/api/users")).status, 200);
    durations.push(performance.now() - t);
  }
  durations.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      protectedApiMeanMs: durations.reduce((a, b) => a + b) / 20,
      p95Ms: durations[18],
    }),
  );
  const burstStart = performance.now();
  const burst = await Promise.all(
    Array.from({ length: 25 }, () => request(owner, pcOrigin + "/api/users")),
  );
  assert.ok(
    burst.every((response) => response.status === 200),
    "concurrent protected requests remain authorized",
  );
  console.log(
    JSON.stringify({
      concurrentProtectedRequests: 25,
      totalMs: performance.now() - burstStart,
    }),
  );
  const employee = jars();
  await rockLogin(employee, "employee@example.invalid");
  assert.ok((await programLogin(employee)).includes("reason=denied"));
  assert.equal(
    (await pcDb.query(`SELECT COUNT(*)::int AS n FROM "User"`)).rows[0].n,
    1,
    "no implicit user creation",
  );
  await pcDb.query("UPDATE \"User\" SET role='viewer' WHERE id='local-owner'");
  assert.equal(
    (await request(owner, pcOrigin + "/api/users")).status,
    403,
    "local permissions remain independent and live",
  );
  await pcDb.query("UPDATE \"User\" SET role='admin' WHERE id='local-owner'");
  await rcDb.query(
    `UPDATE "ApplicationGrant" SET enabled=false WHERE "userId"='owner'`,
  );
  assert.equal(
    (await request(owner, pcOrigin + "/api/users")).status,
    401,
    "revocation immediate on next request",
  );
  await rcDb.query(
    `UPDATE "ApplicationGrant" SET enabled=true WHERE "userId"='owner'`,
  );
  assert.equal(
    (await request(owner, pcOrigin + "/api/users")).status,
    401,
    "regrant cannot revive old local session",
  );
  assert.equal(await programLogin(owner), pcOrigin + "/capabilities");
  assert.equal(
    (await post(owner, pcOrigin, "/api/auth/sign-out", {})).status,
    200,
  );
  assert.equal((await request(owner, pcOrigin + "/api/users")).status, 401);
  assert.equal(
    (await request(owner, rcOrigin + "/api/auth/session").then((r) => r.json()))
      .user.id,
    "owner",
    "local logout preserves Rock",
  );
  assert.equal(await programLogin(owner), pcOrigin + "/capabilities");
  const coordinatedSid = (
    await pcDb.query(
      'SELECT "ssoSid" FROM "Session" WHERE "userId"=\'local-owner\' ORDER BY "createdAt" DESC LIMIT 1',
    )
  ).rows[0].ssoSid;
  const logout = await post(owner, pcOrigin, "/api/sso/logout", {});
  assert.equal(logout.status, 200);
  const endUrl = new URL((await logout.json()).url);
  // ID tokens last five minutes, while the existing local session lasts eight
  // hours. The provider must still accept a valid expired logout hint.
  const now = Math.floor(Date.now() / 1000);
  const oldHint = await new SignJWT({ sid: coordinatedSid })
    .setProtectedHeader({ alg: "RS256", kid: signingKey.kid })
    .setIssuer(issuer)
    .setAudience("program-compass")
    .setSubject("owner")
    .setIssuedAt(now - 600)
    .setExpirationTime(now - 300)
    .sign(privateKey);
  endUrl.searchParams.set("id_token_hint", oldHint);
  let end = await request(owner, endUrl.href);
  if (end.status === 200) {
    const html = await end.text();
    const xsrf = html.match(/name="xsrf" value="([^"]+)"/);
    assert.ok(xsrf, html);
    end = await request(owner, issuer + "/session/end/confirm", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ xsrf: xsrf[1], logout: "yes" }),
    });
  }
  assert.ok([302, 303].includes(end.status), await end.text());
  assert.equal(
    (await request(owner, rcOrigin + "/api/auth/session").then((r) => r.json()))
      .user,
    undefined,
  );
  assert.equal((await request(owner, pcOrigin + "/api/users")).status, 401);
  assert.ok(
    (
      await pcDb.query(
        `SELECT COUNT(*)::int AS n FROM "ChangeEvent" WHERE action='sso.backchannel.logout' AND "entityId"=$1`,
        [coordinatedSid],
      )
    ).rows[0].n > 0,
    "signed logout delivered and audited",
  );
  await rockLogin(owner);
  assert.equal(await programLogin(owner), pcOrigin + "/capabilities");
  children[0].kill();
  await delay(250);
  const outageStart = performance.now();
  assert.equal(
    (await request(owner, pcOrigin + "/api/users")).status,
    503,
    "central outage fails closed",
  );
  assert.ok(
    performance.now() - outageStart < 4000,
    "validation failure is bounded",
  );
  assert.equal(
    (await post(owner, pcOrigin, "/api/auth/sign-out", {})).status,
    200,
    "local logout works during central outage",
  );
  console.log(
    "PASS: two actual apps, PKCE callback, explicit identity mapping, separate sessions, default deny, CSRF, immediate revocation, local and coordinated logout",
  );
} catch (error) {
  for (const log of logs) console.error(log.value.slice(-7000));
  throw error;
} finally {
  for (const child of children) child.kill();
  await delay(500);
  for (const server of sockets) await server.stop();
  await rcDb.close();
  await pcDb.close();
}
