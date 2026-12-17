"use client";
import {
  createContext,
  createElement,
  useContext,
  type ReactNode,
} from "react";
import { storyTotals, type StoryScenario } from "@/lib/domain/report-story";

export type StoryView = {
  s: StoryScenario;
  t: ReturnType<typeof storyTotals>;
  color: string;
  letter: string;
};

/* ---------- editable wording (kept for the browser session) ---------- */
type EditApi = {
  on: boolean;
  edits: Record<string, string>;
  set: (key: string, text: string) => void;
};
export const EditContext = createContext<EditApi>({
  on: false,
  edits: {},
  set: () => {},
});

/** Generated wording that can be replaced; edited text stays fixed. */
export function Ed({
  k,
  as = "p",
  className,
  children,
}: {
  k: string;
  as?: "p" | "h2" | "h3" | "h4" | "span" | "div";
  className?: string;
  children: ReactNode;
}) {
  const ed = useContext(EditContext);
  const text = ed.edits[k];
  return createElement(
    as,
    {
      "data-k": k,
      "data-edited": text !== undefined ? "true" : undefined,
      className,
      ...(ed.on
        ? {
            contentEditable: true,
            suppressContentEditableWarning: true,
            role: "textbox",
            "aria-label": "Edit wording",
            onBlur: (e: React.FocusEvent<HTMLElement>) =>
              ed.set(k, e.currentTarget.textContent ?? ""),
            onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            },
          }
        : {}),
    },
    text ?? children,
  );
}

/* ---------- dates ---------- */
const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
/** Fraction of the way from start to end (may exceed 1). */
export const along = (iso: string, start: string, end: string) =>
  (time(iso) - time(start)) / Math.max(1, time(end) - time(start));
/** Fiscal quarter label for a date, such as FY28 Q2. */
export function quarterLabel(iso: string | null, fiscalStartMonth: number) {
  if (!iso) return "Not scheduled";
  const d = new Date(`${iso}T00:00:00Z`);
  const month = d.getUTCMonth() + 1;
  const offset = (month - fiscalStartMonth + 12) % 12;
  const year =
    fiscalStartMonth === 1 || month < fiscalStartMonth
      ? d.getUTCFullYear()
      : d.getUTCFullYear() + 1;
  return `FY${String(year % 100).padStart(2, "0")} Q${Math.floor(offset / 3) + 1}`;
}
export const plural = (n: number, word: string, many = `${word}s`) =>
  `${n} ${n === 1 ? word : many}`;

