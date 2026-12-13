"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function LoginForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const candidate = new URLSearchParams(window.location.search).get(
        "returnTo",
      );
      const returnTo =
        candidate?.startsWith("/") &&
        !candidate.startsWith("//") &&
        !candidate.includes("\\")
          ? candidate
          : "/";
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "rock",
          callbackURL: returnTo,
          errorCallbackURL: "/login?reason=denied",
        }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== "string") throw new Error();
      window.location.assign(result.url);
    } catch {
      setMessage("Sign-in is temporarily unavailable. Please try again.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {message && <p role="alert">{message}</p>}
      <Button type="submit" disabled={busy}>
        {busy ? "Connecting…" : "Continue with Rock Compass"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Use your Rock Compass account. Application access is managed by your
        administrator.
      </p>
    </form>
  );
}
