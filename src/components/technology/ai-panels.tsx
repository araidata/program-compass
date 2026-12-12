"use client";
import { useMemo, useState } from "react";
import { notify } from "@/components/ui/toast";
import {
  lifecycleLabel,
  measuredLifecycles,
  type TechnologyLifecycle,
} from "@/lib/domain/technology";
import {
  blankTech,
  saveTech,
  send,
  type Lookups,
  type Tech,
  safeHref,
} from "./model";
import { Pill } from "./technology-panel";

type Source = { url: string; title: string };
type Kind = "product" | "alternative" | "emerging" | "functionality";
type ResearchOption = {
  name: string;
  vendor: string;
  kind: Kind;
  summary: string;
  functions: string[];
  fit: string;
  sources: Source[];
};
const kindLabel: Record<string, string> = {
  product: "Product",
  alternative: "Alternative",
  emerging: "Emerging",
  functionality: "Functionality",
  overlap: "Overlap",
  consolidation: "Consolidation",
  gap: "Coverage gap",
  correction: "Correction",
};
const modes = [
  ["products", "Products"],
  ["functionality", "Functionality"],
  ["alternatives", "Alternatives"],
  ["emerging", "Emerging tech"],
] as const;

function Sources({ list }: { list: Source[] }) {
  return list.map((s) => (
    <a
      key={s.url}
      className="src"
      href={safeHref(s.url)}
      target="_blank"
      rel="noreferrer"
    >
      ↗ {s.title || s.url}
    </a>
  ));
}
function Busy({ children }: { children: React.ReactNode }) {
  return (
    <div className="tech-busy" role="status">
      <i />
      <i />
      <i />
      {children}
    </div>
  );
}

