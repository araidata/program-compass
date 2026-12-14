// Staging transport only. Production never installs this wrapper.
// Keep OIDC discovery, introspection and signed callbacks behind Vercel protection.
export async function register() {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    process.env.COMPASS_PROTECTED_PREVIEW !== "true"
  )
    return;
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.DATABASE_ENVIRONMENT !== "preview"
  )
    throw new Error("Protected Compass transport requires isolated preview");
  const origins: unknown = JSON.parse(
    process.env.COMPASS_PREVIEW_ORIGINS || "null",
  );
  if (!Array.isArray(origins) || origins.length !== 3)
    throw new Error("Three preview origins required");
  const allowed = new Set<string>();
  for (const value of origins) {
    const u = new URL(value);
    if (
      u.protocol !== "https:" ||
      !u.hostname.endsWith(".vercel.app") ||
      u.origin !== value
    )
      throw new Error("Only exact HTTPS Vercel preview origins are permitted");
    allowed.add(value);
  }
  const { getVercelOidcTokenSync } = await import("@vercel/oidc");
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const u = new URL(
      typeof input === "string" || input instanceof URL ? input : input.url,
    );
    if (!allowed.has(u.origin)) return original(input, init);
    const token = getVercelOidcTokenSync();
    if (!token) throw new Error("Preview workload identity unavailable");
    const headers = new Headers(
      input instanceof Request ? input.headers : undefined,
    );
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
    headers.set("x-vercel-trusted-oidc-idp-token", token);
    const validation = process.env.COMPASS_PREVIEW_VALIDATION_SECRET;
    if (!validation)
      throw new Error("Staging validation credential unavailable");
    headers.set("x-compass-staging-validation", validation);
    return original(input, { ...init, headers, redirect: "error" });
  };
}
