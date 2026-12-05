import { json } from "./api";
import { SpreadsheetError } from "@/lib/domain/spreadsheet-contract";

export async function spreadsheetJson(action: () => Promise<unknown>) {
  try {
    return json(await action());
  } catch (error) {
    if (error instanceof SpreadsheetError)
      return Response.json(
        {
          error: {
            message: "Workbook validation failed. No business records changed.",
            issues: error.issues,
          },
        },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    throw error;
  }
}
