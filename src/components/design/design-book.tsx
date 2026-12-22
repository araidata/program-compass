/**
 * Prints a notebook as one book: cover, contents, then every chosen diagram
 * version and text page, numbered, on one paper size. Diagrams are drawn
 * off-screen by the real canvas and copied by the diagram export; text is laid
 * out in two columns here, because page numbers must be known before printing.
 * Runs entirely in the browser: nothing is uploaded or stored.
 */
import { createRoot } from "react-dom/client";
import { ReactFlowProvider } from "@xyflow/react";
import { getSchema } from "@tiptap/react";
import { DOMSerializer, Node as DocNode } from "@tiptap/pm/model";
import {
  combinationResult,
  inLayer,
  type CanvasContent,
  type DocContent,
  type TechRef,
} from "@/lib/domain/solution-design";
import type {
  BookPage,
  BookPicks,
  BookSection,
  DiagramVersion,
} from "./book-versions";
import { DesignCanvas } from "./design-canvas";
import {
  blankSheet,
  buildSheet,
  el,
  exportFileName,
  PAPER_IN,
  printedOn,
  printSheets,
  PX,
  sheetHost,
  sizeSheet,
  type Marking,
  type Paper,
  type Size,
} from "./design-export";
import { docExtensions } from "./doc-extensions";

export type BookPaper = Exclude<Paper, "fit">;
type Book = {
  title: string;
  marking: Marking;
  paper: BookPaper;
  sections: readonly BookSection[];
  picks: BookPicks;
  techs: ReadonlyMap<string, TechRef>;
};

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const noop = () => {};

/** Draws one version off-screen and waits until its boxes and lines settle. */
async function drawDiagram(
  title: string,
  doc: CanvasContent,
  version: DiagramVersion,
  techs: ReadonlyMap<string, TechRef>,
) {
  const stage = el("div", "sd-book-stage");
  stage.setAttribute("aria-hidden", "true");
  stage.inert = true;
  document.body.append(stage);
  const root = createRoot(stage);
  const close = () => {
    root.unmount();
    stage.remove();
  };
  root.render(
    <ReactFlowProvider>
      <DesignCanvas
        doc={doc}
        onChange={noop}
        view={version.view}
        combinationId={version.combinationId}
        result={combinationResult(doc, version.combinationId, techs)}
        selection={null}
        onSelect={noop}
        techs={techs}
        preview={null}
        canEdit={false}
        fitSignal={0}
      />
    </ReactFlowProvider>,
  );
  const shown = <T extends { layer: CanvasContent["zones"][number]["layer"] }>(
    list: T[],
  ) => list.filter((x) => inLayer(x.layer, version.view));
  const parts = shown(doc.components);
  const ids = new Set(parts.map((c) => c.id));
  const boxes =
    parts.length + shown(doc.zones).length + shown(doc.notes).length;
  const lines = shown(doc.flows).filter(
    (f) => ids.has(f.from) && ids.has(f.to),
  ).length;
  let last = "";
  let same = 0;
  for (const end = Date.now() + 15_000; Date.now() < end; await pause(40)) {
    const nodes = [...stage.querySelectorAll<HTMLElement>(".react-flow__node")];
    const ready =
      nodes.length === boxes &&
      nodes.every((n) => n.style.visibility !== "hidden") &&
      stage.querySelectorAll(".sd-edge").length === lines;
    const now = ready
      ? (stage.querySelector(".react-flow__viewport")?.innerHTML ?? "")
      : "";
    same = now && now === last ? same + 1 : 0;
    last = now;
    if (same >= 2) return { stage, close };
  }
  close();
  throw new Error(`“${title}” (${version.label}) could not be drawn.`);
}

function docBlocks(doc: DocContent): HTMLElement[] {
  const schema = getSchema(docExtensions);
  const holder = el("div");
  holder.append(
    DOMSerializer.fromSchema(schema).serializeFragment(
      DocNode.fromJSON(schema, doc).content,
    ),
  );
  // Explicit numbers survive a list being split across columns.
  for (const list of holder.querySelectorAll("ol"))
    [...list.children].forEach((li, i) => {
      (li as HTMLLIElement).value = list.start + i;
    });
  return [...holder.children] as HTMLElement[];
}

