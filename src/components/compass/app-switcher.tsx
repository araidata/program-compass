"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AppIcon, COMPASS_APPS } from "./compass-stage";
import s from "./app-switcher.module.css";

const URLS: Record<string, string> = {
  rock: "https://www.vrocks.org/workspace?rock=1",
  ai: "https://aic.vrocks.org/?from=switcher",
  program: "https://pc.vrocks.org/?from=switcher",
};
const ORDER = ["rock", "ai", "program"];

/** Lists only applications the server reports as granted to this person. */
export function AppSwitcher({
  current,
  applications,
}: {
  current: "program" | "ai";
  applications: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const others = ORDER.filter(
    (id) => id !== current && applications.includes(id),
  );

  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  if (!others.length) return null;
  const app = COMPASS_APPS[current];
  return (
    <div
      ref={root}
      className={s.switcher}
      onBlur={(event) => {
        if (
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={s.trigger}
        aria-label="Switch application"
        aria-expanded={open}
        aria-controls="compass-app-switcher"
        onClick={() => setOpen(!open)}
        style={{ "--c": app.color } as CSSProperties}
      >
        <AppIcon app={app} size={16} />
        {app.name}
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.6}
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id="compass-app-switcher" className={s.panel} hidden={!open}>
        <ul>
          {others.map((id) => (
            <li key={id}>
              <a
                href={URLS[id]}
                aria-label={COMPASS_APPS[id].name}
                style={{ "--c": COMPASS_APPS[id].color } as CSSProperties}
              >
                <span className={s.glyph}>
                  <AppIcon app={COMPASS_APPS[id]} size={21} />
                </span>
                <span>
                  <b>{COMPASS_APPS[id].name}</b>
                  <small>{COMPASS_APPS[id].tagline}</small>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <a className={s.all} href="https://www.vrocks.org/applications">
          All applications
        </a>
      </div>
    </div>
  );
}
