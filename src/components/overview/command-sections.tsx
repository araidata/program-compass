import Link from "next/link";
import { cn } from "@/lib/utils";
import { levelName } from "@/lib/domain/maturity";
import { MaturityBar } from "@/components/analytics/visuals";

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
import type { CapabilityView } from "@/lib/domain/capabilities";

export type Tone = "critical" | "caution" | "positive" | "neutral";

const toneText: Record<Tone, string> = {
  critical: "text-critical",
  caution: "text-caution",
  positive: "text-positive",
  neutral: "text-muted-foreground",
};
const toneDot: Record<Tone, string> = {
  critical: "bg-critical",
  caution: "bg-caution",
  positive: "bg-positive",
  neutral: "bg-subtle-foreground",
};

export function StatusText({
  tone,
  children,
}: {
  tone: Tone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-dense font-medium",
        toneText[tone],
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 shrink-0 rounded-full", toneDot[tone])}
      />
      {children}
    </span>
  );
}

export type StatusCell = {
  label: string;
  value: string | number;
  unit?: string;
  detail?: string;
  tone?: Tone;
  href: string;
  bar?: { current: number | null; target: number | null };
};

/** One row of program facts; every figure links to the list behind it. */
export function StatusStrip({ cells }: { cells: StatusCell[] }) {
  return (
    <section
      aria-label="Program position"
      className="grid divide-x divide-hairline rounded-lg border bg-card"
      style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}
    >
      {cells.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          className="group block px-5 py-4 transition-colors first:rounded-l-lg last:rounded-r-lg hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
        >
          <div className="text-xs text-muted-foreground">{c.label}</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span
              className={cn(
                "text-2xl font-semibold tabular-nums tracking-tight",
                c.tone && c.tone !== "neutral"
                  ? toneText[c.tone]
                  : "text-foreground",
              )}
            >
              {c.value}
            </span>
            {c.unit ? (
              <span className="text-dense text-muted-foreground">{c.unit}</span>
            ) : null}
          </div>
          {c.bar ? (
            <MaturityBar
              current={c.bar.current}
              target={c.bar.target}
              size="sm"
              className="mt-2"
            />
          ) : null}
          {c.detail ? (
            <div className="mt-1.5 text-xs text-subtle-foreground">
              {c.detail}
            </div>
          ) : null}
        </Link>
      ))}
    </section>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const id = `panel-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={cn("min-w-0 rounded-lg border bg-card", className)}
    >
      <header className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-3">
        <div className="min-w-0">
          <h2 id={id} className="text-sm font-semibold text-foreground">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? <div className="shrink-0 text-dense">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

const th = "px-5 py-2 text-left text-xs font-medium text-muted-foreground";
const td = "px-5 py-2.5 align-top text-dense";

export type ObjectiveRow = {
  id: string;
  title: string;
  owner: string | null;
  targetPeriod: string | null;
  priority: number | null;
  capabilities: number;
  completed: number;
  total: number;
  outlook: string;
  tone: Tone;
  /** Completion date of the last directly linked improvement, when known. */
  detail: string | null;
  href: string;
};

export function ObjectivesTable({ rows }: { rows: ObjectiveRow[] }) {
  return (
    <table className="w-full">
      <thead className="border-b border-hairline">
        <tr>
          <th className={th}>Objective</th>
          <th className={th}>Accountable position</th>
          <th className={th}>Target</th>
          <th className={cn(th, "text-right")}>Improvements</th>
          <th className={th}>Outlook</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-hairline">
        {rows.map((r) => (
          <tr key={r.id} className="hover:bg-hover">
            <td className={td}>
              <Link
                href={r.href}
                className="font-medium text-foreground hover:text-link hover:underline"
              >
                {r.title}
              </Link>
              <div className="text-xs text-subtle-foreground">
                {r.priority ? `Priority ${r.priority} · ` : ""}
                {r.capabilities} linked capabilit
                {r.capabilities === 1 ? "y" : "ies"}
              </div>
            </td>
            <td
              className={cn(td, r.owner ? "text-foreground" : "text-caution")}
            >
              {r.owner ?? "Not assigned"}
            </td>
            <td className={cn(td, "tabular-nums text-muted-foreground")}>
              {r.targetPeriod || "Not set"}
            </td>
            <td
              className={cn(
                td,
                "text-right tabular-nums text-muted-foreground",
              )}
            >
              {r.total ? `${r.completed} of ${r.total} done` : "None"}
            </td>
            <td className={td}>
              <StatusText tone={r.tone}>{r.outlook}</StatusText>
              {r.detail ? (
                <div className="text-xs text-subtle-foreground">{r.detail}</div>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type WatchRow = {
  item: CapabilityView;
  nextWork: { title: string; end: string | null } | null;
  href: string;
};

const exposureTone = (v?: string): Tone =>
  v === "Critical" ? "critical" : v === "High" ? "caution" : "neutral";

export function ExposureWatchlist({ rows }: { rows: WatchRow[] }) {
  return (
    <table className="w-full">
      <thead className="border-b border-hairline">
        <tr>
          <th className={th}>Capability</th>
          <th className={th}>Exposure</th>
          <th className={th}>Gap</th>
          <th className={cn(th, "w-48")}>Current → target</th>
          <th className={th}>Accountable</th>
          <th className={th}>Next improvement</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-hairline">
        {rows.map(({ item, nextWork, href }) => (
          <tr key={item.id} className="hover:bg-hover">
            <td className={td}>
              <Link
                href={href}
                className="font-medium text-foreground hover:text-link hover:underline"
              >
                {item.name}
              </Link>
              <div className="text-xs tabular-nums text-subtle-foreground">
                {item.code}
              </div>
            </td>
            <td className={td}>
              <StatusText tone={exposureTone(item.riskExposure)}>
                {item.riskExposure}
              </StatusText>
            </td>
            <td className={cn(td, "text-muted-foreground")}>
              {item.targetLevel != null && item.currentLevel != null
                ? Math.max(0, item.targetLevel - item.currentLevel)
                : "—"}
            </td>
            <td className={td}>
              <MaturityBar
                current={item.currentLevel}
                target={item.targetLevel}
                size="sm"
              />
              <div className="mt-1 text-xs text-subtle-foreground">
                {levelName(item.currentLevel)}
                {item.targetLevel != null
                  ? ` → ${levelName(item.targetLevel)}`
                  : " · no target"}
              </div>
            </td>
            <td
              className={cn(
                td,
                item.ownerPositionTitle || item.accountableFunctionName
                  ? "text-foreground"
                  : "text-caution",
              )}
            >
              {item.ownerPositionTitle ??
                item.accountableFunctionName ??
                "Not assigned"}
            </td>
            <td className={td}>
              {nextWork ? (
                <>
                  <div className="text-foreground">{nextWork.title}</div>
                  <div className="text-xs tabular-nums text-subtle-foreground">
                    {nextWork.end
                      ? `Ends ${shortDate(nextWork.end)}`
                      : "No end date"}
                  </div>
                </>
              ) : (
                <span className="text-critical">None planned</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export type Decision = {
  label: string;
  count: number;
  detail: string;
  tone: Tone;
  href: string;
};

export function DecisionList({ items }: { items: Decision[] }) {
  if (!items.length)
    return (
      <p className="px-5 py-4 text-dense text-muted-foreground">
        Nothing is waiting on a decision.
      </p>
    );
  return (
    <ul className="divide-y divide-hairline">
      {items.map((d) => (
        <li key={d.label}>
          <Link
            href={d.href}
            className="flex items-start gap-3 px-5 py-3 hover:bg-hover"
          >
            <span
              className={cn(
                "min-w-7 text-right text-lg font-semibold leading-6 tabular-nums",
                toneText[d.tone],
              )}
            >
              {d.count}
            </span>
            <span className="min-w-0">
              <span className="block text-dense font-medium text-foreground">
                {d.label}
              </span>
              <span className="block text-xs text-muted-foreground">
                {d.detail}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export type Upcoming = {
  date: string;
  label: string;
  detail: string;
  href: string;
};

export function UpcomingList({ items }: { items: Upcoming[] }) {
  if (!items.length)
    return (
      <p className="px-5 py-4 text-dense text-muted-foreground">
        No target dates or improvement end dates in the next 90 days.
      </p>
    );
  return (
    <ul className="divide-y divide-hairline">
      {items.map((m) => (
        <li key={`${m.date}-${m.label}`}>
          <Link href={m.href} className="flex gap-3 px-5 py-2.5 hover:bg-hover">
            <time
              dateTime={m.date}
              className="w-20 shrink-0 text-xs tabular-nums leading-5 text-muted-foreground"
            >
              {new Date(`${m.date}T00:00:00`).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </time>
            <span className="min-w-0">
              <span className="block truncate text-dense text-foreground">
                {m.label}
              </span>
              <span className="block truncate text-xs text-subtle-foreground">
                {m.detail}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
