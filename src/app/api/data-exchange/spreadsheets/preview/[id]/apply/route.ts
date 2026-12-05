import { api } from "@/lib/server/api";
import { spreadsheetJson } from "@/lib/server/spreadsheet-api";
import { applySpreadsheet } from "@/lib/server/spreadsheets";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return api(request, "administer", async (user) =>
    spreadsheetJson(async () => applySpreadsheet((await params).id, user.id)),
  );
}
