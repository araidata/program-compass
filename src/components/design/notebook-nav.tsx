"use client";
import { createElement, useEffect, useMemo, useRef, useState } from "react";
import {
  AppWindow,
  Atom,
  BookOpen,
  Bot,
  Check,
  ChevronsUpDown,
  Cloud,
  Cpu,
  Crosshair,
  Ellipsis,
  Factory,
  Fingerprint,
  LayoutTemplate,
  LockKeyhole,
  Mail,
  MapPin,
  Network,
  PanelLeftClose,
  Pencil,
  Plus,
  Printer,
  Radar,
  Search,
  ShieldCheck,
  Smartphone,
  TabletSmartphone,
  Trash2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { DesignTree } from "@/lib/server/solution-design";

type Notebook = DesignTree[number];

/** A topic icon for a notebook, inferred from its title so no stored field is needed. */
const TOPICS: [RegExp, LucideIcon][] = [
  [/\bbyod\b|personally owned/i, TabletSmartphone],
  [/mobile device|iphone/i, Smartphone],
  [/\baws\b|azure|cloud security/i, Cloud],
  [/quantum|cryptograph/i, Atom],
  [/scada|industrial|ics\b/i, Factory],
  [/\biot\b|\bot\b|operational tech/i, Cpu],
  [/exposure|attack surface|vulnerabilit/i, Crosshair],
  [/\bpatch/i, Wrench],
  [/identity|privileged|\biam\b/i, Fingerprint],
  [/zero trust|network security/i, Network],
  [/e-?mail|collaboration|phish/i, Mail],
  [/\bsaas\b/i, AppWindow],
  [/cjis|segmentation/i, LockKeyhole],
  [/security operations|ai defen[cs]e/i, ShieldCheck],
  [/\bai\b|machine learning|llm/i, Bot],
  [/\bsoc\b|siem|detection/i, Radar],
];
export function notebookIcon(title: string): LucideIcon {
  return TOPICS.find(([re]) => re.test(title))?.[1] ?? BookOpen;
}

/** Architecture pages titled "Option 2 — Cortex XSIAM" show as a numbered badge. */
export function pageBadge(title: string, kind: string) {
  if (kind !== "canvas") return null;
  const opt = /^option\s+(\d+)\s*[—–:-]+\s*(.+)$/i.exec(title.trim());
  if (opt)
    return { mark: opt[1], name: opt[2], meta: `Option ${opt[1]}` } as const;
  if (/^current\s+state\b/i.test(title.trim()))
    return { mark: MapPin, name: title, meta: "Baseline" } as const;
  return null;
}

function TopicIcon({ title }: { title: string }) {
  return createElement(notebookIcon(title), { "aria-hidden": true });
}

const pageCount = (n: Notebook) =>
  n.sections.reduce((sum, s) => sum + s.pages.length, 0);

export function NotebookSwitcher({
  tree,
  notebook,
  canEdit,
  onPick,
  onCreate,
  onRename,
  onDelete,
  onPrint,
  onCollapse,
}: {
  tree: DesignTree;
  notebook: Notebook | undefined;
  canEdit: boolean;
  onPick: (id: string) => void;
  onCreate: (example: boolean) => void;
  onRename: (title: string) => void;
  onDelete: () => void;
  onPrint: () => void;
  onCollapse: () => void;
}) {
  const [open, setOpen] = useState<"list" | "options" | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? tree.filter((n) => n.title.toLowerCase().includes(q)) : tree;
  }, [tree, query]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const openList = () => {
    setQuery("");
    setActive(
      Math.max(
        0,
        tree.findIndex((n) => n.id === notebook?.id),
      ),
    );
    setOpen((o) => (o === "list" ? null : "list"));
  };
  const pick = (id: string) => {
    setOpen(null);
    if (id !== notebook?.id) onPick(id);
  };

  return (
    <div className="sd-nb-switch" ref={root}>
      <button
        type="button"
        className="sd-nb-current"
        onClick={openList}
        aria-expanded={open === "list"}
        aria-haspopup="listbox"
        title={notebook?.title}
      >
        <span className="sd-nb-tile" data-on>
          <TopicIcon title={notebook?.title ?? ""} />
        </span>
        <b className="min-w-0 flex-1 truncate text-left">
          {notebook?.title ?? "No notebooks yet"}
        </b>
        <ChevronsUpDown className="sd-nb-chev" aria-hidden="true" />
      </button>
      {notebook ? (
        <button
          type="button"
          className="sd-icon-btn"
          title="Notebook options"
          aria-label="Notebook options"
          aria-expanded={open === "options"}
          onClick={() => setOpen((o) => (o === "options" ? null : "options"))}
        >
          <Ellipsis />
        </button>
      ) : null}
      <button
        type="button"
        className="sd-icon-btn"
        title="Collapse notebook ( [ )"
        aria-label="Collapse notebook"
        onClick={onCollapse}
      >
        <PanelLeftClose />
      </button>

      {open === "list" ? (
        <div className="sd-nb-pop">
          <label className="sd-nb-search">
            <Search aria-hidden="true" />
            <input
              autoFocus
              role="combobox"
              aria-expanded="true"
              value={query}
              placeholder="Find a notebook"
              aria-label="Find a notebook"
              aria-controls="sd-nb-list"
              aria-activedescendant={
                shown[active] ? `sd-nb-${shown[active].id}` : undefined
              }
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, shown.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === "Enter" && shown[active]) {
                  pick(shown[active].id);
                }
              }}
            />
          </label>
          <div className="sd-nb-label">
            <span>Notebooks</span>
            <span>{shown.length}</span>
          </div>
          <div className="sd-nb-list" id="sd-nb-list" role="listbox">
            {shown.map((n, i) => {
              const on = n.id === notebook?.id;
              return (
                <div
                  key={n.id}
                  id={`sd-nb-${n.id}`}
                  role="option"
                  aria-selected={on}
                  className="sd-nb-row"
                  data-active={i === active || undefined}
                  data-on={on || undefined}
                  title={n.title}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => pick(n.id)}
                >
                  <span className="sd-nb-tile" data-on={on || undefined}>
                    <TopicIcon title={n.title} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{n.title}</span>
                  <span className="sd-nb-count" title="Pages">
                    {pageCount(n)}
                  </span>
                  <Check
                    className="sd-nb-check"
                    aria-hidden="true"
                    style={{ visibility: on ? "visible" : "hidden" }}
                  />
                </div>
              );
            })}
            {!shown.length ? (
              <p className="sd-nb-none">No notebooks match</p>
            ) : null}
          </div>
          {canEdit ? (
            <div className="sd-nb-foot">
              <button
                type="button"
                onClick={() => {
                  setOpen(null);
                  onCreate(false);
                }}
              >
                <Plus aria-hidden="true" />
                New notebook
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(null);
                  onCreate(true);
                }}
              >
                <LayoutTemplate aria-hidden="true" />
                From example
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {open === "options" && notebook ? (
        <div className="sd-nb-pop sd-nb-options" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(null);
              onPrint();
            }}
          >
            <Printer aria-hidden="true" />
            Print as a book…
          </button>
          {canEdit ? (
            <>
              <hr />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(null);
                  const t = window.prompt("Notebook name", notebook.title);
                  if (t?.trim() && t.trim() !== notebook.title)
                    onRename(t.trim());
                }}
              >
                <Pencil aria-hidden="true" />
                Rename
              </button>
              <hr />
              <button
                type="button"
                role="menuitem"
                className="text-critical"
                onClick={() => {
                  setOpen(null);
                  onDelete();
                }}
              >
                <Trash2 aria-hidden="true" />
                Delete notebook
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
