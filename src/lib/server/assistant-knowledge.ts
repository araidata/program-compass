import "server-only";
import { z } from "zod";
import JSZip from "jszip";
import { createReference } from "./assistant-store";
import { HttpError } from "./errors";
import { knowledgeUploadLimit } from "./assistant-http";

export const knowledgeNote = z
  .object({
    title: z.string().trim().min(1).max(250),
    content: z.string().trim().min(1).max(240000),
    kind: z.literal("note").optional(),
  })
  .strict();
export async function saveKnowledgeNote(input: unknown) {
  const note = knowledgeNote.parse(input);
  return createReference({
    title: note.title,
    kind: "note",
    status: "ready",
    sections: [{ label: "Note", text: note.content }],
  });
}
export async function uploadKnowledge(title: string, file: File) {
  if (file.size > knowledgeUploadLimit() || !file.size)
    throw new HttpError(
      413,
      `Choose a nonempty document up to ${knowledgeUploadLimit() / 1024 / 1024} MiB.`,
    );
  const name = file.name.toLowerCase();
  if (!/\.(pdf|docx|txt|md)$/.test(name))
    throw new HttpError(400, "Use a PDF, DOCX, Markdown or text document.");
  const buffer = Buffer.from(await file.arrayBuffer());
  let sections: { label: string; text: string }[] = [];
  let partial = false;
  try {
    if (name.endsWith(".pdf")) {
      if (!buffer.subarray(0, 5).equals(Buffer.from("%PDF-")))
        throw new Error("Invalid PDF");
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer, isEvalSupported: false });
      try {
        const result = await parser.getText({ first: 200 });
        if (result.total > 200) throw new Error("Maximum 200 pages");
        sections = result.pages.map((page) => ({
          label: `Page ${page.num}`,
          text: page.text,
        }));
        const unreadable = result.pages
          .filter((page) => !page.text.trim())
          .map((page) => page.num);
        if (unreadable.length && unreadable.length < result.total) {
          partial = true;
          sections.unshift({
            label: "Extraction coverage",
            text: `Incomplete document text. No readable text was extracted from pages ${unreadable.join(", ")}. These may be scanned, image-only or blank pages. Provide OCR/text for those pages before a complete document review.`,
          });
        }
      } finally {
        await parser.destroy();
      }
    } else if (name.endsWith(".docx")) {
      const zip = await JSZip.loadAsync(buffer);
      const inflated = Object.values(zip.files).reduce(
        (n, f) =>
          n +
          ((f as unknown as { _data?: { uncompressedSize?: number } })._data
            ?.uncompressedSize ?? 0),
        0,
      );
      if (inflated > 20 * 1024 * 1024 || !zip.file("word/document.xml"))
        throw new Error("Invalid or oversized DOCX content");
      const { extractRawText } = await import("mammoth");
      const result = await extractRawText({ buffer });
      sections = result.value
        .split(/\n\s*\n/)
        .filter((s) => s.trim())
        .map((text, i) => ({ label: `Paragraph ${i + 1}`, text }));
    } else
      sections = [
        {
          label: "Text",
          text: new TextDecoder("utf-8", { fatal: true }).decode(buffer),
        },
      ];
    sections = sections.filter((s) => s.text.trim());
    if (
      !sections.length ||
      sections.length > 500 ||
      sections.some((s) => s.text.length > 240000) ||
      sections.reduce((n, s) => n + s.text.length, 0) > 1000000
    )
      throw new Error("Unreadable or oversized text");
  } catch {
    return createReference({
      title,
      kind: "document",
      sourceName: file.name,
      mediaType: file.type,
      status: "unreadable",
      sections: [],
    });
  }
  return createReference({
    title,
    kind: "document",
    sourceName: file.name,
    mediaType: file.type,
    status: partial ? "partial" : "ready",
    sections,
  });
}
