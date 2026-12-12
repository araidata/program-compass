"use client";
import {
  adoptionBand,
  adoptionQuadrant,
  adoptionQuadrants,
  lifecycleLabel,
  measuredLifecycles,
} from "@/lib/domain/technology";
import type { Tech } from "./model";

export function Meter({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) {
  return (
    <div className="tech-meter">
      <span>{label}</span>
      <b>
        <i
          className={`band-${adoptionBand(value) ?? "low"}`}
          style={{ width: `${value ?? 0}%` }}
        />
      </b>
      <em>{value == null ? "—" : `${value}%`}</em>
    </div>
  );
}

export function AdoptionCell({ t }: { t: Tech }) {
  if (!measuredLifecycles.includes(t.lifecycle))
    return <span className="faint">—</span>;
  if (t.deployed == null && t.used == null)
    return <span className="tech-unmeasured">Not measured</span>;
  return (
    <>
      <Meter label="Deployed" value={t.deployed} />
      <Meter label="Used" value={t.used} />
    </>
  );
}

const swatch: Record<string, string> = {
  adopted: "band-high",
  underused: "band-medium",
  partial: "band-medium",
  low: "band-low",
};
const W = 560;
const H = 440;
const P = 44;
const x = (v: number) => P + (v / 100) * (W - P - 14);
const y = (v: number) => H - P - (v / 100) * (H - P - 14);

export function AdoptionView({
  techs,
  onOpen,
}: {
  techs: Tech[];
  onOpen: (id: string) => void;
}) {
  const rows = techs.filter((t) => measuredLifecycles.includes(t.lifecycle));
  const measured = rows.filter((t) => t.deployed != null && t.used != null);
  const missing = rows.filter((t) => t.deployed == null || t.used == null);
  const avg = (k: "deployed" | "used") =>
    measured.length
      ? Math.round(
          measured.reduce((a, t) => a + (t[k] ?? 0), 0) / measured.length,
        )
      : 0;
  return (
    <>
      <div className="tech-tiles">
        <div>
          <strong>{measured.length}</strong>
          <span>products measured</span>
        </div>
        <div>
          <strong>{avg("deployed")}%</strong>
          <span>average deployed</span>
        </div>
        <div>
          <strong>{avg("used")}%</strong>
          <span>average used</span>
        </div>
        <div className={missing.length ? "warn" : ""}>
          <strong>{missing.length}</strong>
          <span>in use but not fully measured</span>
          <div style={{ marginTop: 6 }}>
            {missing.map((t) => (
              <button
                type="button"
                key={t.id}
                className="tech-chip"
                style={
                  { "--c": `var(--s-${t.lifecycle})` } as React.CSSProperties
                }
                onClick={() => onOpen(t.id)}
              >
                <span className="dot" />
                {t.name}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="tech-adopt">
        <div className="tech-card" style={{ padding: 8 }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label="Deployment against usage for each measured product"
          >
            <rect
              x={x(70)}
              y={y(100)}
              width={x(100) - x(70)}
              height={y(70) - y(100)}
              className="qz"
              fill="var(--good)"
            />
            <rect
              x={x(70)}
              y={y(70)}
              width={x(100) - x(70)}
              height={y(0) - y(70)}
              className="qz"
              fill="var(--mid)"
            />
            <rect
              x={x(0)}
              y={y(100)}
              width={x(70) - x(0)}
              height={y(70) - y(100)}
              className="qz"
              fill="var(--mid)"
            />
            <rect
              x={x(0)}
              y={y(70)}
              width={x(70) - x(0)}
              height={y(0) - y(70)}
              className="qz"
              fill="var(--low)"
            />
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line
                  x1={x(v)}
                  x2={x(v)}
                  y1={y(0)}
                  y2={y(100)}
                  className="gl"
                />
                <line
                  y1={y(v)}
                  y2={y(v)}
                  x1={x(0)}
                  x2={x(100)}
                  className="gl"
                />
                <text
                  x={x(v)}
                  y={H - P + 16}
                  textAnchor="middle"
                  className="ax"
                >
                  {v}%
                </text>
                <text x={P - 6} y={y(v) + 4} textAnchor="end" className="ax">
                  {v}%
                </text>
              </g>
            ))}
            <text
              x={(x(0) + x(100)) / 2}
              y={H - 6}
              textAnchor="middle"
              className="axl"
            >
              Deployed →
            </text>
            <text
              transform={`translate(12 ${(y(0) + y(100)) / 2}) rotate(-90)`}
              textAnchor="middle"
              className="axl"
            >
              Used →
            </text>
            <text x={x(98)} y={y(96)} textAnchor="end" className="ql">
              Well adopted
            </text>
            <text x={x(98)} y={y(3)} textAnchor="end" className="ql">
              Deployed but underused
            </text>
            <text x={x(2)} y={y(96)} className="ql">
              Valued but partly deployed
            </text>
            <text x={x(2)} y={y(3)} className="ql">
              Low adoption
            </text>
            {measured.map((t, i) => {
              const j = ((i % 5) - 2) * 3;
              const right = (t.deployed ?? 0) > 75;
              return (
                <g
                  key={t.id}
                  className="pt"
                  tabIndex={0}
                  role="button"
                  aria-label={`${t.name}: deployed ${t.deployed}%, used ${t.used}%`}
                  style={
                    { "--c": `var(--s-${t.lifecycle})` } as React.CSSProperties
                  }
                  onClick={() => onOpen(t.id)}
                  onKeyDown={(e) => e.key === "Enter" && onOpen(t.id)}
                >
                  <circle cx={x(t.deployed!) + j} cy={y(t.used!) - j} r={7} />
                  <text
                    x={x(t.deployed!) + j + (right ? -11 : 11)}
                    y={y(t.used!) - j + 4}
                    textAnchor={right ? "end" : "start"}
                  >
                    {t.name} · {t.deployed}/{t.used}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div>
          {adoptionQuadrants.map((q) => {
            const list = measured
              .filter((t) => adoptionQuadrant(t.deployed!, t.used!) === q.key)
              .sort((a, b) => a.used! - b.used!);
            return (
              <div className="tech-q" key={q.key}>
                <h3>
                  <span className={`sw ${swatch[q.key]}`} />
                  {q.label} <span className="tech-count">{list.length}</span>
                </h3>
                <p>{q.advice}</p>
                {list.length ? (
                  list.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => onOpen(t.id)}
                    >
                      <span>
                        {t.name}
                        {t.lifecycle !== "operational" && (
                          <span className="muted">
                            {" "}
                            · {lifecycleLabel(t.lifecycle)}
                          </span>
                        )}
                      </span>
                      <Meter label="Deployed" value={t.deployed} />
                      <Meter label="Used" value={t.used} />
                    </button>
                  ))
                ) : (
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    None
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <p className="tech-note">
        Shows Implementing, Operational and Retiring products. Deployed = share
        of the intended scope where it is installed and configured. Used = share
        of that deployment in active use. Update both in each product’s panel.
      </p>
    </>
  );
}
