"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { SpreadsheetChange } from "@/lib/domain/spreadsheet-import";
import {
  kindLabels,
  spreadsheetMaxBytes,
  type SpreadsheetIssue,
  type WorkbookKind,
} from "@/lib/domain/spreadsheet-contract";

type Preview = {
  id: string;
  kind: WorkbookKind;
  expiresAt: string;
  changes: SpreadsheetChange[];
  counts: { create: number; update: number };
};
class UploadError extends Error {
  constructor(
    message: string,
    public issues: SpreadsheetIssue[] = [],
  ) {
    super(message);
  }
}
async function request(url: string, method: string, body: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok)
    throw new UploadError(
      result.error?.message ?? "Spreadsheet import failed.",
      result.error?.issues,
    );
  return result.data;
}
function base64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
const downloadClass =
  "inline-flex min-h-8 items-center rounded-md border bg-card px-3 py-1 text-dense font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2";

export function SpreadsheetExchange({ canAdmin }: { canAdmin: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<SpreadsheetIssue[]>([]);
  const [appliedKind, setAppliedKind] = useState<WorkbookKind | null>(null);
  const [limit, setLimit] = useState(50);
  async function prepare() {
    if (!file) return;
    setBusy(true);
    setPreview(null);
    setError("");
    setIssues([]);
    setAppliedKind(null);
    try {
      if (
        !/\.xlsx$/i.test(file.name) ||
        file.size < 1 ||
        file.size > spreadsheetMaxBytes
      )
        throw new UploadError("Choose an .xlsx file of at most 10 MiB.");
      setStatus("Reading spreadsheet…");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      const partBytes = 256 * 1024;
      const upload = await request("/api/data-exchange/spreadsheets", "POST", {
        filename: file.name,
        byteLength: bytes.length,
        partCount: Math.ceil(bytes.length / partBytes),
        sha256: hash,
      });
      for (
        let offset = 0, part = 0;
        offset < bytes.length;
        offset += partBytes, part++
      ) {
        setStatus(
          `Uploading spreadsheet: ${Math.round((offset / bytes.length) * 100)}%`,
        );
        await request(`/api/data-exchange/${upload.id}/part`, "PUT", {
          part,
          base64: base64(bytes.subarray(offset, offset + partBytes)),
        });
      }
      setStatus(
        "Validating rows, relationships and business rules. No business records have changed…",
      );
      const result = await request(
        `/api/data-exchange/spreadsheets/${upload.id}/preview`,
        "POST",
        {},
      );
      setPreview(result);
      setLimit(50);
      setStatus("Spreadsheet preview ready. No business records changed.");
    } catch (e) {
      setStatus("");
      setError(
        e instanceof Error ? e.message : "Could not preview spreadsheet.",
      );
      setIssues(e instanceof UploadError ? e.issues : []);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    if (!preview) return;
    setBusy(true);
    setError("");
    setIssues([]);
    try {
      const result = await request(
        `/api/data-exchange/spreadsheets/preview/${preview.id}/apply`,
        "POST",
        {},
      );
      setAppliedKind(result.kind);
      setPreview(null);
      setStatus(
        `Spreadsheet applied: ${result.changes} records saved. Download the updated workbook for future edits.`,
      );
    } catch (e) {
      setPreview(null);
      setStatus("");
      setError(e instanceof Error ? e.message : "Apply failed. Preview again.");
      setIssues(e instanceof UploadError ? e.issues : []);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      id="spreadsheets"
      aria-label="Spreadsheet import"
      className="scroll-mt-20 space-y-4 rounded-lg border bg-card p-5"
    >
      <div>
        <h2 className="text-section">Excel templates and upload</h2>
        <p className="mt-1 max-w-[72ch] text-dense text-muted-foreground">
          Add or update multiple deficiencies, improvements and technologies,
          including shared links, labor and product choices. Download a template
          or export existing records for editing.
        </p>
      </div>
      {canAdmin ? (
        <>
          <div className="grid grid-cols-2 gap-4">
            {(
              [
                ["planning", "Capability Planning"],
                ["technology", "Technology"],
              ] as const
            ).map(([kind, title]) => (
              <div key={kind} className="space-y-3 rounded-md border p-4">
                <h3 className="text-body font-semibold">{title}</h3>
                <div className="flex flex-wrap gap-2">
                  <a
                    className={downloadClass}
                    href={`/api/data-exchange/spreadsheets?kind=${kind}&mode=template`}
                    download
                    aria-label={`${title} blank template`}
                  >
                    Blank template
                  </a>
                  <a
                    className={downloadClass}
                    href={`/api/data-exchange/spreadsheets?kind=${kind}&mode=existing`}
                    download
                    aria-label={`${title} export existing data for editing`}
                  >
                    Export existing data for editing
                  </a>
                </div>
              </div>
            ))}
          </div>
          <p className="max-w-[80ch] text-dense text-muted-foreground">
            Use one row per record and the link/detail tabs for multiple
            relationships. Blank cells preserve existing values; enter{" "}
            <code>[[CLEAR]]</code> to clear an optional value or choose Remove
            on a detail row. Omitted rows do not delete records. Templates
            include instructions, examples and reference IDs.
          </p>
          <label className="block text-dense font-medium">
            Excel workbook (.xlsx)
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={busy}
              className="form-input mt-1 block w-full max-w-md"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
                setError("");
                setIssues([]);
                setStatus("");
                setAppliedKind(null);
              }}
            />
          </label>
          <p className="text-meta text-muted-foreground">
            Maximum 10 MiB and 20,000 populated import rows. Preview and apply
            include the whole workbook, across all pillars.
          </p>
          <Button disabled={!file || busy} onClick={() => void prepare()}>
            Upload and preview spreadsheet
          </Button>
          {status && (
            <p role="status" aria-live="polite" className="text-dense">
              {status}
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="whitespace-pre-wrap text-dense text-critical"
            >
              {error} Your file selection is retained. Correct the workbook,
              select the saved file and preview again.
            </p>
          )}
          {issues.length > 0 && (
            <div className="overflow-x-auto rounded-md border">
              <table className="pc-table">
                <caption className="sr-only">Spreadsheet row errors</caption>
                <thead>
                  <tr>
                    <th>Worksheet</th>
                    <th>Row</th>
                    <th>Column</th>
                    <th>Correction</th>
                  </tr>
                </thead>
                <tbody>
                  {issues.map((issue, i) => (
                    <tr key={i}>
                      <td>{issue.sheet}</td>
                      <td>{issue.row}</td>
                      <td>{issue.column}</td>
                      <td className="max-w-md whitespace-normal">
                        {issue.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview && (
            <div className="space-y-3 border-t pt-4">
              <h3 className="text-body font-semibold">
                Spreadsheet change preview
              </h3>
              <p className="text-dense">
                {preview.counts.create} create · {preview.counts.update} update.
                Link/detail removals are shown in the before/after values.
                Preview expires {preview.expiresAt} UTC.
              </p>
              {preview.changes.length === 0 ? (
                <p className="text-dense">
                  No differences found. No records need to be saved.
                </p>
              ) : (
                <Button disabled={busy} onClick={() => void apply()}>
                  Apply reviewed spreadsheet
                </Button>
              )}
              <div className="overflow-x-auto rounded-md border">
                <table className="pc-table">
                  <caption className="sr-only">
                    Spreadsheet proposed changes
                  </caption>
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Record</th>
                      <th>Changes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.changes.slice(0, limit).map((change) => (
                      <tr key={change.id}>
                        <td>
                          {change.action} · {kindLabels[change.kind]}
                        </td>
                        <td className="max-w-xs whitespace-normal">
                          {String(change.after.values.title)}
                          <span className="block text-meta text-muted-foreground">
                            {change.id}
                          </span>
                        </td>
                        <td>
                          <details>
                            <summary className="cursor-pointer text-dense">
                              Before / after values
                            </summary>
                            <pre className="mt-2 max-w-lg whitespace-pre-wrap break-all rounded-md bg-muted p-2 font-mono text-meta">
                              {JSON.stringify(
                                { before: change.before, after: change.after },
                                null,
                                2,
                              )}
                            </pre>
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.changes.length > limit && (
                <Button
                  variant="outline"
                  onClick={() => setLimit((n) => n + 50)}
                >
                  Show 50 more changes
                </Button>
              )}
            </div>
          )}
          {appliedKind && (
            <a
              className={downloadClass}
              href={`/api/data-exchange/spreadsheets?kind=${appliedKind}&mode=existing`}
              download
            >
              Download updated workbook with IDs and revisions
            </a>
          )}
        </>
      ) : (
        <p className="text-dense text-muted-foreground">
          Administrator access is required for spreadsheet imports and exports.
        </p>
      )}
    </section>
  );
}
