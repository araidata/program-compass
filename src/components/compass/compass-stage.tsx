"use client";

// Shared Compass Authentication presentation. The same file ships in Rock,
// Program and AI Compass so a hand-off between them looks like one screen.
// It is presentation only: identity and access are decided on the servers.
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import s from "./compass-stage.module.css";

export type CompassApp = {
  id: string;
  name: string;
  color: string;
  tagline: string;
  bearing: number;
};

export const COMPASS_APPS: Record<string, CompassApp> = {
  rock: {
    id: "rock",
    name: "Rock Compass",
    color: "#7AA2FF",
    tagline: "Goals, Rocks & Execution",
    bearing: 0,
  },
  ai: {
    id: "ai",
    name: "AI Compass",
    color: "#C08BFF",
    tagline: "AI Risk & Governance",
    bearing: 120,
  },
  program: {
    id: "program",
    name: "Program Compass",
    color: "#2DD4BF",
    tagline: "Planning, Roadmap & Capacity",
    bearing: 240,
  },
};

const ICONS: Record<string, ReactNode> = {
  rock: (
    <>
      <path d="M4 18 9 8l4 6 3-4 4 8Z" />
      <path d="M4 18h16" />
    </>
  ),
  ai: (
    <>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
      <rect x="7" y="7" width="10" height="10" rx="3" />
      <path d="M10 12h4" />
    </>
  ),
  program: (
    <>
      <rect x="4" y="5" width="16" height="4" rx="1" />
      <rect x="4" y="11" width="10" height="4" rx="1" />
      <rect x="4" y="17" width="6" height="2" rx="1" />
    </>
  ),
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function AppIcon({
  app,
  size = 24,
}: {
  app: { id: string; name: string };
  size?: number;
}) {
  if (!ICONS[app.id]) return <>{initials(app.name)}</>;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[app.id]}
    </svg>
  );
}

export function ArrowIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

const WARN = "#FFB86B";
const TICKS = Array.from({ length: 72 }, (_, i) => i);
const CARDINALS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
];
export const heading = (bearing: number) =>
  `${String(bearing).padStart(3, "0")}° ${CARDINALS[Math.round(bearing / 22.5) % 16]}`;

// Rounded so server and browser render identical SVG.
const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { x: round(200 + r * Math.cos(a)), y: round(200 + r * Math.sin(a)) };
};
const angleGap = (a: number, b: number) =>
  Math.abs(((((a - b) % 360) + 540) % 360) - 180);

export type DialProps = {
  apps: CompassApp[];
  active: number;
  /** 0 to 1; lights the 72 tick marks clockwise. */
  progress?: number;
  /** How restlessly the needle searches; 0 holds the bearing. */
  hunt?: number;
  /** Degrees the needle is held away from the active bearing. */
  offset?: number;
  /** Fades every destination except the active one. */
  solo?: boolean;
  readout?: [string, string];
  onHover?: (index: number) => void;
  onPick?: (index: number) => void;
};

