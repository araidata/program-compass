import { api, input, json } from "@/lib/server/api";
import { saveJobGrades, scheduleInput } from "@/lib/server/job-grades";

export async function PATCH(request: Request) {
  return api(request, "administer", async (actor) =>
    json(await saveJobGrades(actor.id, await input(request, scheduleInput))),
  );
}
