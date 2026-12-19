import { authenticationDisabled } from "@/lib/auth-mode";
import { backchannelLogout } from "@/lib/server/sso";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (authenticationDisabled) return new Response(null, { status: 404 });
  if (
    !request.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded")
  )
    return new Response(null, { status: 415 });
  const body = await request.text();
  if (body.length > 16384) return new Response(null, { status: 413 });
  const token = new URLSearchParams(body).get("logout_token");
  if (!token) return new Response(null, { status: 400 });
  try {
    await backchannelLogout(token);
    return new Response(null, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, {
      status: 400,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
