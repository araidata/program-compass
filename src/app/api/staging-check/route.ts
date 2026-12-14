export const runtime = "nodejs";
export async function GET() {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.DATABASE_ENVIRONMENT !== "preview" ||
    process.env.COMPASS_PROTECTED_PREVIEW !== "true"
  )
    return new Response(null, { status: 404 });
  const url =
    process.env.COMPASS_OIDC_ISSUER + "/.well-known/openid-configuration";
  const results = [];
  for (const explicit of [false, true]) {
    try {
      const r = await fetch(url, {
        cache: "no-store",
        redirect: "manual",
        headers: explicit
          ? {
              "x-vercel-trusted-oidc-idp-token": process.env.VERCEL_OIDC_TOKEN!,
              "x-compass-staging-validation":
                process.env.COMPASS_PREVIEW_VALIDATION_SECRET!,
            }
          : undefined,
      });
      const body = await r.text();
      results.push({
        explicit,
        status: r.status,
        error: r.headers.get("x-vercel-error"),
        mitigated: r.headers.get("x-vercel-mitigated"),
        body: r.status === 200 ? "discovery" : body.slice(0, 160),
      });
    } catch (error) {
      results.push({
        explicit,
        error: error instanceof Error ? error.message : "failed",
      });
    }
  }
  return Response.json(
    {
      environment: process.env.VERCEL_ENV,
      workloadIdentity: !!process.env.VERCEL_OIDC_TOKEN,
      validation: !!process.env.COMPASS_PREVIEW_VALIDATION_SECRET,
      results,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
