"use client";

// Shared by Program and AI Compass. Starts the existing SSO flow; every
// identity, access and session decision stays on the servers.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowIcon,
  COMPASS_APPS,
  CompassStage,
  CompassSteps,
  compassStyles as s,
  Destination,
  DestinationCard,
  type DialProps,
} from "./compass-stage";
import { ARRIVE_KEY, ATTEMPT_KEY, RETRY_KEY } from "./compass-arrival";

export type SignInReason =
  "auto" | "signed-out" | "denied" | "failed" | "unavailable";

const APPLICATIONS_URL = "https://www.vrocks.org/applications";
const LOOP_WINDOW_MS = 20_000;

// Browser storage can be blocked; sign-in must still work without it.
const store = {
  get(key: string) {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.sessionStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key: string) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {}
  },
};

/** Two automatic attempts per window; a third means the session is not sticking. */
function mayAutoStart() {
  const now = Date.now();
  const recent = (store.get(ATTEMPT_KEY) ?? "")
    .split(",")
    .map(Number)
    .filter((at) => at > now - LOOP_WINDOW_MS);
  if (recent.length >= 2) return false;
  // Without storage a loop could not be detected, so ask for a click instead.
  return store.set(ATTEMPT_KEY, [...recent, now].join(","));
}

export function CompassSignIn({
  appId,
  reason,
  fromSwitcher = false,
  errorCallbackURL,
  returnTo,
}: {
  appId: "program" | "ai";
  reason: SignInReason;
  /** The switcher already confirmed identity and access before the hand-off. */
  fromSwitcher?: boolean;
  errorCallbackURL: string;
  returnTo?: () => string;
}) {
  const app = COMPASS_APPS[appId];
  const [view, setView] = useState<SignInReason>(reason);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<{ left: number; total: number } | null>(
    null,
  );
  const started = useRef(false);

  const begin = useCallback(
    async (automatic: boolean) => {
      setBusy(true);
      try {
        if (automatic && !mayAutoStart()) {
          setView("failed");
          setBusy(false);
          return;
        }
        const response = await fetch("/api/auth/sign-in/social", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "rock",
            callbackURL: returnTo?.() ?? "/",
            errorCallbackURL,
          }),
        });
        const result = await response.json();
        if (!response.ok || typeof result.url !== "string") throw new Error();
        store.set(ARRIVE_KEY, "1");
        // Replacing keeps Back pointed at the page the person came from.
        if (automatic) window.location.replace(result.url);
        else window.location.assign(result.url);
      } catch {
        setView("unavailable");
        setBusy(false);
      }
    },
    [errorCallbackURL, returnTo],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    store.remove(ARRIVE_KEY);
    if (reason === "auto") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- starts an external sign-in once
      void begin(true);
    }
  }, [begin, reason]);

  // Back can restore this page exactly as it was left, mid-connection.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setBusy(false);
      setView((current) => (current === "auto" ? "signed-out" : current));
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  // Outage: retry with a growing delay, three times, only while visible.
  useEffect(() => {
    if (view !== "unavailable") return;
    const attempt = Number(store.get(RETRY_KEY) ?? 0);
    if (attempt >= 3) return;
    const total = 8 * 2 ** attempt;
    let left = total;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      left -= 1;
      setWait({ left, total });
      if (left > 0) return;
      window.clearInterval(timer);
      if (store.set(RETRY_KEY, String(attempt + 1)))
        window.location.replace("/");
    }, 1000);
    return () => window.clearInterval(timer);
  }, [view]);

  const retryNow = () => {
    store.remove(RETRY_KEY);
    store.remove(ATTEMPT_KEY);
    window.location.replace("/");
  };

  const dial: DialProps = { apps: [app], active: 0, solo: true };
  let content: React.ReactNode;
  if (view === "auto") {
    dial.progress = fromSwitcher ? 0.72 : 0.12;
    content = (
      <>
        <h1 className="sr-only">Signing in to {app.name}</h1>
        <div role="status">
          <DestinationCard app={app} />
          <CompassSteps
            appName={app.name}
            states={
              fromSwitcher
                ? ["done", "done", "doing"]
                : ["doing", "todo", "todo"]
            }
          />
        </div>
      </>
    );
  } else if (view === "denied") {
    dial.progress = 0.36;
    // Swing off course toward the top, clear of the readout.
    dial.offset = app.bearing > 180 ? 70 : -70;
    dial.hunt = 0.7;
    dial.readout = ["Access needed", app.name];
    content = (
      <>
        <DestinationCard app={app} />
        <CompassSteps appName={app.name} states={["done", "failed", "todo"]} />
        <h1 className={s.title}>You don’t have access yet</h1>
        <p className={s.text} role="alert">
          Your sign-in worked. Ask your administrator to add {app.name} to your
          account.
        </p>
        <a className={s.primary} href={APPLICATIONS_URL}>
          Back to applications <ArrowIcon />
        </a>
      </>
    );
  } else if (view === "unavailable") {
    dial.hunt = 1.4;
    dial.progress = wait ? wait.left / wait.total : 0;
    dial.readout = ["No signal", wait ? "Retrying" : "Waiting"];
    content = (
      <>
        <Destination app={app} />
        <h1 className={s.title}>Sign-in isn’t responding</h1>
        <p className={s.text}>
          <span role="alert">Compass Authentication couldn’t be reached.</span>{" "}
          {wait && wait.left > 0
            ? `Trying again in ${wait.left} ${wait.left === 1 ? "second" : "seconds"}.`
            : "Try again in a moment."}
        </p>
        <button type="button" className={s.primary} onClick={retryNow}>
          Try now <ArrowIcon />
        </button>
      </>
    );
  } else {
    const failed = view === "failed";
    dial.hunt = failed ? 1 : 0.5;
    dial.progress = busy ? 0.12 : 0;
    content = (
      <>
        <Destination app={app} />
        <h1 className={s.title}>
          {failed ? "Sign-in didn’t finish" : "You’re signed out"}
        </h1>
        <p className={s.text} role={failed ? "alert" : undefined}>
          {failed
            ? "Nothing was changed. Try again, and contact your administrator if it keeps happening."
            : "Sign in once and every Compass application you have access to opens without asking again."}
        </p>
        <button
          type="button"
          className={s.primary}
          disabled={busy}
          onClick={() => begin(false)}
        >
          {busy ? "Connecting…" : "Continue with Compass Authentication"}{" "}
          {!busy && <ArrowIcon />}
        </button>
      </>
    );
  }

  return (
    <CompassStage
      title="Compass Authentication"
      color={app.color}
      warning={view === "denied" || view === "failed" || view === "unavailable"}
      dial={dial}
    >
      <div
        key={view}
        className={view === "auto" && fromSwitcher ? undefined : s.view}
      >
        {content}
      </div>
    </CompassStage>
  );
}