export function ResearchPanel({
  initialQuery,
  techs,
  lookups,
  aiError,
  onClose,
  onDone,
}: {
  initialQuery: string;
  techs: Tech[];
  lookups: Lookups;
  aiError: string | null;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [mode, setMode] = useState<(typeof modes)[number][0]>(
    initialQuery ? "alternatives" : "products",
  );
  const [results, setResults] = useState<ResearchOption[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Record<number, string>>({});
  const [category, setCategory] = useState("");
  const targets = techs.filter(
    (t) => !["retired", "not-selected"].includes(t.lifecycle),
  );
  const functionId = (name: string) =>
    lookups.functions.find((f) => f.label.toLowerCase() === name.toLowerCase())
      ?.id;

  const run = async () => {
    if (query.trim().length < 2) return;
    setBusy(true);
    setResults(null);
    setPicked({});
    try {
      const r = await send<{
        options: ResearchOption[];
        notice: string | null;
      }>("/api/technology/research", "POST", { query: query.trim(), mode });
      setResults(r.options);
      setNotice(
        r.notice ??
          (r.options.length
            ? null
            : "No sourced results came back. Try different words."),
      );
      setCategory((c) => c || query.trim());
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!results) return;
    setBusy(true);
    let added = 0;
    let linked = 0;
    try {
      const chosen = Object.entries(picked).map(([i, action]) => ({
        o: results[Number(i)],
        action,
      }));
      for (const { o, action } of chosen) {
        if (action !== "candidate" && action !== "cataloged") continue;
        if (o.kind === "functionality") continue;
        if (techs.some((t) => t.name.toLowerCase() === o.name.toLowerCase()))
          continue;
        await saveTech(
          blankTech({
            name: o.name.slice(0, 150),
            vendor: o.vendor.slice(0, 150),
            description: o.summary.slice(0, 4000),
            lifecycle: action as TechnologyLifecycle,
            functionIds: o.functions
              .map(functionId)
              .filter((x): x is string => !!x),
          }),
        );
        added++;
      }
      await send("/api/technology/findings", "POST", {
        findings: chosen.map(({ o, action }) => {
          if (!["candidate", "cataloged", "library"].includes(action)) linked++;
          return {
            category: (category.trim() || query.trim()).slice(0, 120),
            query: query.trim(),
            kind: o.kind,
            name: o.name.slice(0, 200),
            vendor: o.vendor.slice(0, 150),
            summary: o.summary.slice(0, 4000),
            fit: o.fit.slice(0, 2000),
            sources: o.sources.slice(0, 12),
            technologyId: ["candidate", "cataloged", "library"].includes(action)
              ? null
              : action,
          };
        }),
      });
      notify({
        type: "success",
        title: "Research saved",
        description: `${added} added to the portfolio · ${linked} saved to existing products · ${chosen.length} kept in the research library`,
      });
      await onDone();
    } catch (e) {
      notify({
        type: "error",
        title: "Research not saved",
        description: (e as Error).message,
      });
    } finally {
      setBusy(false);
    }
  };
  const count = Object.keys(picked).length;
  return (
    <>
      <header>
        <div style={{ flex: 1 }}>
          <span className="aitag">✦ AI research</span>
          <h2>Research technology</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Describe what you need. Each result cites its sources. Nothing
            changes until you choose what to keep.
          </p>
        </div>
        <button
          type="button"
          className="x"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="body">
        {aiError && <div className="tech-warn">{aiError}</div>}
        <form
          className="tech-ask"
          onSubmit={(e) => {
            e.preventDefault();
            void run();
          }}
        >
          <input
            className="inp"
            value={query}
            maxLength={200}
            autoFocus
            placeholder="e.g. AI email security, mobile threat defense, alternatives to Delinea…"
            aria-label="What are you looking for"
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="submit"
            className="btn p"
            disabled={busy || !!aiError || query.trim().length < 2}
          >
            Research
          </button>
        </form>
        <div className="tech-modes">
          <div className="tech-bar" style={{ margin: 0 }}>
            <div className="views" role="group" aria-label="Research for">
              {modes.map(([k, l]) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => setMode(k)}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <span>
            Compared with your {techs.length} products. Searches send only your
            topic, never portfolio details.
          </span>
        </div>
        {busy && !results && (
          <Busy>Researching “{query}”… this can take up to a minute.</Busy>
        )}
        {notice && <p className="muted">{notice}</p>}
        {results?.map((o, i) => (
          <div
            className={`tech-res${picked[i] ? " on" : ""}`}
            key={`${o.name}-${i}`}
          >
            <input
              type="checkbox"
              checked={!!picked[i]}
              aria-label={`Select ${o.name}`}
              onChange={(e) =>
                setPicked((p) => {
                  const n = { ...p };
                  if (e.target.checked)
                    n[i] = o.kind === "functionality" ? "library" : "candidate";
                  else delete n[i];
                  return n;
                })
              }
            />
            <div>
              <h4>
                {o.name}
                <span className={`kind ${o.kind}`}>{kindLabel[o.kind]}</span>
              </h4>
              {o.vendor && <div className="muted">{o.vendor}</div>}
              <p>{o.summary}</p>
              {o.functions.map((f) => (
                <span className="tag" key={f}>
                  {f}
                </span>
              ))}
              <Sources list={o.sources} />
            </div>
            <div>
              <div className="tech-fit">
                <b>Fit with your portfolio</b>
                {o.fit}
              </div>
              {picked[i] && (
                <select
                  className="inp"
                  style={{ width: "100%", marginTop: 8 }}
                  value={picked[i]}
                  aria-label={`What to do with ${o.name}`}
                  onChange={(e) =>
                    setPicked((p) => ({ ...p, [i]: e.target.value }))
                  }
                >
                  {o.kind !== "functionality" && (
                    <option value="candidate">Add as Candidate</option>
                  )}
                  {o.kind !== "functionality" && (
                    <option value="cataloged">Add as Cataloged</option>
                  )}
                  <option value="library">Research library only</option>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>
                      Save to: {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        ))}
      </div>
      {results && results.length > 0 && (
        <footer>
          <span className="muted">{count} selected</span>
          <span className="grow" />
          <label
            className="muted"
            htmlFor="research-category"
            style={{ fontSize: 12.5 }}
          >
            Save findings under
          </label>
          <input
            id="research-category"
            className="inp"
            style={{ width: 220 }}
            maxLength={120}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <button
            type="button"
            className="btn p"
            disabled={busy || !count}
            onClick={apply}
          >
            Apply selected
          </button>
        </footer>
      )}
    </>
  );
}

type Change = {
  action:
    "set-lifecycle" | "rename" | "set-vendor" | "set-functions" | "create";
  technologyId: string | null;
  lifecycle: TechnologyLifecycle | null;
  name: string | null;
  vendor: string | null;
  functionNames: string[] | null;
};
type Finding = {
  type: "overlap" | "consolidation" | "gap" | "correction";
  title: string;
  detail: string;
  confidence: "high" | "medium" | "low";
  technologyIds: string[];
  evidence: string[];
  changes: Change[];
  sources: Source[];
};
type Decision = { state: "accepted" | "dismissed" | null; checked: boolean };

export function dataChecks(techs: Tech[]) {
  const inUse = (t: Tech) => measuredLifecycles.includes(t.lifecycle);
  return [
    {
      title: "No function",
      detail: "Classify these products so overlaps and gaps show correctly.",
      list: techs.filter(
        (t) => !t.functionIds.length && t.lifecycle !== "retired",
      ),
    },
    {
      title: "No responsible team",
      detail:
        "Products in use or being implemented without a team that looks after them.",
      list: techs.filter((t) => inUse(t) && !t.teamId),
    },
    {
      title: "Adoption not measured",
      detail:
        "Implementing, Operational or Retiring products with no deployed or used figure.",
      list: techs.filter(
        (t) => inUse(t) && t.deployed == null && t.used == null,
      ),
    },
    {
      title: "No vendor",
      detail: "Planned or in-use products should name their vendor.",
      list: techs.filter(
        (t) => (inUse(t) || t.lifecycle === "planned") && !t.vendor.trim(),
      ),
    },
  ].filter((c) => c.list.length);
}

export function ReviewPanel({
  techs,
  lookups,
  aiError,
  canEdit,
  onOpen,
  onClose,
  onDone,
}: {
  techs: Tech[];
  lookups: Lookups;
  aiError: string | null;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"checks" | "ai">("checks");
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checks = useMemo(() => dataChecks(techs), [techs]);
  const byId = new Map(techs.map((t) => [t.id, t]));
  const fnId = new Map(lookups.functions.map((f) => [f.label, f.id]));

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await send<{ findings: Finding[] }>(
        "/api/technology/review",
        "POST",
        {},
      );
      setFindings(r.findings);
      setDecisions(r.findings.map(() => ({ state: null, checked: false })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const decide = (i: number, d: Partial<Decision>) =>
    setDecisions((all) => all.map((x, j) => (j === i ? { ...x, ...d } : x)));

  const apply = async () => {
    if (!findings) return;
    setBusy(true);
    const edits = new Map<string, Tech>();
    const creates: Tech[] = [];
    findings.forEach((f, i) => {
      if (decisions[i].state !== "accepted") return;
      for (const c of f.changes) {
        if (c.action === "create") {
          if (
            c.name &&
            !techs.some((t) => t.name.toLowerCase() === c.name!.toLowerCase())
          )
            creates.push(
              blankTech({
                name: c.name.slice(0, 150),
                vendor: (c.vendor ?? "").slice(0, 150),
                lifecycle: c.lifecycle ?? "cataloged",
                description: f.detail.slice(0, 4000),
                functionIds: (c.functionNames ?? [])
                  .map((n) => fnId.get(n))
                  .filter((x): x is string => !!x),
              }),
            );
          continue;
        }
        const base = edits.get(c.technologyId!) ?? byId.get(c.technologyId!);
        if (!base) continue;
        const next = { ...base };
        if (c.action === "set-lifecycle" && c.lifecycle)
          next.lifecycle = c.lifecycle;
        if (c.action === "rename" && c.name) next.name = c.name.slice(0, 150);
        if (c.action === "set-vendor" && c.vendor != null)
          next.vendor = c.vendor.slice(0, 150);
        if (c.action === "set-functions" && c.functionNames)
          next.functionIds = c.functionNames
            .map((n) => fnId.get(n))
            .filter((x): x is string => !!x);
        edits.set(next.id, next);
      }
    });
    const failed: string[] = [];
    for (const t of [...edits.values(), ...creates])
      await saveTech(t).catch((e: Error) =>
        failed.push(`${t.name}: ${e.message}`),
      );
    setBusy(false);
    notify({
      type: failed.length ? "error" : "success",
      title: failed.length
        ? "Some changes were not applied"
        : "Changes applied",
      description: failed.length
        ? failed.join("; ")
        : `${edits.size} product${edits.size === 1 ? "" : "s"} updated · ${creates.length} added. Each change is in the record history.`,
    });
    await onDone();
  };

  const accepted = decisions.filter((d) => d.state === "accepted").length;
  const describe = (c: Change) => {
    const t = c.technologyId ? byId.get(c.technologyId) : null;
    const who = <b>{t?.name ?? c.name}</b>;
    if (c.action === "set-lifecycle" && t && c.lifecycle)
      return (
        <>
          {who} <Pill lifecycle={t.lifecycle} /> →{" "}
          <Pill lifecycle={c.lifecycle} />
        </>
      );
    if (c.action === "rename")
      return (
        <>
          Rename {t?.name} → {who}
        </>
      );
    if (c.action === "set-vendor")
      return (
        <>
          {who} vendor → {c.vendor || "none"}
        </>
      );
    if (c.action === "set-functions")
      return (
        <>
          {who} functions → {(c.functionNames ?? []).join(", ") || "none"}
        </>
      );
    return (
      <>
        Add {who}
        {c.vendor ? ` (${c.vendor})` : ""} as{" "}
        {lifecycleLabel(c.lifecycle ?? "cataloged")}
      </>
    );
  };
  return (
    <>
      <header>
        <div style={{ flex: 1 }}>
          <span className="aitag">✦ Review before applying</span>
          <h2>Portfolio review</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            Data checks are instant. The AI review looks for overlap,
            consolidation, coverage gaps and data corrections, with sources.
            Only changes you accept are applied.
          </p>
        </div>
        <button
          type="button"
          className="x"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="body">
        <div className="tech-bar">
          <div className="views" role="group" aria-label="Review">
            <button
              type="button"
              aria-pressed={tab === "checks"}
              onClick={() => setTab("checks")}
            >
              Data checks{" "}
              <span className="tech-count">
                {checks.reduce((a, c) => a + c.list.length, 0)}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={tab === "ai"}
              onClick={() => setTab("ai")}
            >
              ✦ AI review{" "}
              {findings && (
                <span className="tech-count">{findings.length}</span>
              )}
            </button>
          </div>
        </div>
        {tab === "checks" &&
          (checks.length ? (
            checks.map((c) => (
              <div className="tech-find" key={c.title}>
                <div>
                  <span className="kind gap">Data</span>
                  <h4>
                    {c.title}{" "}
                    <span className="tech-count">{c.list.length}</span>
                  </h4>
                </div>
                <div className="bd">
                  <p className="muted">{c.detail}</p>
                  {c.list.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      className="tech-chip"
                      style={
                        {
                          "--c": `var(--s-${t.lifecycle})`,
                        } as React.CSSProperties
                      }
                      onClick={() => onOpen(t.id)}
                    >
                      <span className="dot" />
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="tech-empty">
              Every product has a function, team, vendor and adoption figures
              where expected.
            </div>
          ))}
        {tab === "ai" && (
          <>
            {aiError && <div className="tech-warn">{aiError}</div>}
            {!findings && !busy && (
              <div className="tech-empty">
                <p style={{ marginBottom: 12 }}>
                  Reviews all {techs.length} products, their functions, domains,
                  initiatives and adoption. Takes about a minute and uses AI
                  credits.
                </p>
                <button
                  type="button"
                  className="btn ai"
                  disabled={!!aiError}
                  onClick={run}
                >
                  ✦ Run portfolio review
                </button>
              </div>
            )}
            {busy && !findings && (
              <Busy>Reviewing the portfolio and checking sources…</Busy>
            )}
            {error && <div className="tech-warn">{error}</div>}
            {findings?.length === 0 && (
              <div className="tech-empty">No supported findings this time.</div>
            )}
            {findings?.map((f, i) => {
              const d = decisions[i];
              return (
                <div className={`tech-find ${d.state ?? ""}`} key={i}>
                  <div>
                    <span className={`kind ${f.type}`}>
                      {kindLabel[f.type]}
                    </span>
                    <h4>{f.title}</h4>
                    <span
                      className="muted"
                      style={{ marginLeft: "auto", fontSize: 12 }}
                    >
                      Confidence: {f.confidence}
                    </span>
                  </div>
                  <div className="bd">
                    <p>{f.detail}</p>
                    {f.changes.length > 0 && (
                      <div className="tech-change">
                        {f.changes.map((c, k) => (
                          <div key={k}>{describe(c)}</div>
                        ))}
                      </div>
                    )}
                    <ul aria-label="Evidence from your records">
                      {f.evidence.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                    <Sources list={f.sources} />
                    {!f.sources.length && (
                      <p className="muted" style={{ fontSize: 12 }}>
                        Based on your records only; no external source.
                      </p>
                    )}
                    <div style={{ marginTop: 6 }}>
                      {f.technologyIds.map((id) => {
                        const t = byId.get(id);
                        return t ? (
                          <button
                            type="button"
                            key={id}
                            className="tech-chip"
                            style={
                              {
                                "--c": `var(--s-${t.lifecycle})`,
                              } as React.CSSProperties
                            }
                            onClick={() => onOpen(id)}
                          >
                            <span className="dot" />
                            {t.name}
                          </button>
                        ) : null;
                      })}
                    </div>
                  </div>
                  <div className="ft">
                    {d.state ? (
                      <>
                        <b>
                          {d.state === "accepted" ? "✓ Accepted" : "Dismissed"}
                        </b>
                        <button
                          type="button"
                          className="btn sm ghost"
                          onClick={() => decide(i, { state: null })}
                        >
                          Undo
                        </button>
                      </>
                    ) : (
                      <>
                        <label>
                          <input
                            type="checkbox"
                            checked={d.checked}
                            onChange={(e) =>
                              decide(i, { checked: e.target.checked })
                            }
                          />
                          I&apos;ve checked the{" "}
                          {f.sources.length ? "sources" : "evidence"}
                        </label>
                        <span className="grow" />
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => decide(i, { state: "dismissed" })}
                        >
                          Dismiss
                        </button>
                        {canEdit && f.changes.length > 0 && (
                          <button
                            type="button"
                            className="btn sm p"
                            disabled={!d.checked}
                            title={
                              d.checked
                                ? undefined
                                : "Confirm you have checked the sources first"
                            }
                            onClick={() => decide(i, { state: "accepted" })}
                          >
                            Accept
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
      {tab === "ai" && findings && canEdit && (
        <footer>
          <span className="muted">
            {accepted} accepted · {decisions.filter((d) => !d.state).length}{" "}
            still to review
          </span>
          <span className="grow" />
          <button type="button" className="btn" disabled={busy} onClick={run}>
            Run again
          </button>
          <button
            type="button"
            className="btn p"
            disabled={busy || !accepted}
            onClick={apply}
          >
            Apply {accepted} accepted finding{accepted === 1 ? "" : "s"}
          </button>
        </footer>
      )}
    </>
  );
}
