import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canvasSchema,
  emptyCanvas,
  emptyDoc,
  type CanvasContent,
  type DocContent,
} from "../../src/lib/domain/solution-design";
import {
  bookSections,
  diagramVersions,
  pickEverywhere,
  startingPicks,
  TEXT,
  versionNames,
} from "../../src/components/design/book-versions";

const options = [
  { id: "x", name: "X" },
  { id: "y", name: "Y" },
];
const combinations = [
  { id: "a", name: "Owned only", picks: { c: "x" } },
  { id: "b", name: "Blend", picks: { c: "y" } },
];
const canvas = (component: object, rest: object = {}) =>
  canvasSchema.parse({
    components: [{ id: "c", label: "SIEM", x: 0, y: 0, ...component }],
    ...rest,
  });
const choice = canvas({ options }, { combinations, activeCombination: "b" });

test("a diagram offers today plus every product combination", () => {
  assert.deepEqual(
    diagramVersions(choice).map((v) => v.label),
    ["Current state", "Owned only", "Blend"],
  );
});

test("states and combinations that would draw the same picture are one version", () => {
  assert.deepEqual(
    diagramVersions(canvas({}, { combinations })).map((v) => v.label),
    ["Target state"],
  );
  assert.deepEqual(
    diagramVersions(canvas({ layer: "current" })).map((v) => v.label),
    ["Current state"],
  );
  assert.deepEqual(diagramVersions(emptyCanvas()), []);
});

const page = (id: string, title: string, kind: string) => ({
  id,
  title,
  kind,
  updatedAt: "",
});
const sections = bookSections(
  {
    id: "n",
    title: "Notebook",
    color: "teal",
    sections: [
      {
        id: "s1",
        title: "Architecture",
        color: "teal",
        pages: [
          page("ref", "Reference", "canvas"),
          page("now", "Current state", "canvas"),
          page("one", "Flows", "canvas"),
          page("doc", "Overview", "doc"),
          page("empty", "Untitled canvas", "canvas"),
        ],
      },
      {
        id: "s2",
        title: "Archive: v1",
        color: "slate",
        pages: [page("old", "Reference (v1)", "canvas")],
      },
    ],
  },
  new Map<string, CanvasContent | DocContent>([
    ["ref", choice],
    ["now", choice],
    ["one", canvas({})],
    ["doc", emptyDoc()],
    ["empty", emptyCanvas()],
    ["old", choice],
  ]),
);

test("a book starts with the version each page opens on, without archives", () => {
  assert.deepEqual(startingPicks(sections), {
    ref: ["target:b"],
    now: ["current"],
    one: ["target"],
    doc: [TEXT],
    empty: [],
    old: [],
  });
});

test("one version can be applied to every diagram in the book", () => {
  const start = startingPicks(sections);
  assert.deepEqual(versionNames(sections), [
    "Current state",
    "Owned only",
    "Blend",
  ]);
  const owned = pickEverywhere(sections, start, { label: "Owned only" });
  assert.deepEqual(owned.ref, ["target:a"]);
  assert.deepEqual(owned.now, ["target:a"]);
  assert.deepEqual(owned.one, ["target"], "keeps its only version");
  assert.deepEqual(owned.doc, [TEXT]);
  assert.deepEqual(owned.old, [], "pages left out stay out");
  assert.equal(pickEverywhere(sections, start, "all").ref.length, 3);
  assert.deepEqual(pickEverywhere(sections, owned, "shown"), start);
});