/* ---------- charts ---------- */
export function Spark({ values, color }: { values: number[]; color: string }) {
  const w = 150,
    h = 30;
  if (values.length < 2) return null;
  const lo = Math.min(...values),
    hi = Math.max(...values),
    r = hi - lo || 1;
  const pts = values.map(
    (v, i) =>
      [
        (i / (values.length - 1)) * w,
        h - 3 - ((v - lo) / r) * (h - 6),
      ] as const,
  );
  return (
    <svg width={w} height={h} aria-hidden="true">
      <polyline
        points={pts.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={3} fill={color} />
    </svg>
  );
}

export function Donut({
  parts,
  size = 130,
  label,
}: {
  parts: [number, string][];
  size?: number;
  label: string;
}) {
  const total = parts.reduce((a, p) => a + p[0], 0) || 1;
  const r = size / 2 - 10,
    c = size / 2;
  const arcs = parts
    .filter(([v]) => v > 0)
    .reduce<{ from: number; to: number; color: string }[]>(
      (list, [v, color]) => {
        const from = list.at(-1)?.to ?? -Math.PI / 2;
        return [
          ...list,
          {
            from,
            to: from + (v / total) * Math.PI * 2 - (v === total ? 1e-4 : 0),
            color,
          },
        ];
      },
      [],
    );
  return (
    <svg width={size} height={size} role="img" aria-label={label}>
      <circle
        cx={c}
        cy={c}
        r={r}
        stroke="var(--hl)"
        strokeWidth={16}
        fill="none"
      />
      {arcs.map(({ from, to, color }, i) => (
        <path
          key={i}
          d={`M${c + r * Math.cos(from)},${c + r * Math.sin(from)} A${r},${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${c + r * Math.cos(to)},${c + r * Math.sin(to)}`}
          stroke={color}
          strokeWidth={16}
          fill="none"
        />
      ))}
    </svg>
  );
}

/** Running total of finished initiatives over the plan, one line per scenario. */
export function StepsChart({
  views,
  focus,
}: {
  views: StoryView[];
  focus: string;
}) {
  const W = 560,
    H = 240,
    pad = { l: 34, r: 40, t: 12, b: 26 };
  const iw = W - pad.l - pad.r,
    ih = H - pad.t - pad.b;
  const ref = views[0].s;
  const N = Math.max(1, ...views.map((v) => v.t.done));
  const xs = (iso: string) =>
    pad.l + Math.min(1, Math.max(0, along(iso, ref.start, ref.end))) * iw;
  const ys = (n: number) => pad.t + ih - (n / N) * ih;
  const ticks = [...new Set([0, Math.round(N / 2), N])];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label="Initiatives finished over time in each scenario"
    >
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={ys(v)}
            y2={ys(v)}
            stroke="var(--hl)"
          />
          <text x={pad.l - 8} y={ys(v) + 4} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      {ref.years.map((y) => (
        <g key={y.label}>
          <line
            x1={xs(y.start)}
            x2={xs(y.start)}
            y1={pad.t}
            y2={pad.t + ih}
            stroke="var(--hl)"
          />
          <text
            x={(xs(y.start) + xs(y.end)) / 2}
            y={H - 6}
            textAnchor="middle"
            style={{ fontWeight: 600, fill: "var(--fg)" }}
          >
            {y.label}
          </text>
        </g>
      ))}
      {views.map((v) => {
        const ends = v.s.initiatives
          .filter((i) => i.state === "done")
          .map((i) => i.end ?? v.s.start)
          .sort();
        let d = `M${xs(v.s.start)},${ys(0)}`;
        ends.forEach((e, k) => (d += ` H${xs(e)} V${ys(k + 1)}`));
        d += ` H${xs(v.s.end)}`;
        return (
          <g key={v.s.id}>
            <path
              d={`${d} V${ys(0)} H${xs(v.s.start)}Z`}
              fill={v.color}
              opacity={0.06}
            />
            <path
              d={d}
              fill="none"
              stroke={v.color}
              strokeWidth={v.s.id === focus ? 3.2 : 2}
              strokeLinejoin="round"
            />
            <text
              x={W - pad.r + 6}
              y={ys(ends.length) + 4}
              style={{ fill: v.color, fontWeight: 700 }}
            >
              {ends.length}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Cost against initiatives finished; bubble size is objectives supported on time. */
export function ValueChart({
  views,
  money,
}: {
  views: StoryView[];
  money: (n: number | null) => string;
}) {
  const W = 560,
    H = 250,
    pad = { l: 44, r: 24, t: 22, b: 34 };
  const iw = W - pad.l - pad.r,
    ih = H - pad.t - pad.b;
  const costs = views.map((v) => v.s.cost ?? 0);
  const lo = Math.min(...costs) * 0.9,
    hi = Math.max(...costs) * 1.08 || 1;
  const N = Math.max(1, ...views.map((v) => v.t.planned));
  const xs = (c: number) => pad.l + ((c - lo) / (hi - lo || 1)) * iw;
  const ys = (n: number) => pad.t + ih - (n / N) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label="Three-year Strategic Investment against initiatives finished"
    >
      {[0, Math.round(N / 2), N].map((v) => (
        <g key={v}>
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={ys(v)}
            y2={ys(v)}
            stroke="var(--hl)"
          />
          <text x={pad.l - 8} y={ys(v) + 4} textAnchor="end">
            {v}
          </text>
        </g>
      ))}
      <text x={pad.l + iw / 2} y={H - 4} textAnchor="middle">
        Total plan cost →
      </text>
      <text
        transform={`translate(12 ${pad.t + ih / 2}) rotate(-90)`}
        textAnchor="middle"
      >
        Initiatives finished →
      </text>
      {views.map((v) => {
        const x = xs(v.s.cost ?? 0),
          y = ys(v.t.done),
          r = 7 + Math.min(14, v.t.onTime * 0.8),
          right = x < pad.l + iw * 0.6;
        return (
          <g key={v.s.id}>
            <circle cx={x} cy={y} r={r} fill={v.color} opacity={0.22} />
            <circle cx={x} cy={y} r={5} fill={v.color} />
            <text
              x={right ? x + r + 6 : x - r - 6}
              y={y + 4}
              textAnchor={right ? "start" : "end"}
              style={{ fontWeight: 700, fill: "var(--fg)" }}
            >
              {v.s.title} · {v.t.done} for {money(v.s.cost)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Annual cost per scenario, people (solid) under technology and other (light). */
export function CostBars({ views }: { views: StoryView[] }) {
  const W = 560,
    H = 250,
    pad = { l: 52, r: 10, t: 14, b: 30 };
  const iw = W - pad.l - pad.r,
    ih = H - pad.t - pad.b;
  const years = views[0].s.years;
  const max =
    Math.max(
      1,
      ...views.flatMap((v) => v.s.years.map((y) => y.oneTime + y.recurring)),
    ) * 1.12;
  const ys = (n: number) => pad.t + ih - (n / max) * ih;
  const gw = iw / Math.max(1, years.length);
  const bw = Math.min(30, (gw - 18) / views.length - 4);
  const short = (n: number) =>
    new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label="Annual Strategic Investment by scenario"
    >
      {[0, max / 2, max].map((v, i) => (
        <g key={i}>
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={ys(v)}
            y2={ys(v)}
            stroke="var(--hl)"
          />
          <text x={pad.l - 6} y={ys(v) + 4} textAnchor="end">
            {short(v)}
          </text>
        </g>
      ))}
      {years.map((y, i) => {
        const x0 = pad.l + i * gw + (gw - views.length * (bw + 4)) / 2;
        return (
          <g key={y.label}>
            {views.map((v, k) => {
              const yr = v.s.years[i];
              if (!yr) return null;
              const x = x0 + k * (bw + 4);
              const total = yr.oneTime + yr.recurring;
              return (
                <g key={v.s.id}>
                  <rect
                    x={x}
                    y={ys(yr.oneTime)}
                    width={bw}
                    height={ys(0) - ys(yr.oneTime)}
                    fill={v.color}
                    rx={2}
                  >
                    <title>{`${v.s.title} ${yr.label} one-time: ${short(yr.oneTime)}`}</title>
                  </rect>
                  <rect
                    x={x}
                    y={ys(total)}
                    width={bw}
                    height={ys(yr.oneTime) - ys(total)}
                    fill={v.color}
                    opacity={0.45}
                    rx={2}
                  >
                    <title>{`${v.s.title} ${yr.label} recurring: ${short(yr.recurring)}`}</title>
                  </rect>
                  <text
                    x={x + bw / 2}
                    y={ys(total) - 4}
                    textAnchor="middle"
                    style={{ fontSize: 9.5, fill: "var(--fg)" }}
                  >
                    {short(total)}
                  </text>
                </g>
              );
            })}
            <text
              x={pad.l + i * gw + gw / 2}
              y={H - 8}
              textAnchor="middle"
              style={{ fontWeight: 600, fill: "var(--fg)" }}
            >
              {y.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
