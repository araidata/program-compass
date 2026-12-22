/**
 * Diagram export. Copies the live canvas onto a clean, light "sheet" (title,
 * whole diagram, legend, footer), then prints it (PDF) or draws it (PNG).
 * Runs entirely in the browser: nothing is uploaded or stored.
 */
export const papers = ["tabloid", "letter", "fit"] as const;
export type Paper = (typeof papers)[number];
export const PAPER_LABEL: Record<Paper, string> = {
  tabloid: "Tabloid (11 × 17)",
  letter: "Letter (8.5 × 11)",
  fit: "Fit to diagram",
};
export const markings = [
  "",
  "Internal",
  "Confidential",
  "CJIS-sensitive: do not forward",
] as const;
export type Marking = (typeof markings)[number];

export type SheetInfo = { title: string; subtitle: string; marking: Marking };
export type Size = { w: number; h: number };

export const PX = 96;
export const PAPER_IN: Record<
  Exclude<Paper, "fit">,
  readonly [number, number]
> = {
  tabloid: [11, 17],
  letter: [8.5, 11],
};
/** PDF readers stop at 200 inches a side; leave room for the title and margins. */
const MAX_DRAWING = 18000;

/** Paper in CSS pixels, turned whichever way draws the diagram larger. */
export function paperSize(content: Size, paper: Exclude<Paper, "fit">): Size {
  const [short, long] = PAPER_IN[paper].map((v) => v * PX);
  const scale = (w: number, h: number) =>
    Math.min(w / content.w, h / content.h);
  return scale(long, short) >= scale(short, long)
    ? { w: long, h: short }
    : { w: short, h: long };
}

/** Pixels per CSS pixel: sharp when zoomed, inside browser canvas limits. */
export function imageScale({ w, h }: Size) {
  return Math.min(3, 12000 / Math.max(w, h), Math.sqrt(8e7 / (w * h)));
}

export function exportFileName(title: string, subtitle: string) {
  const clean = `${title} - ${subtitle}`
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .replace(/[. ]+$/, "");
  return clean || "Diagram";
}

export const el = (tag: string, className = "", text = "") => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** Editing aids that must never reach an export, option dots included. */
const CHROME = [
  ".sd-handle",
  ".sd-dots",
  ".sd-node-width",
  ".sd-line-end",
  ".sd-line-bend",
  ".sd-line-target",
  ".sd-line-bar",
  ".react-flow__resize-control",
  ".react-flow__edge-interaction",
].join(",");

/** The off-screen holder that printing shows in place of the app. */
export function sheetHost() {
  document.querySelector(".sd-sheet-host")?.remove();
  const host = el("div", "sd-sheet-host");
  host.setAttribute("aria-hidden", "true");
  document.body.append(host);
  return host;
}

/** An empty light page in the app's typeface. */
export function blankSheet() {
  const sheet = el("div", "sd-sheet");
  sheet.dataset.theme = "light";
  sheet.style.fontFamily = getComputedStyle(document.body).fontFamily;
  return sheet;
}

/** Fixed page size, with text sized to suit the paper. */
export function sizeSheet(
  sheet: HTMLElement,
  size: Size,
  paper: Exclude<Paper, "fit">,
) {
  sheet.style.fontSize = paper === "letter" ? "11px" : "14px";
  sheet.style.width = `${size.w}px`;
  sheet.style.height = `${size.h}px`;
}

export const printedOn = () =>
  new Date().toLocaleDateString(undefined, { dateStyle: "long" });

/**
 * Adds one diagram page to `host`. By default it copies the canvas on screen
 * and turns the paper to suit it; a book passes its own canvas and page size.
 */
