import "server-only";
import { authenticationDisabled } from "@/lib/auth-mode";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { db } from "./db";
import { permits, type Permission } from "@/lib/permissions";

import { HttpError } from "./errors";
import { cache } from "react";
import { decryptSsoToken, centralAccess } from "./sso";
export { HttpError } from "./errors";

export const currentUser = cache(async function currentUser(
  requestHeaders: Headers,
) {
  if (authenticationDisabled)
    return {
      id: null,
      name: "Unauthenticated visitor",
      email: "",
      role: "admin" as const,
      active: true,
      applications: [] as string[],
    };
  const session = await auth().api.getSession({
    headers: requestHeaders,
    query: { disableCookieCache: true },
  });
  if (!session || new Date(session.session.expiresAt) <= new Date())
    return null;
  const binding = await db().session.findUnique({
    where: { id: session.session.id },
  });
  if (!binding?.ssoSubject || !binding.ssoAccessToken || !binding.ssoSid)
    return null;
  const access = await centralAccess(
    await decryptSsoToken(binding.ssoAccessToken),
    binding.ssoSubject,
  );
  if (!access.active) {
    await db().$transaction(async (tx) => {
      const removed = await tx.session.deleteMany({
        where: { id: binding.id },
      });
      if (removed.count)
        await tx.changeEvent.create({
          data: {
            actorId: binding.userId,
            action: "sso.session.revoked",
            entityType: "Session",
            entityId: binding.id,
            details: {},
          },
        });
    });
    return null;
  }
  // Always read the account: no stale role/activation claims from cookie caches.
  const user = await db().user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
    },
  });
  return user?.active ? { ...user, applications: access.applications } : null;
});

export async function requireUser(
  requestHeaders: Headers,
  permission: Permission = "read",
) {
  const user = await currentUser(requestHeaders);
  if (!user) throw new HttpError(401, "Authentication required");
  if (!permits(user.role, permission))
    throw new HttpError(403, "Access denied");
  return user;
}

export async function requirePage(permission: Permission = "read") {
  let user;
  try {
    user = await currentUser(await headers());
  } catch {
    redirect("/login?reason=unavailable");
  }
  if (!user) redirect("/login?reason=expired");
  if (!permits(user.role, permission)) redirect("/access-denied");
  return user;
}