const bottomOf = (n: Element | Range) => n.getBoundingClientRect().bottom;
const isHeading = (n: Element | null) => !!n && /^H[1-6]$/.test(n.tagName);

/**
 * Cuts `block` where it passes `limit` and returns what is left over, or null
 * when no part of it should stay. Short paragraphs move whole unless `force`.
 */
function cut(block: HTMLElement, limit: number, force: boolean) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let text: Text | null = null;
  while (walker.nextNode()) {
    const t = walker.currentNode as Text;
    range.selectNodeContents(t);
    if (t.data.trim() && bottomOf(range) > limit) {
      text = t;
      break;
    }
  }
  if (!text) return null;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    range.setStart(text, 0);
    range.setEnd(text, mid);
    if (bottomOf(range) <= limit) low = mid;
    else high = mid - 1;
  }
  const fits = text.data.slice(0, low);
  const at = /\s\S*$/.exec(fits);
  // One word longer than a whole column has to break somewhere.
  const offset = at ? at.index + 1 : force ? low : 0;

  const para =
    text.parentElement!.closest<HTMLElement>("p, pre, h1, h2, h3, h4") ?? block;
  const small = para.tagName !== "PRE" && para.offsetHeight < 130;
  range.selectNodeContents(block);
  if ((small && !force) || (!offset && text === firstText(para))) {
    // Move the whole paragraph, along with the bullet or tick box it starts.
    let start: Node = para;
    while (start !== block) {
      const parent: Node = start.parentNode!;
      range.setStart(parent, 0);
      range.setEndBefore(start);
      if (range.toString().trim()) break;
      start = parent;
    }
    if (start === block) return force && offset ? split(text, offset) : null;
    return split(start, null);
  }
  return split(text, offset);

  function split(node: Node, inside: number | null) {
    const rest = document.createRange();
    if (inside == null) rest.setStartBefore(node);
    else rest.setStart(node, inside);
    // Items already begun keep one bullet: their remainder shows none.
    let begun = 0;
    for (
      let n: Node | null = rest.startContainer;
      n && n !== block;
      n = n.parentNode
    )
      if (n.nodeName === "LI") begun++;
    rest.setEnd(block, block.childNodes.length);
    const left = block.cloneNode(false) as HTMLElement;
    left.append(rest.extractContents());
    [...left.querySelectorAll("li")]
      .slice(0, begun)
      .forEach((li) => (li.dataset.continued = ""));
    return left;
  }
}
function firstText(n: Node) {
  const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  while (walker.nextNode())
    if ((walker.currentNode as Text).data.trim()) return walker.currentNode;
  return null;
}

/** Pours blocks into columns, asking for another whenever one is full. */
export function pour(blocks: HTMLElement[], nextColumn: () => HTMLElement) {
  const queue = [...blocks];
  let column = nextColumn();
  while (queue.length) {
    const block = queue.shift()!;
    column.append(block);
    // One spare line covers small differences between screen and print.
    const spare = parseFloat(getComputedStyle(column).fontSize) * 1.5;
    const limit = bottomOf(column) - spare;
    if (bottomOf(block) <= limit) continue;
    const alone = column.childElementCount === 1;
    const rest = cut(block, limit, alone);
    if (!rest && alone) continue; // Nothing here can be divided.
    const carry: HTMLElement[] = [];
    if (rest) carry.push(rest);
    else {
      block.remove();
      carry.push(block);
      // A heading never ends a column without its text.
      while (
        column.childElementCount > 1 &&
        isHeading(column.lastElementChild)
      ) {
        const h = column.lastElementChild as HTMLElement;
        h.remove();
        carry.unshift(h);
      }
    }
    queue.unshift(...carry);
    column = nextColumn();
  }
}