export function buildSheet(
  host: HTMLElement,
  info: SheetInfo,
  paper: Paper,
  source: ParentNode = document,
  fixed?: Size,
) {
  const live = source.querySelector<HTMLElement>(
    ".sd-flow .react-flow__viewport",
  );
  if (!live?.querySelector(".react-flow__node"))
    throw new Error("There is nothing on this diagram to export yet.");

  const viewport = live.cloneNode(true) as HTMLElement;
  viewport.style.transform = "none";
  viewport.querySelectorAll(CHROME).forEach((n) => n.remove());
  for (const n of viewport.querySelectorAll("*")) {
    n.classList.remove("selected", "is-selected", "is-dim");
    for (const a of ["data-selected", "data-dim", "data-edit", "title"])
      n.removeAttribute(a);
    // Arrowheads come from the sheet's own markers, so they use its colours.
    for (const a of ["marker-start", "marker-end"]) {
      const v = n.getAttribute(a);
      if (v) n.setAttribute(a, v.replace("#sd-arrow-", "#sd-sheet-arrow-"));
    }
  }

  const sheet = blankSheet();
  const defs = source.querySelector("marker[id^=sd-arrow-]")?.closest("svg");
  if (defs) {
    const copy = defs.cloneNode(true) as SVGElement;
    copy
      .querySelectorAll("marker")
      .forEach((m) => (m.id = m.id.replace("sd-arrow-", "sd-sheet-arrow-")));
    sheet.append(copy);
  }

  const head = el("header");
  head.append(el("h1", "", info.title), el("p", "", info.subtitle));
  const body = el("div", "sd-sheet-body");
  const drawing = el("div", "sd-sheet-drawing");
  const flow = el("div", "react-flow");
  flow.append(viewport);
  drawing.append(flow);
  body.append(drawing);
  const foot = el("footer");
  const legend = source.querySelector(".sd-flow .sd-legend ul");
  if (legend) {
    const key = el("div", "sd-legend");
    key.append(legend.cloneNode(true));
    foot.append(key);
  }
  if (info.marking) foot.append(el("strong", "", info.marking));
  foot.append(el("span", "", printedOn()));
  sheet.append(head, body, foot);
  host.append(sheet);

  // Measure what is really drawn: boxes, zones, notes, lanes, lines and labels.
  const origin = viewport.getBoundingClientRect();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const n of viewport.querySelectorAll(
    ".react-flow__node, .sd-badge, .sd-edge, .sd-edge-label, .sd-lane, .sd-lane-label, .sd-zone-label",
  )) {
    const r = n.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    x0 = Math.min(x0, r.left - origin.left);
    y0 = Math.min(y0, r.top - origin.top);
    x1 = Math.max(x1, r.right - origin.left);
    y1 = Math.max(y1, r.bottom - origin.top);
  }
  const edge = 8; // Arrowheads and line thickness sit just outside the boxes.
  x0 -= edge;
  y0 -= edge;
  const content = { w: x1 - x0 + edge, h: y1 - y0 + edge };

  const place = (scale: number) => {
    drawing.style.width = `${content.w * scale}px`;
    drawing.style.height = `${content.h * scale}px`;
    flow.style.transform = `scale(${scale}) translate(${-x0}px, ${-y0}px)`;
  };
  let size: Size;
  if (paper === "fit") {
    const scale = Math.min(1, MAX_DRAWING / Math.max(content.w, content.h));
    // Titles grow with the diagram so they stay readable when it is shrunk.
    const em = 14 * Math.min(3, Math.max(1, (content.w * scale) / 1500));
    sheet.style.fontSize = `${em}px`;
    sheet.style.width = `${Math.ceil(Math.max(content.w * scale, 760) + em * 4)}px`;
    place(scale);
    size = { w: sheet.offsetWidth, h: sheet.offsetHeight };
  } else {
    size = fixed ?? paperSize(content, paper);
    sizeSheet(sheet, size, paper);
    place(0.01);
    place(
      Math.min(
        1.5,
        body.clientWidth / content.w,
        body.clientHeight / content.h,
      ),
    );
  }
  return { sheet, size };
}

/** Prints everything in `host`; "Save as PDF" is a destination there. */
export async function printSheets(
  host: HTMLElement,
  size: Size,
  fileName: string,
) {
  host.append(
    el(
      "style",
      "",
      `@page { size: ${size.w / PX}in ${size.h / PX}in; margin: 0 }`,
    ),
  );
  const root = document.documentElement;
  const title = document.title;
  root.dataset.sheetPrint = "";
  document.title = fileName;
  try {
    await new Promise<void>((done) => {
      window.addEventListener("afterprint", () => done(), { once: true });
      window.print();
    });
  } finally {
    delete root.dataset.sheetPrint;
    document.title = title;
  }
}

export async function printDiagram(info: SheetInfo, paper: Paper) {
  await document.fonts.ready;
  const host = sheetHost();
  try {
    const { size } = buildSheet(host, info, paper);
    // Print rounds sizes to whole points; a hair of slack avoids a second page.
    const slack = paper === "fit" ? 2 : 0;
    await printSheets(
      host,
      { w: size.w + slack, h: size.h + slack },
      exportFileName(info.title, info.subtitle),
    );
  } finally {
    host.remove();
  }
}

async function dataUrl(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("A font needed for the image did not load.");
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** The page's styles as text, with fonts embedded: images cannot load files. */
async function pageStyles() {
  const parts: Promise<string>[] = [];
  for (const css of document.styleSheets) {
    let rules: CSSRuleList;
    try {
      rules = css.cssRules;
    } catch {
      continue; // Another site's stylesheet, for example a browser extension.
    }
    for (const rule of rules) {
      const url =
        rule instanceof CSSFontFaceRule
          ? /url\(["']?([^"')]+)["']?\)/.exec(rule.cssText)
          : null;
      parts.push(
        url
          ? dataUrl(new URL(url[1], css.href ?? document.baseURI).href).then(
              (data) => rule.cssText.replace(url[0], `url("${data}")`),
            )
          : Promise.resolve(rule.cssText),
      );
    }
  }
  return (await Promise.all(parts)).join("\n");
}

export async function diagramImage(info: SheetInfo): Promise<Blob> {
  await document.fonts.ready;
  const host = sheetHost();
  try {
    const { sheet, size } = buildSheet(host, info, "fit");
    const scale = imageScale(size);
    const width = Math.round(size.w * scale);
    const height = Math.round(size.h * scale);
    sheet.prepend(el("style", "", await pageStyles()));
    const xml = new XMLSerializer().serializeToString(sheet);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${size.w} ${size.h}"><foreignObject width="${size.w}" height="${size.h}">${xml}</foreignObject></svg>`;
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const draw = canvas.getContext("2d");
    if (!draw) throw new Error("This browser could not draw the image.");
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, width, height);
    draw.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("This browser could not create the image.")),
        "image/png",
      ),
    );
  } finally {
    host.remove();
  }
}

export async function downloadDiagram(info: SheetInfo) {
  const url = URL.createObjectURL(await diagramImage(info));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${exportFileName(info.title, info.subtitle)}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function copyDiagram(info: SheetInfo) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined")
    throw new Error("This browser cannot copy images. Download the PNG.");
  // The pending image is handed over so the click still counts as permission.
  await navigator.clipboard.write([
    new ClipboardItem({ "image/png": diagramImage(info) }),
  ]);
}
