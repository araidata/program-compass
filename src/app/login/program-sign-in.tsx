"use client";

import {
  CompassSignIn,
  type SignInReason,
} from "@/components/compass/compass-sign-in";

function returnTo() {
  const candidate = new URLSearchParams(window.location.search).get("returnTo");
  return candidate?.startsWith("/") &&
    !candidate.startsWith("//") &&
    !candidate.includes("\\")
    ? candidate
    : "/";
}

export function ProgramSignIn(props: {
  reason: SignInReason;
  fromSwitcher: boolean;
}) {
  return (
    <CompassSignIn
      appId="program"
      errorCallbackURL="/login?reason=denied"
      returnTo={returnTo}
      {...props}
    />
  );
}
