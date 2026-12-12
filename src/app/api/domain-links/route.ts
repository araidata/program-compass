import { api, input, json } from "@/lib/server/api";
import { domainLinksInput } from "@/lib/domain/context";
import { nativeTransaction } from "@/lib/server/db";
import { applyDomainLinks } from "@/lib/server/domain-links";
export async function POST(request: Request) {
  return api(request, "write", async (user) => {
    const links = await input(request, domainLinksInput);
    await nativeTransaction(undefined, (tx) =>
      applyDomainLinks(tx, user.id, links),
    );
    return json({ ok: true });
  });
}
