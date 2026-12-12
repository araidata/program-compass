"use client";
import "@/app/styles/report-story.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SnapshotDataset } from "@/lib/server/snapshots";
import { executiveReport } from "@/lib/domain/executive-report";
import {
  compactMoney,
  reportStory,
  storyTotals,
} from "@/lib/domain/report-story";
import { useScope } from "@/components/use-scope";
import { useHydrated, useUrlFilters } from "@/components/use-url-filters";
import { ScopedLink } from "@/components/scoped-link";
import { EditContext, type StoryView } from "./story-kit";
import {
  Basis,
  Compare,
  Cover,
  Delivery,
  Domains,
  Gaps,
  Invest,
  Needs,
  Objectives,
  Roadmap,
  Timing,
  Workforce,
  type StoryCtx,
} from "./story-sections";

const SECTIONS = [
  ["cover", "The plan at a glance", Cover],
  ["compare", "Scenario comparison", Compare],
  ["delivery", "What gets done", Delivery],
  ["domains", "Improvements by domain", Domains],
  ["timing", "Timing by scenario", Timing],
  ["maturity", "Capability gaps", Gaps],
  ["objectives", "Strategic objectives", Objectives],
  ["roadmap", "Delivery roadmap", Roadmap],
  ["workforce", "Workforce and capacity", Workforce],
  ["invest", "Investment profile", Invest],
  ["decisions", "What we need", Needs],
  ["basis", "Basis and assumptions", Basis],
] as const;
type SectionId = (typeof SECTIONS)[number][0];
const PRESETS: Record<
  string,
  { name: string; note: string; sections: SectionId[] }
