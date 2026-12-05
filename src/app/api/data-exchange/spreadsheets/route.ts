import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import { createUpload } from "@/lib/server/exchange";
import { downloadSpreadsheet } from "@/lib/server/spreadsheets";
import { spreadsheetMime } from "@/lib/server/spreadsheet-workbook";
import { spreadsheetMaxBytes } from "@/lib/domain/spreadsheet-contract";
export const runtime = "nodejs";
export const maxDuration = 300;
const query = z
  .object({
    kind: z.enum(["planning", "technology"]),
    mode: z.enum(["template", "existing"]),
  })
  .strict();
const upload = z
  .object({
    filename: z
      .string()
      .max(200)
      .regex(/\.xlsx$/i),
    byteLength: z.number().int().min(1).max(spreadsheetMaxBytes),
    partCount: z.number().int().positive(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
export async function GET(request: Request) {
  return api(request, "administer", async () => {
    const { kind, mode } = query.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const bytes = await downloadSpreadsheet(kind, mode === "existing");
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": spreadsheetMime,
        "Content-Disposition": `attachment; filename="Program_Compass_${kind === "planning" ? "Capability_Planning" : "Technology"}_${mode === "template" ? "Template" : "Editing"}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
export async function POST(request: Request) {
  return api(request, "administer", async () => {
    const data = await input(request, upload);
    return json(
      await createUpload({
        byteLength: data.byteLength,
        partCount: data.partCount,
        sha256: data.sha256,
      }),
    );
  });
}
