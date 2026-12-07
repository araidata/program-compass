import assert from "node:assert/strict";
import JSZip from "jszip";
const base = process.env.ASSISTANT_TEST_BASE_URL;
if (
  !base ||
  !["localhost", "127.0.0.1"].includes(new URL(base).hostname) ||
  !process.env.DIRECT_URL ||
  !["localhost", "127.0.0.1"].includes(new URL(process.env.DIRECT_URL).hostname)
)
  throw new Error(
    "Knowledge integration requires isolated local application and database",
  );
const sentence = "Synthetic cloud architecture evidence";
const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
];
const stream = `BT /F1 12 Tf 50 700 Td (${sentence}) Tj ET`;
objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
function makePdf(entries: string[]) {
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [i, obj] of entries.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${entries.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => String(n).padStart(10, "0") + " 00000 n \n")
    .join(
      "",
    )}trailer\n<< /Size ${entries.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}
const pdf = makePdf(objects);
const zip = new JSZip();
zip.file(
  "[Content_Types].xml",
  '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
);
zip.file(
  "_rels/.rels",
  '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
);
zip.file(
  "word/document.xml",
  `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${sentence}</w:t></w:r></w:p></w:body></w:document>`,
);
for (const [name, data] of [
  ["reference.txt", Buffer.from(sentence)],
  ["reference.docx", await zip.generateAsync({ type: "nodebuffer" })],
  ["reference.pdf", Buffer.from(pdf)],
] as const) {
  const form = new FormData();
  form.set("title", `Synthetic ${name}`);
  form.set("file", new File([Uint8Array.from(data)], name));
  const response: Response = await fetch(base + "/api/assistant/knowledge", {
    method: "POST",
    headers: { Origin: new URL(base).origin },
    body: form,
  });
  const result = await response.json();
  assert.equal(response.status, 201, JSON.stringify(result));
  assert.equal(result.data.status, "ready", `${name} extraction failed`);
  assert.ok(JSON.stringify(result.data.sections).includes(sentence), name);
  console.log(`${name}: extracted and persisted`);
}
const invalid = new FormData();
const mixed = [...objects];
mixed[1] = "<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>";
mixed.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>");
const partialForm = new FormData();
partialForm.set("file", new File([makePdf(mixed)], "mixed.pdf"));
const mixedResponse = await fetch(base + "/api/assistant/knowledge", {
  method: "POST",
  headers: { Origin: new URL(base).origin },
  body: partialForm,
});
const partial = await mixedResponse.json();
assert.equal(partial.data.status, "partial");
assert.match(JSON.stringify(partial.data.sections), /page.*2/i);
invalid.set("file", new File(["invalid"], "scanned.pdf"));
const response = await fetch(base + "/api/assistant/knowledge", {
  method: "POST",
  headers: { Origin: new URL(base).origin },
  body: invalid,
});
assert.equal((await response.json()).data.status, "unreadable");
const denied = await fetch(base + "/api/assistant/knowledge", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Origin: "https://untrusted.example",
  },
  body: JSON.stringify({ title: "Rejected", content: sentence }),
});
assert.equal(denied.status, 403);
console.log("Unreadable source disclosure and foreign-origin rejection passed");
