import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "../src/instrumentation";

test("protected preview transport restricts workload credentials to exact preview origins", async () => {
  const original = globalThis.fetch;
  const names = [
    "NEXT_RUNTIME",
    "COMPASS_PROTECTED_PREVIEW",
    "VERCEL_ENV",
    "DATABASE_ENVIRONMENT",
    "COMPASS_PREVIEW_ORIGINS",
    "VERCEL_OIDC_TOKEN",
    "COMPASS_PREVIEW_VALIDATION_SECRET",
  ];
  const before = Object.fromEntries(
    names.map((name) => [name, process.env[name]]),
  );
  const calls: Array<{ input: unknown; init?: RequestInit }> = [];
  const fake: typeof fetch = async (input, init) => {
    calls.push({ input, init });
    return new Response("ok");
  };
  try {
    globalThis.fetch = fake;
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.COMPASS_PROTECTED_PREVIEW = "false";
    process.env.VERCEL_ENV = "production";
    await register();
    assert.equal(globalThis.fetch, fake);
    process.env.COMPASS_PROTECTED_PREVIEW = "true";
    await assert.rejects(register(), /isolated preview/);
    process.env.VERCEL_ENV = "preview";
    process.env.DATABASE_ENVIRONMENT = "preview";
    process.env.COMPASS_PREVIEW_ORIGINS = JSON.stringify([
      "https://rock-stage.vercel.app",
      "https://program-stage.vercel.app",
      "https://ai-stage.vercel.app",
    ]);
    process.env.VERCEL_OIDC_TOKEN = "synthetic-workload-token";
    process.env.COMPASS_PREVIEW_VALIDATION_SECRET =
      "synthetic-validation-secret";
    await register();
    await fetch("https://rock-stage.vercel.app/api/oidc/jwks", {
      headers: { "x-test": "retained" },
    });
    assert.equal(
      new Headers(calls[0].init?.headers).get(
        "x-vercel-trusted-oidc-idp-token",
      ),
      "synthetic-workload-token",
    );
    assert.equal(new Headers(calls[0].init?.headers).get("x-test"), "retained");
    assert.equal(calls[0].init?.redirect, "error");
    await fetch("https://www.vrocks.org/api/oidc/jwks");
    assert.equal(
      new Headers(calls[1].init?.headers).has(
        "x-vercel-trusted-oidc-idp-token",
      ),
      false,
    );
    await fetch("https://rock-stage.vercel.app.evil.invalid/");
    assert.equal(
      new Headers(calls[2].init?.headers).has(
        "x-vercel-trusted-oidc-idp-token",
      ),
      false,
    );
    process.env.COMPASS_PREVIEW_ORIGINS = JSON.stringify([
      "http://localhost",
      "https://program-stage.vercel.app",
      "https://ai-stage.vercel.app",
    ]);
    await assert.rejects(register(), /exact HTTPS/);
  } finally {
    globalThis.fetch = original;
    for (const name of names) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  }
});
