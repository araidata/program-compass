import { redirect } from "next/navigation";
import { authenticationDisabled } from "@/lib/auth-mode";
import { signInReason } from "@/lib/sign-in-reason";
import { ProgramSignIn } from "./program-sign-in";

export const metadata = { title: "Sign in" };
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    reason?: string | string[];
    error?: string | string[];
    from?: string | string[];
  }>;
}) {
  if (authenticationDisabled) redirect("/");
  const { reason, error, from } = await searchParams;
  return (
    <ProgramSignIn
      reason={signInReason(reason, error)}
      fromSwitcher={from === "switcher"}
    />
  );
}
