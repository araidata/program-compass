import { z } from "zod";
import { api, input, json } from "@/lib/server/api";
import {
  deleteTechnologyFinding,
  findingInput,
  loadTechnologyFindings,
  saveTechnologyFindings,
} from "@/lib/server/technology";
export async function GET(request: Request) {
  return api(request, "read", async () => json(await loadTechnologyFindings()));
}
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(request, findingInput, 200_000);
    return json(await saveTechnologyFindings(user.id, body.findings), 201);
  });
}
export async function DELETE(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(request, z.object({ id: z.string() }).strict());
    return json(await deleteTechnologyFinding(user.id, body.id));
  });
}
