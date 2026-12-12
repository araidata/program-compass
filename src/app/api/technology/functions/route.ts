import { api, input, json } from "@/lib/server/api";
import {
  createTechnologyFunction,
  deleteTechnologyFunction,
  functionDelete,
  functionInput,
  functionRename,
  renameTechnologyFunction,
} from "@/lib/server/technology";
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(request, functionInput);
    return json(await createTechnologyFunction(user.id, body.name), 201);
  });
}
export async function PATCH(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(request, functionRename);
    return json(await renameTechnologyFunction(user.id, body.id, body.name));
  });
}
export async function DELETE(request: Request) {
  return api(request, "write", async (user) => {
    const body = await input(request, functionDelete);
    return json(await deleteTechnologyFunction(user.id, body.id));
  });
}
