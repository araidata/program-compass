import { authenticationDisabled } from "@/lib/auth-mode";
import { auth } from "@/lib/server/auth";
import { authConfig } from "@/lib/server/config";
import { db } from "@/lib/server/db";
import { decryptSsoToken, ssoConfig } from "@/lib/server/sso";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (authenticationDisabled) return new Response(null, { status: 404 });
  const { origin } = authConfig();
  if (request.headers.get("origin") !== origin)
    return new Response(null, { status: 403 });
  const session = await auth().api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true },
  });
  const binding =
    session &&
    (await db().session.findUnique({ where: { id: session.session.id } }));
  if (!binding?.ssoIdToken) return new Response(null, { status: 401 });
  const url = new URL(`${ssoConfig().issuer}/session/end`);
  url.searchParams.set(
    "id_token_hint",
    await decryptSsoToken(binding.ssoIdToken),
  );
  url.searchParams.set("post_logout_redirect_uri", `${origin}/login`);
  url.searchParams.set("client_id", ssoConfig().clientId);
  await db().changeEvent.create({
    data: {
      actorId: binding.userId,
      action: "sso.coordinated.logout.requested",
      entityType: "Session",
      entityId: binding.id,
      details: {},
    },
  });
  const response = await auth().api.signOut({
    headers: request.headers,
    asResponse: true,
  });
  const result = Response.json(
    { url: url.href },
    { headers: { "Cache-Control": "no-store" } },
  );
  for (const cookie of response.headers.getSetCookie())
    result.headers.append("Set-Cookie", cookie);
  return result;
}
