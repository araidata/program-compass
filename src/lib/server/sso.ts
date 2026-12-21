import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { symmetricEncrypt, symmetricDecrypt } from "better-auth/crypto";
import { db } from "./db";
import { authConfig } from "./config";
import { grantedApplications } from "@/lib/sign-in-reason";

export const ssoRequest = new AsyncLocalStorage<{ binding?: SsoBinding }>();
type SsoBinding = {
  ssoSubject: string;
  ssoSid: string;
  ssoAccessToken: string;
  ssoIdToken: string;
};

export function ssoConfig() {
  const issuer = process.env.COMPASS_OIDC_ISSUER;
  const clientSecret = process.env.COMPASS_OIDC_CLIENT_SECRET;
  if (!issuer || !clientSecret || clientSecret.length < 32)
    throw new Error("Compass SSO configuration required");
  const url = new URL(issuer);
  const isolatedPreview =
    process.env.VERCEL_ENV === "preview" &&
    process.env.DATABASE_ENVIRONMENT === "preview" &&
    url.protocol === "https:" &&
    url.hostname.endsWith(".vercel.app") &&
    !url.username &&
    !url.password &&
    !url.port &&
    !url.search &&
    !url.hash;
  if (
    process.env.VERCEL_ENV === "preview" &&
    (!isolatedPreview ||
      !new URL(authConfig().origin).hostname.endsWith(".vercel.app"))
  )
    throw new Error("Isolated preview issuer and application origin required");
  if (
    issuer !== "https://www.vrocks.org/api/oidc" &&
    !isolatedPreview &&
    !(process.env.NODE_ENV !== "production" && url.hostname === "localhost")
  )
    throw new Error("Unregistered Compass issuer");
  return { issuer, clientSecret, clientId: "program-compass" };
}

let keySet: ReturnType<typeof createRemoteJWKSet> | undefined;
function keys() {
  return (keySet ??= createRemoteJWKSet(new URL(`${ssoConfig().issuer}/jwks`), {
    timeoutDuration: 2500,
  }));
}

export async function centralAccess(token: string, subject: string) {
  const { issuer, clientId, clientSecret } = ssoConfig();
  const response = await fetch(`${issuer}/token/introspection`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ token }),
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Central session validation unavailable");
  const result = await response.json();
  const active =
    result.active === true &&
    result.sub === subject &&
    result.client_id === clientId &&
    typeof result.exp === "number" &&
    result.exp > Date.now() / 1000;
  const rockAccess = active && result.rock_access === true;
  return {
    active,
    applications: active
      ? grantedApplications(rockAccess, result.compass_applications)
      : [],
  };
}

export async function introspect(token: string, subject: string) {
  return (await centralAccess(token, subject)).active;
}

// Called only after Better Auth has verified the code-flow ID token AND nonce.
// Repeat issuer/audience/algorithm verification against our pinned authority.
export async function captureSsoIdentity(tokens: {
  accessToken?: string;
  idToken?: string;
}) {
  if (!tokens.accessToken || !tokens.idToken || !ssoRequest.getStore())
    return null;
  const { issuer, clientId } = ssoConfig();
  const { payload } = await jwtVerify(tokens.idToken, keys(), {
    issuer,
    audience: clientId,
    algorithms: ["RS256"],
    requiredClaims: ["sub", "sid", "iat", "exp"],
  });
  if (
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    !(await introspect(tokens.accessToken, payload.sub))
  )
    return null;
  const response = await fetch(`${issuer}/me`, {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) return null;
  const profile = await response.json();
  if (profile.sub !== payload.sub || typeof profile.email !== "string")
    return null;
  const mapping = await db().account.findUnique({
    where: {
      providerId_accountId: { providerId: "rock", accountId: payload.sub },
    },
    include: { user: true },
  });
  if (!mapping?.user.active) return null;
  const key = authConfig().secret;
  ssoRequest.getStore()!.binding = {
    ssoSubject: payload.sub,
    ssoSid: payload.sid,
    ssoAccessToken: await symmetricEncrypt({ key, data: tokens.accessToken }),
    ssoIdToken: await symmetricEncrypt({ key, data: tokens.idToken }),
  };
  return {
    sub: payload.sub,
    email: profile.email,
    emailVerified: false,
    name: typeof profile.name === "string" ? profile.name : mapping.user.name,
  };
}

export async function decryptSsoToken(value: string) {
  return symmetricDecrypt({ key: authConfig().secret, data: value });
}

export async function backchannelLogout(token: string) {
  const { issuer, clientId } = ssoConfig();
  const { payload } = await jwtVerify(token, keys(), {
    issuer,
    audience: clientId,
    algorithms: ["RS256"],
    maxTokenAge: "2m",
    requiredClaims: ["iat", "jti", "sid"],
  });
  const events = payload.events as Record<string, unknown> | undefined;
  if (
    typeof payload.sid !== "string" ||
    typeof payload.jti !== "string" ||
    payload.nonce !== undefined ||
    !events ||
    !Object.hasOwn(events, "http://schemas.openid.net/event/backchannel-logout")
  )
    throw new Error("Invalid logout token");
  await db().$transaction(async (tx) => {
    // Unique jti is the replay barrier. The deletion and audit commit with it.
    await tx.ssoLogoutReceipt.create({
      data: { id: payload.jti!, expiresAt: new Date(Date.now() + 5 * 60_000) },
    });
    const deleted = await tx.session.deleteMany({
      where: {
        ssoSid: payload.sid as string,
        ...(typeof payload.sub === "string" ? { ssoSubject: payload.sub } : {}),
      },
    });
    await tx.changeEvent.create({
      data: {
        action: "sso.backchannel.logout",
        entityType: "Session",
        entityId: payload.sid as string,
        details: { sid: payload.sid as string, sessions: deleted.count },
      },
    });
    await tx.ssoLogoutReceipt.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  });
}
