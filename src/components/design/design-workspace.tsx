"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReactFlowProvider, useReactFlow, useViewport } from "@xyflow/react";
import {
  ArrowUpRight,
  ChevronRight,
  BarChart3,
  FileText,
  Lock,
  Maximize,
  MousePointer2,
  Pause,
  PanelLeftOpen,
  PanelRightClose,
  Play,
  Plus,
  Presentation,
  SquareDashed,
  Sparkles,
  SquarePlus,
  StickyNote,
  Trash2,
  ListChecks,
  Workflow,
  AlignHorizontalSpaceAround,
  CornerDownRight,
  Eraser,
  Merge,
  Slash,
  Spline,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { ConfirmDialog } from "@/components/ui/dialog";
import { notify } from "@/components/ui/toast";
import { NotebookSwitcher, pageBadge } from "./notebook-nav";
import {
  combinationResult,
  componentKinds,
  componentSchema,
  noteSchema,
  type CanvasContent,
  type ComponentKind,
  type DocContent,
  type TechRef,
} from "@/lib/domain/solution-design";
import type { DesignPageView, DesignTree } from "@/lib/server/solution-design";
import { DesignCanvas, type Selection, type View } from "./design-canvas";
import { DesignInspector } from "./design-inspector";
import { DesignCopilot } from "./design-copilot";
import { DesignDoc } from "./design-doc";
import { ExportMenu } from "./export-menu";
import { BookDialog } from "./book-dialog";
import { openingView } from "./book-versions";
import { CompareDialog, PromoteDialog } from "./design-compare";
import { call, kindMeta, money, newId, signedMoney } from "./model";
import { useFlowMotion } from "./preferences";
import { ZOOM_MAX, ZOOM_MIN } from "./design-canvas";

type Page = Omit<DesignPageView, "content"> & {
  content: CanvasContent | DocContent;
};
type Save = "saved" | "saving" | "pending" | "conflict" | "error";
const SECTION_COLORS: Record<string, string> = {
  teal: "var(--primary)",
  violet: "var(--pillar-secops)",
  amber: "var(--caution)",
  blue: "var(--chart-2)",
  rose: "var(--pillar-grc)",
  green: "var(--positive)",
  slate: "var(--subtle-foreground)",
};
const COLOR_KEYS = Object.keys(SECTION_COLORS);

export function DesignWorkspace(props: {
  initialTree: DesignTree;
  techs: TechRef[];
  canEdit: boolean;
  aiError: string | null;
  initialPage: string | null;
}) {
  return (
    <ReactFlowProvider>
      <Workspace {...props} />
    </ReactFlowProvider>
  );
}

function Workspace({
  initialTree,
  techs,
  canEdit,
  aiError,
  initialPage,
}: {
  initialTree: DesignTree;
  techs: TechRef[];
  canEdit: boolean;
  aiError: string | null;
  initialPage: string | null;
}) {
  const techMap = useMemo(() => new Map(techs.map((t) => [t.id, t])), [techs]);
  const [tree, setTree] = useState(initialTree);
  const firstPage = (t: DesignTree, notebook?: string) =>
    t
      .find((n) => !notebook || n.id === notebook)
      ?.sections.flatMap((s) => s.pages)[0]?.id ?? null;
  const [pageId, setPageId] = useState<string | null>(
    initialPage ?? firstPage(initialTree),
  );
  const notebookOf = (t: DesignTree, pid: string | null) =>
    t.find((n) => n.sections.some((s) => s.pages.some((p) => p.id === pid)))
      ?.id ??
    t[0]?.id ??
    null;
  const [notebookId, setNotebookId] = useState<string | null>(
    notebookOf(initialTree, pageId),
  );
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(false);
  const [save, setSave] = useState<Save>("saved");
  const [navOpen, setNavOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<"inspect" | "copilot">("inspect");
  const [view, setView] = useState<View>("target");
  const [selection, setSelection] = useState<Selection>(null);
  const [preview, setPreview] = useState<CanvasContent | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [flowMotion] = useFlowMotion();
  const [compareOpen, setCompareOpen] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [confirm, setConfirm] = useState<{
    type: "notebook" | "section" | "page";
    id: string;
    title: string;
  } | null>(null);
  const [shutSections, setShutSections] = useState<Set<string>>(
    () => new Set(),
  );
  const revision = useRef(1);
  const pendingSave = useRef<{ id: string; content: unknown } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const history = useRef<{ past: CanvasContent[]; future: CanvasContent[] }>({
    past: [],
    future: [],
  });

  const refreshTree = useCallback(
    async () => setTree(await call<DesignTree>("/api/designs")),
    [],
  );

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const job = pendingSave.current;
    if (!job) return;
    pendingSave.current = null;
    setSave("saving");
    try {
      const r = await call<{ revision: number }>(
        `/api/designs/pages/${job.id}`,
        {
          method: "PUT",
          json: { revision: revision.current, content: job.content },
        },
      );
      revision.current = r.revision;
      setSave(pendingSave.current ? "pending" : "saved");
    } catch (e) {
      const status = (e as { status?: number }).status;
      setSave(status === 409 ? "conflict" : "error");
      notify({
        type: "error",
        title:
          status === 409 ? "This page changed elsewhere" : "Could not save",
        description: (e as Error).message,
      });
    }
  }, []);

  // Load a page whenever the selection changes; save anything pending first.
  useEffect(() => {
    if (!pageId) return;
    let live = true;
    void (async () => {
      await flush();
      setLoading(true);
      try {
        const p = await call<Page>(`/api/designs/pages/${pageId}`);
        if (!live) return;
        revision.current = p.revision;
        history.current = { past: [], future: [] };
        setPage(p);
        setSelection(null);
        setPreview(null);
        setSave("saved");
        setView(openingView(p.title));
        const url = new URL(window.location.href);
        url.searchParams.set("page", p.id);
        window.history.replaceState(null, "", url);
      } catch (e) {
        if (live)
          notify({
            type: "error",
            title: "Could not open the page",
            description: (e as Error).message,
          });
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [pageId, flush]);

  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingSave.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  const queue = useCallback(
    (content: CanvasContent | DocContent) => {
      if (!page || !canEdit) return;
      pendingSave.current = { id: page.id, content };
      setSave("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 700);
    },
    [page, canEdit, flush],
  );

  const setCanvas = useCallback(
    (next: CanvasContent, record = true) => {
      setPage((p) => {
        if (!p || p.kind !== "canvas") return p;
        if (record) {
          history.current.past = [
            ...history.current.past.slice(-79),
            p.content as CanvasContent,
          ];
          history.current.future = [];
        }
        return { ...p, content: next };
      });
      queue(next);
    },
    [queue],
  );
  const setDoc = useCallback(
    (next: DocContent) => {
      setPage((p) => (p && p.kind === "doc" ? { ...p, content: next } : p));
      queue(next);
    },
    [queue],
  );

  const canvas =
    page?.kind === "canvas" ? (page.content as CanvasContent) : null;
  const activeCombo = canvas
    ? (canvas.combinations.find((c) => c.id === canvas.activeCombination) ??
      canvas.combinations[0] ??
      null)
    : null;
  const shown = preview ?? canvas;
  const result = useMemo(
    () =>
      shown ? combinationResult(shown, shown.activeCombination, techMap) : null,
    [shown, techMap],
  );

  const undo = useCallback(() => {
    const prev = history.current.past.pop();
    if (!prev || !canvas) return;
    history.current.future.push(canvas);
    setCanvas(prev, false);
  }, [canvas, setCanvas]);
  const redo = useCallback(() => {
    const next = history.current.future.pop();
    if (!next || !canvas) return;
    history.current.past.push(canvas);
    setCanvas(next, false);
  }, [canvas, setCanvas]);

  const present = useCallback(() => {
    const on = navOpen || panelOpen;
    setNavOpen(!on);
    setPanelOpen(!on);
    setTimeout(() => setFitSignal((n) => n + 1), 260);
  }, [navOpen, panelOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (
        t instanceof Element &&
        t.closest(
          "input, textarea, select, [contenteditable=true], [role=dialog]",
        )
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "[") {
        setNavOpen((o) => !o);
        setTimeout(() => setFitSignal((n) => n + 1), 260);
      } else if (e.key === ".") present();
      else if (e.key === "Escape") setSelection(null);
      else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selection &&
        canvas &&
        canEdit &&
        !preview
      ) {
        e.preventDefault();
        if (selection.type === "component")
          setCanvas({
            ...canvas,
            components: canvas.components.filter((c) => c.id !== selection.id),
            flows: canvas.flows.filter(
              (f) => f.from !== selection.id && f.to !== selection.id,
            ),
          });
        else if (selection.type === "flow")
          setCanvas({
            ...canvas,
            flows: canvas.flows.filter((f) => f.id !== selection.id),
          });
        else if (selection.type === "note")
          setCanvas({
            ...canvas,
            notes: canvas.notes.filter((n) => n.id !== selection.id),
          });
        else
          setCanvas({
            ...canvas,
            zones: canvas.zones.filter((z) => z.id !== selection.id),
            components: canvas.components.map((c) =>
              c.zoneId === selection.id ? { ...c, zoneId: null } : c,
            ),
          });
        setSelection(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, present, selection, canvas, canEdit, preview, setCanvas]);

  const create = async (body: Record<string, unknown>) => {
    try {
      await flush();
      const r = await call<{
        notebookId?: string;
        pageId?: string;
        sectionId?: string;
      }>("/api/designs", { method: "POST", json: body });
      await refreshTree();
      if (r.notebookId) setNotebookId(r.notebookId);
      if (r.pageId) setPageId(r.pageId);
      return r;
    } catch (e) {
      notify({
        type: "error",
        title: "Could not create",
        description: (e as Error).message,
      });
    }
  };
  const rename = async (
    type: "notebook" | "section" | "page",
    id: string,
    patch: { title?: string; color?: string },
  ) => {
    try {
      await call("/api/designs", {
        method: "PATCH",
        json: { type, id, ...patch },
      });
      await refreshTree();
      if (type === "page" && page?.id === id && patch.title)
        setPage((p) => (p ? { ...p, title: patch.title! } : p));
    } catch (e) {
      notify({
        type: "error",
        title: "Could not rename",
        description: (e as Error).message,
      });
    }
  };
  const remove = async (type: "notebook" | "section" | "page", id: string) => {
    try {
      if (page && (type === "page" ? page.id === id : true)) await flush();
      await call("/api/designs", { method: "DELETE", json: { type, id } });
      const t = await call<DesignTree>("/api/designs");
      setTree(t);
      const stillThere = t.some((n) =>
        n.sections.some((s) => s.pages.some((p) => p.id === pageId)),
      );
      if (!stillThere) {
        const nb = t.find((n) => n.id === notebookId)
          ? notebookId!
          : (t[0]?.id ?? null);
        setNotebookId(nb);
        const next = nb ? firstPage(t, nb) : null;
        if (!next) setPage(null);
        setPageId(next);
      }
    } catch (e) {
      notify({
        type: "error",
        title: "Could not delete",
        description: (e as Error).message,
      });
    }
  };

  const notebook = tree.find((n) => n.id === notebookId) ?? tree[0] ?? null;
  // The book reads saved pages, so the last edit has to land first.
  const openBook = () => void flush().then(() => setBookOpen(true));

  const setCombo = (id: string) =>
    canvas && setCanvas({ ...canvas, activeCombination: id }, false);
  const duplicateCombo = () => {
    if (!canvas || !activeCombo || canvas.combinations.length >= 12) return;
    const id = newId();
    setCanvas({
      ...canvas,
      combinations: [
        ...canvas.combinations,
        {
          id,
          name: `${activeCombo.name} (copy)`,
          picks: { ...activeCombo.picks },
          aiSuggested: false,
        },
      ],
      activeCombination: id,
    });
  };

  const promote = async (componentIds: string[]) => {
    if (!page || !activeCombo) return;
    await flush();
    try {
      const r = await call<{
        created: { id: string; title: string }[];
        revision: number;
        content: CanvasContent;
      }>(`/api/designs/pages/${page.id}/promote`, {
        method: "POST",
        json: {
          revision: revision.current,
          combinationId: activeCombo.id,
          componentIds,
        },
      });
      revision.current = r.revision;
      setPage((p) => (p ? { ...p, content: r.content } : p));
      notify({
        type: "success",
        title: `Created ${r.created.length} Technology candidate${r.created.length === 1 ? "" : "s"}`,
        description:
          "Find them in Technology under Candidate. The design remains a sandbox.",
      });
      window.location.reload();
    } catch (e) {
      notify({
        type: "error",
        title: "Could not promote",
        description: (e as Error).message,
      });
      throw e;
    }
  };

  const saveLabel = {
    saved: "Saved",
    saving: "Saving…",
    pending: "Editing…",
    conflict: "Changed elsewhere — reload",
    error: "Not saved — retrying on next edit",
  }[save];

  return (
    <div
      className="sd-root"
      data-motion={flowMotion ? "on" : "off"}
      data-nav={navOpen ? "open" : "closed"}
      data-panel={panelOpen && page?.kind === "canvas" ? "open" : "closed"}
    >
      <aside className="sd-nav" aria-label="Notebooks" inert={!navOpen}>
        <NotebookSwitcher
          tree={tree}
          notebook={notebook}
          canEdit={canEdit}
          onPick={(id) => {
            setNotebookId(id);
            setPageId(firstPage(tree, id));
          }}
          onCreate={(example) => {
            if (example) {
              void create({
                type: "notebook",
                title: "SOC modernization (example)",
                example: true,
              });
              return;
            }
            const t = window.prompt("Notebook name", "New notebook");
            if (t?.trim()) void create({ type: "notebook", title: t.trim() });
          }}
          onRename={(t) =>
            notebook && void rename("notebook", notebook.id, { title: t })
          }
          onDelete={() =>
            notebook &&
            setConfirm({
              type: "notebook",
              id: notebook.id,
              title: notebook.title,
            })
          }
          onPrint={openBook}
          onCollapse={() => {
            setNavOpen(false);
            setTimeout(() => setFitSignal((n) => n + 1), 260);
          }}
        />
        <div className="sd-tree">
          {notebook?.sections.map((s) => (
            <section
              key={s.id}
              className="sd-sec"
              data-shut={shutSections.has(s.id) || undefined}
            >
              <div className="sd-sec-head">
                <button
                  type="button"
                  className="sd-sec-toggle"
                  aria-expanded={!shutSections.has(s.id)}
                  aria-label={`${shutSections.has(s.id) ? "Expand" : "Collapse"} ${s.title}`}
                  onClick={() =>
                    setShutSections((prev) => {
                      const next = new Set(prev);
                      if (!next.delete(s.id)) next.add(s.id);
                      return next;
                    })
                  }
                >
                  <ChevronRight aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="sd-sec-dot"
                  style={{
                    background: SECTION_COLORS[s.color] ?? SECTION_COLORS.teal,
                  }}
                  title="Change colour"
                  aria-label={`Change ${s.title} colour`}
                  disabled={!canEdit}
                  onClick={() =>
                    void rename("section", s.id, {
                      color:
                        COLOR_KEYS[
                          (COLOR_KEYS.indexOf(s.color) + 1) % COLOR_KEYS.length
                        ],
                    })
                  }
                />
                <InlineTitle
                  value={s.title}
                  disabled={!canEdit}
                  onSave={(t) => void rename("section", s.id, { title: t })}
                />
                <span
                  className="sd-sec-count"
                  aria-label={`${s.pages.length} page${s.pages.length === 1 ? "" : "s"}`}
                >
                  {s.pages.length}
                </span>
                {canEdit ? (
                  <span className="sd-sec-actions">
                    <button
                      type="button"
                      title="New canvas page"
                      aria-label={`New canvas page in ${s.title}`}
                      onClick={() =>
                        void create({
                          type: "page",
                          sectionId: s.id,
                          title: "Untitled canvas",
                          kind: "canvas",
                        })
                      }
                    >
                      <Workflow />
                    </button>
                    <button
                      type="button"
                      title="New document page"
                      aria-label={`New document page in ${s.title}`}
                      onClick={() =>
                        void create({
                          type: "page",
                          sectionId: s.id,
                          title: "Untitled page",
                          kind: "doc",
                        })
                      }
                    >
                      <FileText />
                    </button>
                    <button
                      type="button"
                      title="Delete section"
                      aria-label={`Delete section ${s.title}`}
                      onClick={() =>
                        setConfirm({
                          type: "section",
                          id: s.id,
                          title: s.title,
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </span>
                ) : null}
              </div>
              {s.pages.map((p) => {
                const badge = pageBadge(p.title, p.kind);
                const Mark = badge?.mark;
                return (
                  <div
                    key={p.id}
                    className="sd-pg"
                    data-on={p.id === pageId || undefined}
                  >
                    <button
                      type="button"
                      className="sd-pg-btn"
                      title={p.title}
                      onClick={() => setPageId(p.id)}
                      aria-current={p.id === pageId ? "page" : undefined}
                    >
                      {typeof Mark === "string" ? (
                        <span className="sd-pg-num" aria-hidden="true">
                          {Mark}
                        </span>
                      ) : Mark ? (
                        <Mark aria-hidden="true" />
                      ) : p.kind === "canvas" ? (
                        <Workflow aria-hidden="true" />
                      ) : (
                        <FileText aria-hidden="true" />
                      )}
                      <span className="sd-pg-text">
                        <span className="sd-pg-title">
                          {badge?.name ?? p.title}
                        </span>
                        {badge ? (
                          <span className="sd-pg-meta">{badge.meta}</span>
                        ) : null}
                      </span>
                    </button>
                    {canEdit ? (
                      <button
                        type="button"
                        className="sd-pg-del"
                        aria-label={`Delete ${p.title}`}
                        onClick={() =>
                          setConfirm({ type: "page", id: p.id, title: p.title })
                        }
                      >
                        <Trash2 />
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {!s.pages.length ? (
                <p className="sd-empty-line">No pages yet</p>
              ) : null}
            </section>
          ))}
          {notebook && canEdit ? (
            <button
              type="button"
              className="sd-add mt-3"
              onClick={() =>
                void create({
                  type: "section",
                  notebookId: notebook.id,
                  title: "New section",
                })
              }
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New section
            </button>
          ) : null}
        </div>
        <p className="sd-sandbox">
          <span className="sd-chip" data-tone="ai">
            <Lock className="size-3" aria-hidden="true" />
            Sandbox
          </span>
          Not in budget, roadmap or capacity
        </p>
      </aside>

      <section className="sd-stage" aria-label="Design page">
        {!notebook ? (
          <EmptyState
            canEdit={canEdit}
            onCreate={(example) =>
              void create({
                type: "notebook",
                title: example
                  ? "SOC modernization (example)"
                  : "My first notebook",
                example,
              })
            }
          />
        ) : !page || loading ? (
          <div className="sd-loading">
            {loading ? "Opening…" : "Choose or create a page."}
          </div>
        ) : page.kind === "doc" ? (
          <>
            {!navOpen ? (
              <button
                type="button"
                className="sd-nav-open sd-float"
                aria-label="Show notebook"
                title="Show notebook ( [ )"
                onClick={() => setNavOpen(true)}
              >
                <PanelLeftOpen />
              </button>
            ) : null}
            <DesignDoc
              key={page.id}
              content={page.content as DocContent}
              onChange={setDoc}
              canEdit={canEdit}
              meta={
                <>
                  <span>{page.section.title}</span>
                  <span aria-hidden="true">·</span>
                  <span className="sd-chip" data-tone="ai">
                    Sandbox
                  </span>
                  <span className="ml-auto">{saveLabel}</span>
                </>
              }
              title={
                <InlineTitle
                  big
                  value={page.title}
                  disabled={!canEdit}
                  onSave={(t) => void rename("page", page.id, { title: t })}
                />
              }
            />
          </>
        ) : canvas && result ? (
          <>
            <DesignCanvas
              doc={canvas}
              onChange={setCanvas}
              view={view}
              combinationId={activeCombo?.id ?? null}
              result={result}
              selection={selection}
              onSelect={(s) => {
                setSelection(s);
                if (s) {
                  setPanelOpen(true);
                  setPanelTab("inspect");
                }
              }}
              techs={techMap}
              preview={preview}
              canEdit={canEdit}
              fitSignal={fitSignal}
            />
            <header className="sd-float sd-head">
              {!navOpen ? (
                <button
                  type="button"
                  className="sd-icon-btn"
                  aria-label="Show notebook"
                  title="Show notebook ( [ )"
                  onClick={() => {
                    setNavOpen(true);
                    setTimeout(() => setFitSignal((n) => n + 1), 260);
                  }}
                >
                  <PanelLeftOpen />
                </button>
              ) : null}
              <InlineTitle
                value={page.title}
                disabled={!canEdit}
                onSave={(t) => void rename("page", page.id, { title: t })}
              />
              <span className="sd-save" data-state={save}>
                {saveLabel}
              </span>
              <span className="flex-1" />
              <Segmented
                size="sm"
                label="State"
                value={view}
                onChange={(v) => {
                  setView(v);
                  setSelection(null);
                }}
                options={[
                  { value: "current", label: "Current state" },
                  { value: "target", label: "Target state" },
                ]}
              />
              <Button
                variant="ghost"
                size="sm"
                className="sd-ai-btn"
                onClick={() => {
                  setPanelOpen(true);
                  setPanelTab("copilot");
                }}
              >
                <Sparkles />
                Copilot
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCompareOpen(true)}
                disabled={!canvas.combinations.length}
              >
                <BarChart3 />
                Compare
              </Button>
              {canEdit ? (
                <Button size="sm" onClick={() => setPromoteOpen(true)}>
                  <ArrowUpRight />
                  Promote
                </Button>
              ) : null}
              <ExportMenu
                onBook={openBook}
                title={page.title}
                subtitle={[
                  notebook?.title,
                  view === "current" ? "Current state" : "Target state",
                  view === "target" && canvas.combinations.length > 1
                    ? activeCombo?.name
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                title="Present: hide side panels ( . )"
                aria-label="Present"
                onClick={present}
              >
                <Presentation />
              </Button>
            </header>
            {view === "target" ? (
              <div
                className="sd-float sd-combos"
                role="radiogroup"
                aria-label="Product combination"
              >
                <span className="sd-combos-label">Combination</span>
                {canvas.combinations.map((c, i) => (
                  <ComboPill
                    key={c.id}
                    index={i}
                    name={c.name}
                    ai={c.aiSuggested}
                    on={c.id === activeCombo?.id}
                    cost={combinationResult(canvas, c.id, techMap).threeYear}
                    canEdit={canEdit}
                    canDelete={canvas.combinations.length > 1}
                    onPick={() => setCombo(c.id)}
                    onRename={(name) =>
                      setCanvas({
                        ...canvas,
                        combinations: canvas.combinations.map((x) =>
                          x.id === c.id ? { ...x, name } : x,
                        ),
                      })
                    }
                    onDelete={() => {
                      const rest = canvas.combinations.filter(
                        (x) => x.id !== c.id,
                      );
                      setCanvas({
                        ...canvas,
                        combinations: rest,
                        activeCombination:
                          c.id === activeCombo?.id
                            ? rest[0].id
                            : canvas.activeCombination,
                      });
                    }}
                  />
                ))}
                {canEdit ? (
                  <button
                    type="button"
                    className="sd-combo-add"
                    title="Duplicate this combination to explore a change"
                    aria-label="Duplicate combination"
                    onClick={duplicateCombo}
                  >
                    <Plus />
                  </button>
                ) : null}
              </div>
            ) : null}
            {canEdit && !preview ? (
              <Tools
                doc={canvas}
                onChange={setCanvas}
                view={view}
                onSelect={(s) => {
                  setSelection(s);
                  setPanelOpen(true);
                  setPanelTab("inspect");
                }}
                onFit={() => setFitSignal((n) => n + 1)}
              />
            ) : null}
            <Ledger
              result={result}
              view={view}
              doc={shown!}
              onRate={
                canEdit && !preview
                  ? (hourlyRate) => setCanvas({ ...canvas, hourlyRate })
                  : undefined
              }
            />
          </>
        ) : null}
      </section>

      {page?.kind === "canvas" && canvas && result ? (
        <aside
          className="sd-panel"
          aria-label="Design panel"
          inert={!panelOpen}
        >
          <div className="sd-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={panelTab === "inspect"}
              onClick={() => setPanelTab("inspect")}
            >
              Inspector
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panelTab === "copilot"}
              onClick={() => setPanelTab("copilot")}
            >
              <Sparkles className="sd-ai-ico" aria-hidden="true" />
              Design copilot
            </button>
            <button
              type="button"
              className="sd-icon-btn ml-auto"
              aria-label="Hide panel"
              onClick={() => {
                setPanelOpen(false);
                setTimeout(() => setFitSignal((n) => n + 1), 260);
              }}
            >
              <PanelRightClose />
            </button>
          </div>
          <div className="sd-panel-body" hidden={panelTab !== "inspect"}>
            <DesignInspector
              doc={canvas}
              onChange={setCanvas}
              selection={selection}
              onSelect={setSelection}
              combinationId={activeCombo?.id ?? null}
              result={result}
              techs={techs}
              canEdit={canEdit && !preview}
              pageTitle={page.title}
            />
          </div>
          <div
            className="sd-panel-body sd-panel-chat"
            hidden={panelTab !== "copilot"}
          >
            <DesignCopilot
              key={page.id}
              pageId={page.id}
              doc={canvas}
              combinationId={activeCombo?.id ?? null}
              selectedId={selection?.type === "component" ? selection.id : null}
              aiError={aiError}
              canEdit={canEdit}
              onPreview={setPreview}
              onApply={(next) => setCanvas(next)}
            />
          </div>
        </aside>
      ) : null}

      {canvas ? (
        <>
          <CompareDialog
            open={compareOpen}
            onOpenChange={setCompareOpen}
            doc={canvas}
            techs={techMap}
            onUse={setCombo}
          />
          <PromoteDialog
            open={promoteOpen}
            onOpenChange={setPromoteOpen}
            doc={canvas}
            combinationId={activeCombo?.id ?? null}
            techs={techMap}
            onPromote={promote}
          />
        </>
      ) : null}
      {notebook ? (
        <BookDialog
          open={bookOpen}
          onOpenChange={setBookOpen}
          notebook={notebook}
          techs={techMap}
        />
      ) : null}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`Delete ${confirm?.type} “${confirm?.title}”?`}
        description={
          confirm?.type === "page"
            ? "The page and its content are deleted permanently."
            : `Everything inside this ${confirm?.type} is deleted permanently. Technology records are not affected.`
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (confirm) void remove(confirm.type, confirm.id);
          setConfirm(null);
        }}
      />
    </div>
  );
}

function InlineTitle({
  value,
  onSave,
  disabled,
  big,
}: {
  value: string;
  onSave: (v: string) => void;
  disabled?: boolean;
  big?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setDraft(value);
  }
  return (
    <input
      className={big ? "sd-doc-title" : "sd-inline-title"}
      value={draft}
      disabled={disabled}
      maxLength={120}
      aria-label="Title"
      size={Math.max(6, Math.min(44, draft.length + 2))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const t = draft.trim();
        if (t && t !== value) onSave(t);
        else setDraft(value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") {
          setDraft(value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function ComboPill({
  index,
  name,
  ai,
  on,
  cost,
  canEdit,
  canDelete,
  onPick,
  onRename,
  onDelete,
}: {
  index: number;
  name: string;
  ai: boolean;
  on: boolean;
  cost: number;
  canEdit: boolean;
  canDelete: boolean;
  onPick: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <input
        autoFocus
        className="sd-combo-edit"
        defaultValue={name}
        maxLength={80}
        aria-label="Combination name"
        onBlur={(e) => {
          if (e.target.value.trim()) onRename(e.target.value.trim());
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setEditing(false);
        }}
      />
    );
  return (
    <span
      className="sd-combo"
      data-on={on || undefined}
      data-ai={ai || undefined}
    >
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={onPick}
        onDoubleClick={() => canEdit && setEditing(true)}
        title={canEdit ? "Double-click to rename" : undefined}
      >
        <span className="sd-combo-key">
          {ai ? (
            <Sparkles className="size-3" />
          ) : (
            String.fromCharCode(65 + (index % 26))
          )}
        </span>
        {name}
        <span className="sd-combo-cost tabular">{money(cost)}</span>
      </button>
      {on && canEdit && canDelete ? (
        <button
          type="button"
          className="sd-combo-x"
          aria-label={`Delete ${name}`}
          onClick={onDelete}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

function Tools({
  doc,
  onChange,
  view,
  onSelect,
  onFit,
}: {
  doc: CanvasContent;
  onChange: (next: CanvasContent) => void;
  view: View;
  onSelect: (s: Selection) => void;
  onFit: () => void;
}) {
  const [palette, setPalette] = useState(false);
  const [lines, setLines] = useState(false);
  const [motion, setMotion] = useFlowMotion();
  const { screenToFlowPosition, zoomIn, zoomOut, zoomTo } = useReactFlow();
  const { zoom } = useViewport();
  const shapes = [
    ["curved", "Curved", Spline],
    ["elbow", "Elbow", CornerDownRight],
    ["straight", "Straight", Slash],
  ] as const;
  const ShapeIcon = shapes.find(([k]) => k === doc.lineShape)?.[2] ?? Spline;
  const centre = () => {
    const el = document.querySelector(".sd-flow")?.getBoundingClientRect();
    return screenToFlowPosition({
      x: (el?.left ?? 0) + (el?.width ?? 800) / 2,
      y: (el?.top ?? 0) + (el?.height ?? 600) / 2,
    });
  };
  const add = (kind: ComponentKind) => {
    const p = centre();
    const c = componentSchema.parse({
      id: newId(),
      label: `New ${kindMeta[kind].label.toLowerCase()}`,
      kind,
      x: Math.round(p.x - 92),
      y: Math.round(p.y - 40),
      layer: view === "current" ? "current" : "target",
    });
    onChange({ ...doc, components: [...doc.components, c] });
    onSelect({ type: "component", id: c.id });
    setPalette(false);
  };
  const addZone = () => {
    const p = centre();
    const id = newId();
    onChange({
      ...doc,
      zones: [
        ...doc.zones,
        {
          id,
          label: "Boundary",
          x: Math.round(p.x - 160),
          y: Math.round(p.y - 110),
          width: 320,
          height: 220,
          color: "slate",
          layer: "both",
        },
      ],
    });
    onSelect({ type: "zone", id });
  };
  const addNote = () => {
    const p = centre();
    const n = noteSchema.parse({
      id: newId(),
      x: Math.round(p.x - 120),
      y: Math.round(p.y - 40),
      title: "New note",
      tone: "info",
      layer: view === "current" ? "current" : "target",
    });
    onChange({ ...doc, notes: [...doc.notes, n] });
    onSelect({ type: "note", id: n.id });
  };
  return (
    <>
      <div
        className="sd-float sd-tools"
        role="toolbar"
        aria-label="Canvas tools"
        aria-orientation="vertical"
      >
        <button
          type="button"
          title="Select and move"
          aria-label="Select"
          data-on
        >
          <MousePointer2 />
        </button>
        <button
          type="button"
          title="Add component"
          aria-label="Add component"
          aria-expanded={palette}
          onClick={() => {
            setPalette((o) => !o);
            setLines(false);
          }}
        >
          <SquarePlus />
        </button>
        <button
          type="button"
          title="Add boundary (trust zone, network, cloud account)"
          aria-label="Add boundary"
          onClick={addZone}
        >
          <SquareDashed />
        </button>
        <button
          type="button"
          title="Add note (limitation, assumption, decision)"
          aria-label="Add note"
          onClick={addNote}
        >
          <StickyNote />
        </button>
        <button
          type="button"
          title="Line shape and tidy lines"
          aria-label="Lines"
          aria-expanded={lines}
          onClick={() => {
            setLines((o) => !o);
            setPalette(false);
          }}
        >
          <ShapeIcon />
        </button>
        <hr />
        <button
          type="button"
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => void zoomIn({ duration: 150 })}
        >
          <ZoomIn />
        </button>
        <ZoomField
          zoom={zoom}
          onZoom={(z) => void zoomTo(z, { duration: 150 })}
        />
        <button
          type="button"
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => void zoomOut({ duration: 150 })}
        >
          <ZoomOut />
        </button>
        <button
          type="button"
          title="Fit to screen"
          aria-label="Fit to screen"
          onClick={onFit}
        >
          <Maximize />
        </button>
        <button
          type="button"
          title={motion ? "Pause flow animation" : "Animate flows"}
          aria-label="Animate flows"
          aria-pressed={motion}
          onClick={() => setMotion(!motion)}
        >
          {motion ? <Pause /> : <Play />}
        </button>
        <button
          type="button"
          title={doc.legend ? "Hide legend" : "Show legend"}
          aria-label="Legend"
          aria-pressed={doc.legend}
          onClick={() => onChange({ ...doc, legend: !doc.legend })}
        >
          <ListChecks />
        </button>
      </div>
      {lines ? (
        <div className="sd-float sd-palette" role="menu" aria-label="Lines">
          <p>Default shape for this diagram</p>
          {shapes.map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              role="menuitemradio"
              aria-checked={doc.lineShape === k}
              onClick={() => {
                onChange({ ...doc, lineShape: k });
                setLines(false);
              }}
            >
              <span className="sd-node-icon">
                <Icon aria-hidden="true" />
              </span>
              {label}
            </button>
          ))}
          <hr />
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={doc.spreadEnds}
            title="Lines that meet the same side of a box spread out along it; off joins them at the middle"
            onClick={() => onChange({ ...doc, spreadEnds: !doc.spreadEnds })}
          >
            <span className="sd-node-icon">
              {doc.spreadEnds ? (
                <AlignHorizontalSpaceAround aria-hidden="true" />
              ) : (
                <Merge aria-hidden="true" />
              )}
            </span>
            Spread line ends
            <span className="sd-menu-state">
              {doc.spreadEnds ? "On" : "Off"}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            title="Clear every manual side, path and label position"
            onClick={() => {
              onChange({
                ...doc,
                flows: doc.flows.map((f) => ({
                  ...f,
                  shape: null,
                  fromSide: null,
                  toSide: null,
                  bendX: 0,
                  bendY: 0,
                  labelAt: 0.5,
                  joinEnds: false,
                })),
              });
              setLines(false);
            }}
          >
            <span className="sd-node-icon">
              <Eraser aria-hidden="true" />
            </span>
            Tidy all lines
          </button>
        </div>
      ) : null}
      {palette ? (
        <div
          className="sd-float sd-palette"
          role="menu"
          aria-label="Component types"
        >
          <p>Click to add, or drag onto the canvas</p>
          {componentKinds.map((k) => {
            const Icon = kindMeta[k].icon;
            return (
              <button
                key={k}
                type="button"
                role="menuitem"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-design-kind", k);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onDragEnd={() => setPalette(false)}
                onClick={() => add(k)}
              >
                <span className="sd-node-icon">
                  <Icon aria-hidden="true" />
                </span>
                {kindMeta[k].label}
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

/** Type an exact zoom: Enter applies, Escape cancels, arrows step by 10%. */
function ZoomField({
  zoom,
  onZoom,
}: {
  zoom: number;
  onZoom: (zoom: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const pct = Math.round(zoom * 100);
  const apply = (raw: string) => {
    const n = Number.parseFloat(raw.replace("%", ""));
    setDraft(null);
    if (Number.isFinite(n))
      onZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, n)) / 100);
  };
  return (
    <input
      className="sd-zoom"
      inputMode="numeric"
      aria-label="Zoom percentage"
      title={`Type a zoom from ${ZOOM_MIN}% to ${ZOOM_MAX}% and press Enter`}
      value={draft ?? `${pct}%`}
      onFocus={(e) => {
        setDraft(String(pct));
        requestAnimationFrame(() => e.target.select());
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={(e) => apply(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") {
          setDraft(null);
          requestAnimationFrame(() => e.currentTarget?.blur());
        } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const base = Number.parseFloat(draft ?? String(pct)) || pct;
          const next = Math.min(
            ZOOM_MAX,
            Math.max(ZOOM_MIN, base + (e.key === "ArrowUp" ? 10 : -10)),
          );
          setDraft(String(next));
          onZoom(next / 100);
        }
      }}
    />
  );
}

function Ledger({
  result: r,
  view,
  doc,
  onRate,
}: {
  result: ReturnType<typeof combinationResult>;
  view: View;
  doc: CanvasContent;
  onRate?: (rate: number) => void;
}) {
  if (view === "current") {
    const run = doc.components.reduce(
      (s, c) => s + ((c.layer !== "target" && c.current?.annualCost) || 0),
      0,
    );
    return (
      <div className="sd-float sd-ledger" aria-label="Current state summary">
        <div>
          <small>Current run-rate</small>
          <b className="tabular">{money(run)} / yr</b>
        </div>
        <div>
          <small>Ops workforce</small>
          <b className="tabular">{r.currentOpsFte.toFixed(1)} FTE</b>
        </div>
        <div>
          <small>Components today</small>
          <b className="tabular">
            {doc.components.filter((c) => c.layer !== "target").length}
          </b>
        </div>
      </div>
    );
  }
  const replaced = r.estate.filter((e) => e.status === "replaced").length;
  const eliminated = r.estate.filter((e) => e.status === "eliminated").length;
  const fteDelta = Math.round((r.opsFte - r.currentOpsFte) * 10) / 10;
  return (
    <div
      className="sd-float sd-ledger"
      aria-label="Selected combination totals"
      aria-live="polite"
    >
      <div title="Licences, one-time and services, with incumbents running in parallel">
        <small>Year-one cost</small>
        <b className="tabular">{money(r.yearOne)}</b>
      </div>
      <div title="New recurring minus displaced recurring">
        <small>Net run-rate change</small>
        <b className="tabular" data-tone={r.netAnnual > 0 ? "up" : "down"}>
          {signedMoney(r.netAnnual)}
        </b>
      </div>
      <div title="Buy + implement + team deploy time + 3 years running (incl. hours saved or added) − 2 years displaced">
        <small>3-year net cost</small>
        <b className="tabular">{money(r.threeYear)}</b>
      </div>
      {r.deployHours || r.hoursPerMonth ? (
        <>
          <span className="sd-ledger-rule" />
          <div title="Your team's hours to deploy the selected options">
            <small>Deployment effort</small>
            <b className="tabular">{r.deployHours.toLocaleString()} h</b>
            <i className="sd-ledger-sub">
              ≈ {money(r.deployCost)} at{" "}
              <RateField rate={doc.hourlyRate} onRate={onRate} />
            </i>
          </div>
          <div title="Ongoing hours a month compared with today">
            <small>Ongoing hours</small>
            <b
              className="tabular"
              data-tone={
                r.hoursPerMonth > 0
                  ? "up"
                  : r.hoursPerMonth < 0
                    ? "down"
                    : undefined
              }
            >
              {r.hoursPerMonth > 0 ? "+" : r.hoursPerMonth < 0 ? "−" : ""}
              {Math.abs(r.hoursPerMonth).toLocaleString()} h/mo
            </b>
            <i className="sd-ledger-sub">
              {money(Math.abs(r.hoursPerMonth * 12 * doc.hourlyRate))} a year
            </i>
          </div>
          <div title="Months for saved hours and lower running costs to repay implementation, licences and deploy time">
            <small>Payback</small>
            <b className="tabular">
              {r.paybackMonths == null ? "—" : `${r.paybackMonths} mo`}
            </b>
            <i className="sd-ledger-sub">
              {r.paybackMonths == null ? "no savings yet" : "from savings"}
            </i>
          </div>
        </>
      ) : null}
      <span className="sd-ledger-rule" />
      <div title="Longest chain of effort along primary flows">
        <small>Delivery</small>
        <b className="tabular">~{r.weeks} wks</b>
      </div>
      <div>
        <small>Ops workforce</small>
        <b className="tabular">
          {r.opsFte.toFixed(1)} FTE{" "}
          <i data-tone={fteDelta > 0 ? "up" : "down"}>
            {fteDelta > 0 ? "+" : ""}
            {fteDelta.toFixed(1)}
          </i>
        </b>
      </div>
      <span className="sd-ledger-rule" />
      <span className="sd-ledger-chips">
        {replaced ? (
          <span className="sd-chip" data-tone="caution">
            {replaced} replaced
          </span>
        ) : null}
        {eliminated ? (
          <span className="sd-chip" data-tone="critical">
            {eliminated} eliminated
          </span>
        ) : null}
        {r.conflicts.length ? (
          <span className="sd-chip" data-tone="critical">
            {r.conflicts.length} conflict{r.conflicts.length === 1 ? "" : "s"}
          </span>
        ) : null}
        {r.unestimated.length ? (
          <span className="sd-chip" data-tone="caution">
            {r.unestimated.length} not estimated
          </span>
        ) : null}
        {!replaced &&
        !eliminated &&
        !r.conflicts.length &&
        !r.unestimated.length ? (
          <span className="sd-chip">No changes to existing tools</span>
        ) : null}
      </span>
    </div>
  );
}

function EmptyState({
  canEdit,
  onCreate,
}: {
  canEdit: boolean;
  onCreate: (example: boolean) => void;
}) {
  return (
    <div className="sd-hero">
      <span className="sd-hero-mark">
        <Workflow aria-hidden="true" />
      </span>
      <h1>Design solutions before they become plans</h1>
      <p>
        Notebooks hold canvases and pages for architectures, research and
        requirements. Give each component several products, compare combinations
        by cost, effort and staffing, and ask the copilot to challenge the
        design. Nothing here touches budget, roadmap or capacity until you
        promote it.
      </p>
      {canEdit ? (
        <div className="flex gap-2">
          <Button onClick={() => onCreate(true)}>
            <Sparkles />
            Start from an example
          </Button>
          <Button variant="outline" onClick={() => onCreate(false)}>
            <Plus />
            Blank notebook
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground">
          You have read access. An editor can create the first notebook.
        </p>
      )}
    </div>
  );
}

/** The diagram's blended hourly rate, editable in place when allowed. */
function RateField({
  rate,
  onRate,
}: {
  rate: number;
  onRate?: (rate: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  if (!onRate) return <>${rate}/h</>;
  const apply = () => {
    const v = Number((text ?? "").replace(/[^\d.]/g, ""));
    if (text != null && Number.isFinite(v) && v > 0 && v <= 2000) onRate(v);
    setText(null);
  };
  return text == null ? (
    <button
      type="button"
      className="sd-rate"
      title="Blended hourly rate for your team; click to change"
      onClick={() => setText(String(rate))}
    >
      ${rate}/h
    </button>
  ) : (
    <input
      className="sd-rate"
      aria-label="Hourly rate in dollars"
      autoFocus
      inputMode="decimal"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={apply}
      onKeyDown={(e) => {
        if (e.key === "Enter") apply();
        if (e.key === "Escape") setText(null);
      }}
    />
  );
}
