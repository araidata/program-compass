import { api, json } from "@/lib/server/api";
import { searchRecords } from "@/lib/server/search";

/** Read-only command-palette lookup over existing records. */
export async function GET(request: Request) {
  return api(request, "read", async () => {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    return json(await searchRecords(q));
  });
}