> = {
  exec: {
    name: "Executive brief",
    note: "Decisions first",
    sections: ["cover", "compare", "delivery", "maturity", "decisions"],
  },
  delivery: {
    name: "Delivery plan",
    note: "What gets done, when",
    sections: [
      "cover",
      "delivery",
      "domains",
      "timing",
      "objectives",
      "roadmap",
    ],
  },
  board: {
    name: "Board update",
    note: "Outcomes and funding",
    sections: [
      "cover",
      "compare",
      "delivery",
      "objectives",
      "maturity",
      "invest",
      "decisions",
    ],
  },
  fund: {
    name: "Funding case",
    note: "Cost, staff, value",
    sections: [
      "cover",
      "compare",
      "delivery",
      "invest",
      "workforce",
      "decisions",
      "basis",
    ],
  },
  full: {
    name: "Full strategic plan",
    note: "Every section",
    sections: SECTIONS.map((s) => s[0]),
  },
};
const WORDING_KEY = "program-compass:report-wording";
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function ReportStory({
  data,
  basis,
}: {
  data: SnapshotDataset;
  basis: string;
}) {
  const scope = useScope()?.id ?? null;
  const hydrated = useHydrated();
  const { params, setFilters } = useUrlFilters();
  const scenarios = useMemo(
    () => data.finance?.rows.filter((r) => r.kind === "scenario") ?? [],
    [data],
  );
  const known = new Set(scenarios.map((s) => s.id));
  const fromUrl = (params.get("scenarios") ?? "")
    .split(",")
    .filter((id) => known.has(id));
  const selected = (
    fromUrl.length ? fromUrl : scenarios.slice(0, 3).map((s) => s.id)
  ).slice(0, 3);
  const focusId = selected.includes(params.get("focus") ?? "")
    ? params.get("focus")!
    : selected[0];
  const horizon = params.get("horizon") === "5" ? 5 : 3;
  const preset = PRESETS[params.get("preset") ?? ""]
    ? params.get("preset")!
    : "exec";
  const [sections, setSections] = useState<SectionId[]>(
    PRESETS[preset].sections,
  );
  const [custom, setCustom] = useState(false);
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [presenting, setPresenting] = useState(false);
  const [needsView, setNeedsView] = useState<"one" | "all">("one");
  const [showConf, setShowConf] = useState(true);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(WORDING_KEY);
      // Session storage is only available after hydration.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setEdits(JSON.parse(saved));
    } catch {
      /* unavailable storage keeps generated wording */
    }
  }, []);
  const setEdit = (key: string, text: string) =>
    setEdits((prev) => {
      const next = { ...prev, [key]: text };
      try {
        sessionStorage.setItem(WORDING_KEY, JSON.stringify(next));
      } catch {
        /* wording still applies for this page */
      }
      return next;
    });
  const resetWording = () => {
    setEdits({});
    try {
      sessionStorage.removeItem(WORDING_KEY);
    } catch {
      /* nothing stored */
    }
  };

  const views = useStoryViews(
    data,
    scope,
    horizon,
    selected.join(","),
    scenarios,
  );
  const f = views.find((v) => v.s.id === focusId) ?? views[0];

  useEffect(() => {
    if (!presenting) return;
    const el = root.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setPresenting(false);
      const dir = ["ArrowDown", "PageDown", "ArrowRight", " "].includes(e.key)
        ? 1
        : ["ArrowUp", "PageUp", "ArrowLeft"].includes(e.key)
          ? -1
          : 0;
      if (!dir || !el) return;
      e.preventDefault();
      const pages = [...el.querySelectorAll<HTMLElement>(".story-pg")];
      const at = pages.findIndex((p) => p.offsetTop >= el.scrollTop - 5);
      const next =
        pages[Math.max(0, Math.min(pages.length - 1, (at < 0 ? 0 : at) + dir))];
      el.scrollTo({ top: next.offsetTop, behavior: "smooth" });
    };
    el?.scrollTo({ top: 0 });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presenting]);

  if (!scenarios.length)
    return (
      <div className="story-panel" style={{ maxWidth: 640 }}>
        <h3>No funding scenarios yet</h3>
        <p className="story-hint">
          The leadership report compares funding scenarios. Create one in
          Planning &amp; Funding, then return here.
        </p>
        <ScopedLink
          href="/roadmap/plan"
          className="story-btn pri"
          style={{ display: "inline-block", textDecoration: "none" }}
        >
          Open Planning &amp; Funding
        </ScopedLink>
      </div>
    );

  const setSelected = (ids: string[], focus = focusId) =>
    setFilters({
      scenarios: ids.join(","),
      focus: ids.includes(focus) ? focus : ids[0],
    });
  const toggleScenario = (id: string) => {
    if (selected.includes(id)) {
      if (selected.length > 1) setSelected(selected.filter((x) => x !== id));
    } else {
      const next =
        selected.length >= 3
          ? [
              ...selected.filter((x) => x === focusId),
              ...selected.filter((x) => x !== focusId).slice(0, 1),
            ]
          : selected;
      setSelected(
        scenarios.map((s) => s.id).filter((x) => [...next, id].includes(x)),
      );
    }
  };
  const recommend = (id: string) => {
    const ids = selected.includes(id)
      ? selected
      : [...selected.slice(0, 2), id];
    setFilters({
      scenarios: scenarios
        .map((s) => s.id)
        .filter((x) => ids.includes(x))
        .join(","),
      focus: id,
    });
  };
  const choosePreset = (key: string) => {
    setFilters({ preset: key });
    setSections(PRESETS[key].sections);
    setCustom(false);
  };
  const toggleSection = (id: SectionId) => {
    setSections((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : SECTIONS.map((s) => s[0]).filter((x) => x === id || prev.includes(x)),
    );
    setCustom(true);
  };

  const ctx: StoryCtx | null = f
    ? {
        views,
        f,
        money: (n) => compactMoney(n, f.s.currency),
        fsm: data.methods.values.fiscalStartMonth,
        audience: custom ? "Custom" : PRESETS[preset].name,
        prepared: new Intl.DateTimeFormat("en-US", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(new Date(data.capturedAt)),
        basis,
        showConf,
        needsView,
        setNeedsView,
        setFocus: (id) => setFilters({ focus: id }),
      }
    : null;
  const shown = SECTIONS.filter(([id]) => sections.includes(id));
  const currencies = new Set(views.map((v) => v.s.currency));

  return (
    <EditContext.Provider value={{ on: editing, edits, set: setEdit }}>
      <div
        ref={root}
        className={`story-ui ${editing ? "editing" : ""} ${presenting ? "presenting" : ""}`}
      >
        <aside className="story-rail print-hidden" aria-label="Report builder">
          <fieldset
            disabled={!hydrated}
            style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}
          >
            <h2>Build a leadership report</h2>
            <p className="sub">
              Choose who it&apos;s for, which scenarios to compare and what to
              include. The report updates as you go.
            </p>
            <div className="story-grp">
              <h3>Audience</h3>
              <div className="story-chips">
                {Object.entries(PRESETS).map(([key, p]) => (
                  <button
                    key={key}
                    type="button"
                    className="story-chip"
                    aria-pressed={!custom && preset === key}
                    onClick={() => choosePreset(key)}
                  >
                    {p.name}
                    <small>{p.note}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="story-grp">
              <h3>Planning horizon</h3>
              <div
                className="story-seg"
                role="group"
                aria-label="Planning horizon"
              >
                {[3, 5].map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={horizon === h}
                    onClick={() => setFilters({ horizon: String(h) })}
                  >
                    {h} years
                  </button>
                ))}
              </div>
            </div>
            <div className="story-grp">
              <h3>
                Scenarios <span>{selected.length} of 3</span>
              </h3>
              {scenarios.map((s, i) => {
                const on = selected.includes(s.id);
                return (
                  <div
                    key={s.id}
                    className="story-scn"
                    data-on={on}
                    style={{ "--c": `var(--s${i % 4})` } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      className="pick"
                      aria-pressed={on}
                      onClick={() => toggleScenario(s.id)}
                    >
                      <span className="dot">{LETTERS[i % 26]}</span>
                      <span style={{ minWidth: 0 }}>
                        <b>{String(s.values.title ?? "Scenario")}</b>
                        <span className="m">
                          {on ? "In the report" : "Add to the report"}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="star"
                      aria-pressed={focusId === s.id}
                      aria-label={`Recommend ${String(s.values.title ?? "scenario")}`}
                      onClick={() => recommend(s.id)}
                    >
                      ★
                    </button>
                  </div>
                );
              })}
              <p className="sub" style={{ margin: "6px 0 0" }}>
                Pick up to 3. ★ marks the one you recommend; the whole report
                follows it.
              </p>
            </div>
            <div className="story-grp">
              <h3>Include</h3>
              {SECTIONS.map(([id, name]) => (
                <label key={id} className="story-inc">
                  <input
                    type="checkbox"
                    checked={sections.includes(id)}
                    onChange={() => toggleSection(id)}
                  />
                  {name}
                </label>
              ))}
            </div>
            <div className="story-grp">
              <h3>Options</h3>
              <label className="story-tog">
                <b style={{ fontWeight: 600 }}>Edit wording</b>
                <input
                  type="checkbox"
                  checked={editing}
                  onChange={(e) => setEditing(e.target.checked)}
                />
              </label>
              <label className="story-tog">
                Show data gaps
                <input
                  type="checkbox"
                  checked={showConf}
                  onChange={(e) => setShowConf(e.target.checked)}
                />
              </label>
            </div>
            <div className="story-actions">
              <button
                type="button"
                className="story-btn pri"
                onClick={() => setPresenting(true)}
              >
                ▶ Present
              </button>
              <button
                type="button"
                className="story-btn"
                onClick={() => window.print()}
              >
                Save as PDF
              </button>
            </div>
          </fieldset>
        </aside>

        <div className="story-doc">
          {editing && (
            <div className="story-editbar" role="status">
              <b>Editing wording.</b> Click any outlined text to change it.
              Edited text keeps your words for this browser session and stops
              following the numbers.
              <span className="sp" />
              <button
                type="button"
                className="story-btn"
                onClick={resetWording}
              >
                Reset all wording
              </button>
              <button
                type="button"
                className="story-btn pri"
                onClick={() => setEditing(false)}
              >
                Done
              </button>
            </div>
          )}
          <nav className="story-toc" aria-label="Report sections">
            <span className="links">
              {shown.map(([id, name]) => (
                <a key={id} href={`#story-${id}`}>
                  {name}
                </a>
              ))}
            </span>
            {views.length > 1 && (
              <span
                className="story-focus"
                role="group"
                aria-label="Report on scenario"
              >
                Report on
                {views.map((v) => (
                  <button
                    key={v.s.id}
                    type="button"
                    aria-pressed={v === f}
                    style={{ "--c": v.color } as React.CSSProperties}
                    onClick={() => setFilters({ focus: v.s.id })}
                    title={v.s.title}
                  >
                    <i />
                    {v.s.title}
                  </button>
                ))}
              </span>
            )}
          </nav>
          {currencies.size > 1 && (
            <p className="story-hint" role="note">
              These scenarios use different currencies; amounts are shown in
              each scenario&apos;s own currency and are not directly comparable.
            </p>
          )}
          {!ctx && (
            <div className="story-panel">
              <h3>These scenarios have no calculated results yet</h3>
              <p className="story-hint">
                Open a scenario in Planning &amp; Funding so its ledger and
                schedule are calculated, then return here.
              </p>
            </div>
          )}
          {ctx &&
            shown.map(([id, , Component]) => <Component key={id} {...ctx} />)}
        </div>
        {presenting && (
          <div className="story-present-bar">
            <button
              type="button"
              className="story-btn pri"
              onClick={() => setPresenting(false)}
            >
              Exit presentation
            </button>
          </div>
        )}
      </div>
    </EditContext.Provider>
  );
}

/** One story per selected scenario, rebuilt only when its inputs change. */
function useStoryViews(
  data: SnapshotDataset,
  scope: string | null,
  horizon: number,
  selectedKey: string,
  scenarios: { id: string }[],
) {
  return useMemo<StoryView[]>(
    () =>
      selectedKey.split(",").flatMap((id) => {
        const rep = executiveReport(data, {
          scope,
          scenarioId: id,
          horizon,
          year: data.methods.values.planStartYear,
        });
        const s = reportStory(data, rep, id, scope);
        const index = scenarios.findIndex((x) => x.id === id);
        return s
          ? [
              {
                s,
                t: storyTotals(s),
                color: `var(--s${index % 4})`,
                letter: LETTERS[index % 26],
              },
            ]
          : [];
      }),
    [data, scope, horizon, selectedKey, scenarios],
  );
}