export function CompassDial({
  apps,
  active,
  progress = 0,
  hunt = 0,
  offset = 0,
  solo = false,
  readout,
  onHover,
  onPick,
}: DialProps) {
  const current = apps[active];
  const bearing = (current?.bearing ?? 0) + offset;
  const needle = useRef<SVGGElement>(null);
  const ticks = useRef<SVGGElement>(null);
  const goal = useRef({ bearing, hunt, progress });
  // First paint only; afterwards the animation loop owns these attributes.
  const [initial] = useState({ bearing, lit: Math.round(progress * 72) });

  useEffect(() => {
    goal.current = { bearing, hunt, progress };
  }, [bearing, hunt, progress]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let angle = initial.bearing;
    let target = angle;
    let velocity = 0;
    let shown = initial.lit / 72;
    let lit = initial.lit;
    let last = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.032);
      last = now;
      const g = goal.current;
      // Turn the short way round, then settle like a damped magnetic needle.
      target += ((((g.bearing - target) % 360) + 540) % 360) - 180;
      if (motion.matches) {
        angle = target;
        shown = g.progress;
      } else {
        const drift =
          g.hunt * (Math.sin(now / 900) * 24 + Math.sin(now / 370) * 7);
        velocity += (-62 * (angle - target - drift) - 7 * velocity) * dt;
        angle += velocity * dt;
        shown += (g.progress - shown) * Math.min(1, dt * 9);
      }
      needle.current?.setAttribute(
        "transform",
        `rotate(${angle.toFixed(2)} 200 200)`,
      );
      const next = Math.round(shown * 72);
      if (next !== lit && ticks.current) {
        lit = next;
        Array.from(ticks.current.children).forEach((tick, i) =>
          tick.toggleAttribute("data-lit", i < next),
        );
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [initial]);

  // Ignore the hub: a pointer there has no useful direction.
  const nearest = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    if (!apps.length || Math.hypot(dx, dy) < r.width * 0.12) return -1;
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360;
    return apps.reduce(
      (best, app, i) =>
        angleGap(angle, app.bearing) < angleGap(angle, apps[best].bearing)
          ? i
          : best,
      0,
    );
  };

  return (
    <div
      className={s.dialWrap}
      aria-hidden="true"
      onPointerMove={
        onHover &&
        ((e) => {
          const i = nearest(e);
          if (i >= 0 && i !== active) onHover(i);
        })
      }
      onClick={
        onPick &&
        ((e) => {
          const i = nearest(e);
          if (i >= 0) onPick(i);
        })
      }
    >
      <svg
        className={s.dial}
        viewBox="-70 -70 540 540"
        data-interactive={!!onPick}
      >
        <defs>
          <radialGradient id="compass-face">
            <stop stopColor="#15202F" />
            <stop offset="100%" stopColor="#0A111B" />
          </radialGradient>
          <linearGradient id="compass-beam" x1="0" y1="1" x2="0" y2="0">
            <stop stopColor="var(--a)" stopOpacity={0} />
            <stop offset="100%" stopColor="var(--a)" stopOpacity={0.24} />
          </linearGradient>
        </defs>
        {progress >= 1 && (
          <>
            <circle className={s.wave} cx="200" cy="200" r="186" />
            <circle className={s.wave} cx="200" cy="200" r="186" />
          </>
        )}
        <circle
          cx="200"
          cy="200"
          r="118"
          fill="url(#compass-face)"
          stroke="#2F4263"
        />
        <circle
          cx="200"
          cy="200"
          r="150"
          fill="none"
          stroke="#1C2940"
          strokeDasharray="2 6"
        />
        <g ref={ticks}>
          {TICKS.map((i) => {
            const major = i % 6 === 0;
            const a = polar(i * 5, 190);
            const b = polar(i * 5, major ? 172 : 179);
            return (
              <line
                key={i}
                className={s.tick}
                data-lit={i < initial.lit ? "" : undefined}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                strokeWidth={major ? 2.2 : 1.5}
                strokeLinecap="round"
              />
            );
          })}
        </g>
        {["N", "E", "S", "W"].map((letter, i) => {
          const p = polar(i * 90, i ? 160 : 104);
          return (
            <text
              key={letter}
              className={s.cardinal}
              x={p.x}
              y={p.y + 4}
              textAnchor="middle"
            >
              {letter}
            </text>
          );
        })}
        <g ref={needle} transform={`rotate(${initial.bearing} 200 200)`}>
          <path
            d="M200 200 186 52A150 150 0 0 1 214 52Z"
            fill="url(#compass-beam)"
          />
          <path className={s.needleNorth} d="M200 92 210 200H190Z" />
          <path d="M192 200h16l-8 38Z" fill="#2F4263" />
        </g>
        <circle
          cx="200"
          cy="200"
          r="9"
          fill="#0D1521"
          stroke="var(--a)"
          strokeWidth={2}
        />
        {apps.map((app, i) => {
          const p = polar(app.bearing, 150);
          const l = polar(app.bearing, 208);
          const side = Math.cos(((app.bearing - 90) * Math.PI) / 180);
          return (
            <g
              key={app.id}
              className={s.node}
              data-active={i === active}
              data-hidden={solo && i !== active}
              style={{ "--c": app.color } as CSSProperties}
            >
              <circle cx={p.x} cy={p.y} r={24} />
              <svg
                x={p.x - 12}
                y={p.y - 12}
                width={24}
                height={24}
                className={s.nodeIcon}
                overflow="visible"
              >
                {ICONS[app.id] ? (
                  <AppIcon app={app} size={24} />
                ) : (
                  <text x={12} y={16} textAnchor="middle">
                    {initials(app.name)}
                  </text>
                )}
              </svg>
              <text
                x={l.x}
                y={l.y + 4}
                textAnchor={
                  Math.abs(side) < 0.3 ? "middle" : side > 0 ? "start" : "end"
                }
              >
                {app.name}
              </text>
            </g>
          );
        })}
      </svg>
      <div className={s.readout}>
        <span>{readout?.[0] ?? (current ? heading(current.bearing) : "")}</span>
        <b>{readout?.[1] ?? current?.name ?? "No bearings yet"}</b>
      </div>
    </div>
  );
}

export function CompassStage({
  title,
  color,
  warning = false,
  account,
  footer,
  dial,
  children,
}: {
  title: string;
  color: string;
  warning?: boolean;
  account?: ReactNode;
  footer?: ReactNode;
  dial: DialProps;
  children: ReactNode;
}) {
  return (
    <div
      className={s.root}
      style={{ "--a": warning ? WARN : color } as CSSProperties}
    >
      <div className={s.glow} />
      <div className={s.contours} />
      <header className={s.header}>
        <div className={s.brand}>
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            aria-hidden="true"
          >
            <circle cx="14" cy="14" r="12" />
            <path
              d="m18.5 9.5-2.6 6.4-6.4 2.6 2.6-6.4Z"
              fill="currentColor"
              strokeLinejoin="round"
            />
          </svg>
          {title}
        </div>
        {account}
      </header>
      <main className={s.main}>
        <section className={s.panel}>{children}</section>
        <CompassDial {...dial} />
      </main>
      {footer}
    </div>
  );
}

/** The destination, as the selected switcher card. */
export function DestinationCard({ app }: { app: CompassApp }) {
  return (
    <div
      className={s.card}
      data-active="true"
      style={{ "--c": app.color } as CSSProperties}
    >
      <span className={s.glyph}>
        <AppIcon app={app} size={26} />
      </span>
      <span>
        <span className={s.cardName}>{app.name}</span>
        <span className={s.cardSub}>{app.tagline}</span>
      </span>
    </div>
  );
}

export function Destination({ app }: { app: CompassApp }) {
  return (
    <div
      className={s.destination}
      style={{ "--c": app.color } as CSSProperties}
    >
      <span className={s.glyph}>
        <AppIcon app={app} size={21} />
      </span>
      <span>
        Continuing to <b>{app.name}</b>
      </span>
    </div>
  );
}

export type StepState = "done" | "doing" | "failed" | "todo";
export function CompassSteps({
  appName,
  states,
}: {
  appName: string;
  states: [StepState, StepState, StepState];
}) {
  return (
    <ol className={s.steps}>
      {[
        "Identity confirmed",
        `Access to ${appName}`,
        "Opening your session",
      ].map((label, i) => (
        <li key={label} data-state={states[i]}>
          <i aria-hidden="true" />
          {label}
        </li>
      ))}
    </ol>
  );
}

export { s as compassStyles };