/** Builds every page and opens the print window. Rejects if `signal` aborts. */
export async function printBook(
  book: Book,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
) {
  await document.fonts.ready;
  const [short, long] = PAPER_IN[book.paper];
  const size: Size = { w: long * PX, h: short * PX };
  const host = sheetHost();
  host.dataset.book = "";
  try {
    const textPage = (title: string, subtitle: string, continued: boolean) => {
      const sheet = blankSheet();
      sizeSheet(sheet, size, book.paper);
      const head = el("header");
      head.append(
        el("h1", "", title),
        el("p", "", continued ? `${subtitle} · continued` : subtitle),
      );
      const columns = el("div", "sd-book-columns");
      columns.append(
        el("div", "sd-prose sd-book-column"),
        el("div", "sd-prose sd-book-column"),
      );
      const foot = el("footer");
      if (book.marking) foot.append(el("strong", "", book.marking));
      foot.append(el("span", "", printedOn()));
      sheet.append(head, columns, foot);
      return sheet;
    };
    const textPages = (
      title: string,
      subtitle: string,
      blocks: HTMLElement[],
    ) => {
      const made: HTMLElement[] = [];
      let free: HTMLElement[] = [];
      pour(blocks, () => {
        if (!free.length) {
          const sheet = textPage(title, subtitle, made.length > 0);
          host.append(sheet);
          made.push(sheet);
          free = [...sheet.querySelectorAll<HTMLElement>(".sd-book-column")];
        }
        return free.shift()!;
      });
      return made;
    };

    const jobs: {
      section: BookSection;
      page: BookPage;
      version: DiagramVersion | null;
    }[] = [];
    for (const section of book.sections)
      for (const page of section.pages) {
        const keys = book.picks[page.id] ?? [];
        if (page.kind === "doc") {
          if (keys.length) jobs.push({ section, page, version: null });
        } else
          for (const version of page.versions)
            if (keys.includes(version.key))
              jobs.push({ section, page, version });
      }

    // Contents rows are laid out first; their page numbers are filled in last.
    const rows: HTMLElement[] = [];
    const numbers: HTMLElement[] = [];
    let lastSection = "";
    for (const [i, { section, page, version }] of jobs.entries()) {
      if (section.id !== lastSection) rows.push(el("h2", "", section.title));
      lastSection = section.id;
      const row = el("a", "sd-book-row") as HTMLAnchorElement;
      row.href = `#sd-book-${i}`;
      const name = el("span", "", page.title);
      if (version && page.versions.length > 1)
        name.append(el("small", "", version.label));
      const number = el("b", "", "000");
      numbers.push(number);
      row.append(name, el("i"), number);
      rows.push(row);
    }

    const cover = blankSheet();
    cover.classList.add("sd-book-cover");
    sizeSheet(cover, size, book.paper);
    const diagrams = jobs.filter((j) => j.version).length;
    const texts = jobs.length - diagrams;
    const count = (n: number, word: string) =>
      n ? `${n} ${word}${n === 1 ? "" : "s"}` : "";
    cover.append(
      el("p", "", "Solution Design"),
      el("h1", "", book.title),
      el(
        "p",
        "",
        [count(diagrams, "diagram"), count(texts, "document")]
          .filter(Boolean)
          .join(" · "),
      ),
      el("p", "", printedOn()),
    );
    if (book.marking) cover.append(el("strong", "", book.marking));
    host.append(cover);
    textPages("Contents", book.title, rows);

    const starts: HTMLElement[] = [];
    for (const [i, { section, page, version }] of jobs.entries()) {
      onProgress(i, jobs.length);
      await pause(0);
      signal.throwIfAborted();
      if (page.kind === "doc")
        starts.push(
          textPages(page.title, section.title, docBlocks(page.content))[0],
        );
      else {
        const { stage, close } = await drawDiagram(
          page.title,
          page.content,
          version!,
          book.techs,
        );
        try {
          const { sheet } = buildSheet(
            host,
            {
              title: page.title,
              subtitle: `${section.title} · ${version!.label}`,
              marking: book.marking,
            },
            book.paper,
            stage,
            size,
          );
          starts.push(sheet);
        } finally {
          close();
        }
      }
      starts[i].id = `sd-book-${i}`;
    }
    onProgress(jobs.length, jobs.length);

    const sheets = [...host.querySelectorAll<HTMLElement>(".sd-sheet")];
    sheets.forEach((s, i) => {
      if (s !== cover)
        s.querySelector("footer")!.append(
          el("span", "", book.title),
          el("b", "", String(i + 1)),
        );
    });
    starts.forEach((s, i) => {
      numbers[i].textContent = String(sheets.indexOf(s) + 1);
    });
    // Leave the "preparing" message time to paint before the window opens.
    await pause(50);
    signal.throwIfAborted();
    await printSheets(host, size, exportFileName(book.title, "Book"));
  } finally {
    host.remove();
  }
}
