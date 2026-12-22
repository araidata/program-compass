/** Which pages, and which versions of each diagram, go into a printed book. */
import {
  inLayer,
  type CanvasContent,
  type DocContent,
} from "@/lib/domain/solution-design";
import type { DesignTree } from "@/lib/server/solution-design";

type State = "current" | "target";
export type DiagramVersion = {
  key: string;
  view: State;
  combinationId: string | null;
  label: string;
};
export type BookPage = {
  id: string;
  title: string;
  /** The version the page opens on; null for text and empty diagrams. */
  shown: string | null;
  versions: DiagramVersion[];
} & (
  | { kind: "canvas"; content: CanvasContent }
  | { kind: "doc"; content: DocContent }
);
export type BookSection = { id: string; title: string; pages: BookPage[] };
export type PageContents = ReadonlyMap<string, CanvasContent | DocContent>;

/** The state a diagram opens on. */
export const openingView = (title: string): State =>
  /current/i.test(title) ? "current" : "target";

/** Every different picture one diagram can show, in the order the page lists them. */
export function diagramVersions(doc: CanvasContent): DiagramVersion[] {
  const drawn = (view: State) =>
    [...doc.components, ...doc.zones, ...doc.notes].some((x) =>
      inLayer(x.layer, view),
    );
  const out: DiagramVersion[] = [];
  const target = drawn("target");
  // Without anything specific to today, "current" would repeat the target.
  const differs =
    !target ||
    [...doc.components, ...doc.zones, ...doc.flows, ...doc.notes].some(
      (x) => x.layer !== "both",
    ) ||
    doc.components.some((c) => c.current || c.options.length);
  if (drawn("current") && differs)
    out.push({
      key: "current",
      view: "current",
      combinationId: null,
      label: "Current state",
    });
  if (!target) return out;
  const choices = doc.components.some(
    (c) => c.options.length > 1 && inLayer(c.layer, "target"),
  );
  if (choices && doc.combinations.length > 1)
    for (const c of doc.combinations)
      out.push({
        key: `target:${c.id}`,
        view: "target",
        combinationId: c.id,
        label: c.name,
      });
  else
    out.push({
      key: "target",
      view: "target",
      combinationId: doc.activeCombination ?? doc.combinations[0]?.id ?? null,
      label: "Target state",
    });
  return out;
}

export function bookSections(
  notebook: DesignTree[number],
  contents: PageContents,
): BookSection[] {
  return notebook.sections.flatMap((s) => {
    const pages = s.pages.flatMap((p): BookPage[] => {
      const content = contents.get(p.id);
      if (!content) return [];
      const base = { id: p.id, title: p.title };
      if (p.kind !== "canvas")
        return [
          {
            ...base,
            kind: "doc",
            content: content as DocContent,
            shown: null,
            versions: [],
          },
        ];
      const doc = content as CanvasContent;
      const versions = diagramVersions(doc);
      const view = openingView(p.title);
      const active = doc.activeCombination ?? doc.combinations[0]?.id ?? null;
      const shown =
        versions.find(
          (v) =>
            v.view === view &&
            (view === "current" || v.combinationId === active),
        ) ??
        versions.find((v) => v.view === view) ??
        versions[0];
      return [
        {
          ...base,
          kind: "canvas",
          content: doc,
          shown: shown?.key ?? null,
          versions,
        },
      ];
    });
    return pages.length ? [{ id: s.id, title: s.title, pages }] : [];
  });
}

/** Chosen versions by page; text pages use the single key "text". */
export type BookPicks = Readonly<Record<string, readonly string[]>>;
export const TEXT = "text";

/** Ticking a page brings in the version it opens on. */
export const defaultPick = (p: BookPage): readonly string[] =>
  p.kind === "doc" ? [TEXT] : p.shown ? [p.shown] : [];

/** Everything except archived sections, one version of each diagram. */
export const startingPicks = (sections: readonly BookSection[]): BookPicks =>
  Object.fromEntries(
    sections.flatMap((s) =>
      s.pages.map((p) => [
        p.id,
        /^archived?\b/i.test(s.title.trim()) ? [] : defaultPick(p),
      ]),
    ),
  );

/** Version names used across the notebook, for choosing one everywhere. */
export const versionNames = (sections: readonly BookSection[]) => [
  ...new Set(
    sections.flatMap((s) =>
      s.pages.flatMap((p) =>
        p.versions.length > 1 ? p.versions.map((v) => v.label) : [],
      ),
    ),
  ),
];

/**
 * Uses one version (or all) for every diagram already in the book. A diagram
 * without that version keeps the one it opens on.
 */
export function pickEverywhere(
  sections: readonly BookSection[],
  picks: BookPicks,
  which: "shown" | "all" | { label: string },
): BookPicks {
  const next = { ...picks };
  for (const p of sections.flatMap((s) => s.pages)) {
    if (p.kind !== "canvas" || !next[p.id]?.length) continue;
    if (which === "all") next[p.id] = p.versions.map((v) => v.key);
    else {
      const named =
        which === "shown"
          ? undefined
          : p.versions.find((v) => v.label === which.label);
      next[p.id] = named ? [named.key] : defaultPick(p);
    }
  }
  return next;
}
