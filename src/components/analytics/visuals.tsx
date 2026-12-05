import { MAX_LEVEL, maturityTicks } from "@/lib/domain/maturity";
import { cn } from "@/lib/utils";
import { levelName } from "@/lib/domain/maturity";

const pct = (level: number) =>
  `${(Math.max(0, Math.min(MAX_LEVEL, level)) / MAX_LEVEL) * 100}%`;
const fmt = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

export function maturityLabel(current: number | null, target: number | null) {
  if (current == null)
    return `Not assessed${target != null ? `, target ${fmt(target)}` : ""}`;
  const cur = `Current ${fmt(current)} ${levelName(Math.round(current))}`;
  if (target == null) return `${cur}, no target`;
  const tgt = `target ${fmt(target)} ${levelName(Math.round(target))}`;
  const delta = target - current;
  return `${cur}, ${tgt}${delta > 0 ? `, ${fmt(delta)} below target` : delta < 0 ? ", exceeds target" : ", meets target"}`;
}

/**
 * Current-versus-target dot plot on the 0–6 scale. Filled dot = current,
 * vertical tick = target, hatched band = gap still to close. Unassessed is a
 * dashed track. Meaning never relies on colour alone (shape + text label).
 */
export function MaturityBar({
  current,
  target,
  className,
  size = "default",
  scale = false,
}: {
  current: number | null;
  target: number | null;
  className?: string;
  size?: "default" | "sm";
  scale?: boolean;
}) {
  const label = maturityLabel(current, target);
  const behind = current != null && target != null && target > current;
  const met = current != null && target != null && current >= target;
  const lo =
    current != null && target != null ? Math.min(current, target) : null;
  const hi =
    current != null && target != null ? Math.max(current, target) : null;
  return (
    <div className={cn("w-full min-w-20", className)}>
      <div
        role="img"
        aria-label={label}
        className={cn("relative", size === "sm" ? "h-3" : "h-4")}
      >
        <div
          className={cn(
            "absolute inset-x-0 top-1/2 h-px -translate-y-1/2",
            current == null
              ? "border-t border-dashed border-neutral bg-transparent"
              : "bg-border",
          )}
        />
        {maturityTicks.map((tick) => (
          <span
            key={tick}
            aria-hidden="true"
            className="absolute top-1/2 h-1.5 w-px -translate-x-1/2 -translate-y-1/2 bg-border"
            style={{ left: pct(tick) }}
          />
        ))}
        {lo != null && hi != null && lo !== hi ? (
          <span
            aria-hidden="true"
            className={cn(
              "absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full",
              behind ? "gap-band" : "bg-level-1",
            )}
            style={{ left: pct(lo), width: `calc(${pct(hi)} - ${pct(lo)})` }}
          />
        ) : null}
        {target != null ? (
          <span
            aria-hidden="true"
            className={cn(
              "absolute top-1/2 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-target",
              size === "sm" ? "h-3" : "h-3.5",
            )}
            style={{ left: pct(target) }}
          />
        ) : null}
        {current != null ? (
          <span
            aria-hidden="true"
            className={cn(
              "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
              met ? "bg-primary" : "bg-primary",
              size === "sm" ? "size-2" : "size-2.5",
            )}
            style={{ left: pct(current) }}
          />
        ) : null}
      </div>
      {scale ? (
        <div
          aria-hidden="true"
          className="relative mt-1 h-3 text-[10px] text-subtle-foreground tabular"
        >
          {maturityTicks.map((tick) => (
            <span
              key={tick}
              className="absolute -translate-x-1/2"
              style={{ left: pct(tick) }}
            >
              {tick}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Legend for MaturityBar: shapes, not colours, carry meaning. */
export function MaturityLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground",
        className,
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 rounded-full bg-primary" />{" "}
        Current
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-target" />{" "}
        Target
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className="gap-band h-1.5 w-4 rounded-full" />{" "}
        Gap to close
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className="w-4 border-t border-dashed border-neutral"
        />{" "}
        Not assessed
      </span>
    </div>
  );
}

/** Compact currency formatting for chart labels (exact values live in tables). */
export function compactMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: value >= 1e6 ? 2 : 0,
    }).format(value);
  } catch {
    return `${currency} ${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value)}`;
  }
}

function niceMax(value: number) {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

export type ColumnDatum = {
  label: string;
  segments: { key: string; value: number }[];
  marker?: number | null;
  note?: string;
};

/**
 * Stacked columns with direct total labels and an optional marker (for
 * example an entered budget). Native SVG, token colours, 0-based axis.
 */
export function StackedColumns({
  data,
  series,
  format,
  height = 200,
  title,
  markerLabel,
}: {
  data: ColumnDatum[];
  series: { key: string; label: string; className: string }[];
  format: (value: number) => string;
  height?: number;
  title: string;
  markerLabel?: string;
}) {
  const width = 560;
  const pad = { top: 22, right: 8, bottom: 26, left: 52 };
  const innerH = height - pad.top - pad.bottom;
  const innerW = width - pad.left - pad.right;
  const totals = data.map((d) => d.segments.reduce((s, x) => s + x.value, 0));
  const max = niceMax(
    Math.max(...totals, ...data.map((d) => d.marker ?? 0), 1),
  );
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const band = innerW / Math.max(data.length, 1);
  const barW = Math.min(44, band * 0.5);
  const ticks = [0, 0.5, 1].map((f) => f * max);
  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
        className="h-auto w-full overflow-visible"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(t)}
              y2={y(t)}
              className="stroke-hairline"
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-subtle-foreground text-[11px] tabular"
            >
              {format(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.left + band * i + band / 2;
          let acc = 0;
          return (
            <g key={d.label}>
              {d.segments.map((seg) => {
                const s = series.find((x) => x.key === seg.key);
                const y0 = y(acc);
                acc += seg.value;
                const y1 = y(acc);
                return seg.value > 0 ? (
                  <rect
                    key={seg.key}
                    x={cx - barW / 2}
                    y={y1}
                    width={barW}
                    height={Math.max(0, y0 - y1)}
                    className={s?.className}
                  >
                    <title>{`${d.label} ${s?.label ?? seg.key}: ${format(seg.value)}`}</title>
                  </rect>
                ) : null;
              })}
              {d.marker != null ? (
                <line
                  x1={cx - barW / 2 - 6}
                  x2={cx + barW / 2 + 6}
                  y1={y(d.marker)}
                  y2={y(d.marker)}
                  className="stroke-target"
                  strokeWidth={2}
                  strokeDasharray="3 2"
                >
                  <title>{`${d.label} ${markerLabel ?? "Marker"}: ${format(d.marker)}`}</title>
                </line>
              ) : null}
              <text
                x={cx}
                y={y(totals[i]) - 6}
                textAnchor="middle"
                className="fill-foreground text-[11px] font-medium tabular"
              >
                {format(totals[i])}
                {d.note ?? ""}
              </text>
              <text
                x={cx}
                y={height - 8}
                textAnchor="middle"
                className="fill-muted-foreground text-[11px] tabular"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted-foreground">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <svg aria-hidden="true" width="10" height="10">
              <rect width="10" height="10" rx="2" className={s.className} />
            </svg>
            {s.label}
          </span>
        ))}
        {markerLabel ? (
          <span className="inline-flex items-center gap-1.5">
            <svg aria-hidden="true" width="14" height="10">
              <line
                x1="0"
                x2="14"
                y1="5"
                y2="5"
                className="stroke-target"
                strokeWidth="2"
                strokeDasharray="3 2"
              />
            </svg>
            {markerLabel}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}

/** Line with optional dashed projection segment and direct value labels. */
export function TrendLine({
  points,
  title,
  min = 0,
  max = MAX_LEVEL,
  height = 180,
  format = fmt,
}: {
  points: { label: string; value: number | null; projected?: boolean }[];
  title: string;
  min?: number;
  max?: number;
  height?: number;
  format?: (v: number) => string;
}) {
  const width = 560;
  const pad = { top: 26, right: 16, bottom: 26, left: 28 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = (i: number) =>
    pad.left +
    (points.length <= 1 ? innerW / 2 : (innerW * i) / (points.length - 1));
  const y = (v: number) =>
    pad.top + innerH - ((v - min) / (max - min)) * innerH;
  const known = points
    .map((p, i) => ({ ...p, i }))
    .filter((p) => p.value != null) as {
    label: string;
    value: number;
    projected?: boolean;
    i: number;
  }[];
  const solid = known.filter((p) => !p.projected);
  const lastSolid = solid[solid.length - 1];
  const dashed = [lastSolid, ...known.filter((p) => p.projected)].filter(
    Boolean,
  );
  const path = (list: typeof known) =>
    list.map((p, k) => `${k ? "L" : "M"}${x(p.i)},${y(p.value)}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={title}
      className="h-auto w-full overflow-visible"
    >
      {maturityTicks.map((t) => (
        <g key={t}>
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(t)}
            y2={y(t)}
            className="stroke-hairline"
          />
          <text
            x={pad.left - 8}
            y={y(t) + 4}
            textAnchor="end"
            className="fill-subtle-foreground text-[11px] tabular"
          >
            {t}
          </text>
        </g>
      ))}
      {solid.length > 1 ? (
        <path
          d={path(solid)}
          className="fill-none stroke-primary"
          strokeWidth={2}
        />
      ) : null}
      {dashed.length > 1 ? (
        <path
          d={path(dashed)}
          className="fill-none stroke-primary"
          strokeWidth={2}
          strokeDasharray="4 4"
          opacity={0.8}
        />
      ) : null}
      {known.map((p) => (
        <g key={p.i}>
          <circle
            cx={x(p.i)}
            cy={y(p.value)}
            r={3.5}
            className={
              p.projected
                ? "fill-card stroke-primary"
                : "fill-primary stroke-card"
            }
            strokeWidth={2}
          />
          <text
            x={x(p.i)}
            y={y(p.value) - 9}
            textAnchor="middle"
            className="fill-foreground text-[11px] font-medium tabular"
          >
            {format(p.value)}
          </text>
        </g>
      ))}
      {points.map((p, i) => (
        <text
          key={p.label}
          x={x(i)}
          y={height - 8}
          textAnchor="middle"
          className="fill-muted-foreground text-[11px] tabular"
        >
          {p.label}
        </text>
      ))}
    </svg>
  );
}

/** Exact values behind a chart, disclosed on demand (screen and print). */
export function ValuesTable({
  summary = "Show values",
  columns,
  rows,
}: {
  summary?: string;
  columns: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="chart-values mt-3 text-dense">
      <summary className="w-fit cursor-pointer text-link">{summary}</summary>
      <table className="mt-2 w-full text-left text-dense">
        <thead>
          <tr className="border-b text-meta text-muted-foreground">
            {columns.map((c, i) => (
              <th
                key={c}
                className={cn("py-1.5 font-medium", i > 0 && "text-right")}
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-hairline">
              {row.map((cell, i) => (
                <td
                  key={i}
                  className={cn("py-1.5", i > 0 && "text-right tabular")}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
