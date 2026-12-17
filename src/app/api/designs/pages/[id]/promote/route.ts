import { api, input, json } from "@/lib/server/api";
import { promoteDesign, promoteInput } from "@/lib/server/solution-design";

type Context = { params: Promise<{ id: string }> };
/** Explicit, user-confirmed step from sandbox to Technology candidates. */
export async function POST(request: Request, { params }: Context) {
  return api(request, "write", async (user) =>
    json(
      await promoteDesign(
        user.id,
        (await params).id,
        await input(request, promoteInput),
      ),
    ),
  );
}
