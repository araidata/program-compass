/**
 * Decides which sign-in screen to show. Only an expired or missing session
 * starts automatically: an explicit sign-out must never sign back in.
 */
export function signInReason(
  reason: string | string[] | undefined,
  error?: string | string[],
) {
  if (reason === "unavailable") return "unavailable" as const;
  if (error === "access_denied") return "denied" as const;
  if (error !== undefined || reason === "denied") return "failed" as const;
  if (reason === "expired") return "auto" as const;
  return "signed-out" as const;
}

const KNOWN_APPLICATIONS = ["rock", "ai", "program"];
/** Applications reported by central introspection, limited to known ids. */
export function grantedApplications(rockAccess: boolean, reported: unknown) {
  const ids = Array.isArray(reported) ? reported : [];
  return KNOWN_APPLICATIONS.filter((id) =>
    id === "rock" ? rockAccess : ids.includes(id),
  );
}
