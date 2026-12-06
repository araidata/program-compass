import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { HttpError } from "./errors";
import { loadPlanning } from "./planning";
import { persistSpreadsheetPlan as persistPlan } from "./spreadsheet-persistence";
import { loadMethods } from "./methods";
import { readUploadBytes } from "./exchange";
import {
  tableMetadata,
  lockBusinessTables,
  readBundle,
  bundleHash,
  canonical,
  sha256,
} from "./exchange-core";
import {
  compileSpreadsheet,
  type SpreadsheetSnapshot,
  type SpreadsheetPlan,
} from "@/lib/domain/spreadsheet-import";
import {
  spreadsheetFormat,
  spreadsheetVersion,
  spreadsheetMaxBytes,
  SpreadsheetError,
  type WorkbookKind,
} from "@/lib/domain/spreadsheet-contract";
import { writeSpreadsheet, readSpreadsheet } from "./spreadsheet-workbook";

export async function spreadsheetSnapshot(
  tx: Prisma.TransactionClient,
): Promise<SpreadsheetSnapshot> {
  const [
    planning,
    capabilities,
    positions,
    teams,
    objectives,
    methods,
    pillars,
  ] = await Promise.all([
    loadPlanning(tx),
    tx.capability.findMany({
      select: { id: true, code: true, name: true },
      orderBy: { sortOrder: "asc" },
    }),
    tx.position.findMany({
      select: {
        id: true,
        title: true,
        teamId: true,
        pillarId: true,
        status: true,
      },
    }),
    tx.organizationalFunction.findMany({ select: { id: true, name: true } }),
    tx.businessObjective.findMany({ select: { id: true, title: true } }),
    loadMethods(tx),
    tx.pillar.findMany({ select: { id: true, name: true } }),
  ]);
  return {
    rows: planning.rows,
    capabilities,
    positions,
    teams,
    pillars,
    objectives,
    currency: methods.values.currency,
  };
}

export async function downloadSpreadsheet(
  kind: WorkbookKind,
  existing: boolean,
) {
  const snapshot = await db().$transaction(spreadsheetSnapshot, {
    isolationLevel: "RepeatableRead",
    timeout: 60_000,
  });
  return writeSpreadsheet(kind, snapshot, existing);
}

class SpreadsheetRollback extends Error {
  constructor(
    public plan: SpreadsheetPlan,
    public baseHash: string,
  ) {
    super("Spreadsheet preview rollback");
  }
}
function transferError(error: unknown): never {
  if (error instanceof SpreadsheetError || error instanceof HttpError)
    throw error;
  if ((error as { code?: string }).code === "P2034")
    throw new HttpError(
      409,
      "The workspace changed during import. Preview again.",
    );
  if ((error as { code?: string }).code?.startsWith("P"))
    throw new HttpError(
      400,
      "Workbook failed database validation. No business records changed. Check references and preview again.",
    );
  throw error;
}
export async function previewSpreadsheet(uploadId: string) {
  try {
    const bytes = await readUploadBytes(uploadId);
    if (bytes.length > spreadsheetMaxBytes)
      throw new HttpError(413, "Spreadsheet exceeds 10 MiB.");
    const input = await readSpreadsheet(bytes);
    let result: SpreadsheetRollback | undefined;
    try {
      await db().$transaction(
        async (tx) => {
          const meta = await tableMetadata(tx);
          await lockBusinessTables(tx, meta);
          const baseHash = bundleHash(await readBundle(tx, "public", meta));
          const snapshot = await spreadsheetSnapshot(tx);
          const plan = compileSpreadsheet(input, snapshot);
          await persistPlan(tx, plan, null);
          throw new SpreadsheetRollback(plan, baseHash);
        },
        { isolationLevel: "Serializable", timeout: 180_000, maxWait: 10_000 },
      );
    } catch (error) {
      if (error instanceof SpreadsheetRollback) result = error;
      else throw error;
    }
    if (!result) throw new HttpError(503, "Preview could not complete.");
    const { plan, baseHash } = result;
    const preview = await db().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "DataUpload" WHERE id=${uploadId} FOR UPDATE`;
      const upload = await tx.dataUpload.findUnique({
        where: { id: uploadId },
      });
      if (!upload || upload.finalizedAt || upload.expiresAt < new Date())
        throw new HttpError(409, "Upload expired or finalized. Upload again.");
      const preview = await tx.importPreview.create({
        data: {
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
          schemaHash: `${spreadsheetFormat}:${spreadsheetVersion}`,
          payloadHash: sha256(canonical(plan)),
          baseHash,
          payload: plan as unknown as Prisma.InputJsonObject,
          changes: plan.changes as unknown as Prisma.InputJsonArray,
        },
      });
      await tx.dataUpload.update({
        where: { id: uploadId },
        data: { finalizedAt: new Date() },
      });
      return preview;
    });
    return {
      id: preview.id,
      expiresAt: preview.expiresAt.toISOString(),
      kind: plan.kind,
      changes: plan.changes,
      counts: {
        create: plan.changes.filter((c) => c.action === "create").length,
        update: plan.changes.filter((c) => c.action === "update").length,
      },
    };
  } catch (error) {
    transferError(error);
  }
}

export async function applySpreadsheet(
  previewId: string,
  actorId: string | null,
) {
  try {
    return await db().$transaction(
      async (tx) => {
        // Serialize apply-once checks as well as the business writes.
        const meta = await tableMetadata(tx);
        await lockBusinessTables(tx, meta);
        const preview = await tx.importPreview.findUnique({
          where: { id: previewId },
        });
        if (!preview || preview.expiresAt < new Date() || preview.appliedAt)
          throw new HttpError(
            409,
            "Preview expired or already applied. Preview again.",
          );
        const plan = preview.payload as unknown as SpreadsheetPlan;
        if (
          preview.schemaHash !== `${spreadsheetFormat}:${spreadsheetVersion}` ||
          plan.format !== spreadsheetFormat ||
          plan.version !== spreadsheetVersion ||
          sha256(canonical(plan)) !== preview.payloadHash
        )
          throw new HttpError(
            409,
            "Preview content or template version no longer matches. Preview again.",
          );
        if (
          bundleHash(await readBundle(tx, "public", meta)) !== preview.baseHash
        )
          throw new HttpError(
            409,
            "The workspace changed after preview. No changes applied; preview again.",
          );
        await persistPlan(tx, plan, actorId);
        await tx.importPreview.update({
          where: { id: previewId },
          data: { appliedAt: new Date() },
        });
        await tx.changeEvent.create({
          data: {
            actorId,
            entityType: "SpreadsheetImport",
            entityId: previewId,
            action: "spreadsheet.imported",
            details: {
              kind: plan.kind,
              payloadHash: preview.payloadHash,
              changes: plan.changes.length,
            },
          },
        });
        return { applied: true, changes: plan.changes.length, kind: plan.kind };
      },
      { isolationLevel: "Serializable", timeout: 180_000, maxWait: 10_000 },
    );
  } catch (error) {
    transferError(error);
  }
}
