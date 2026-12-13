// Operator-only, explicit immutable mapping. Preview is the default.
import { randomUUID } from "node:crypto";
import { database } from "./database";
const [subject, localUserId, ...flags] = process.argv.slice(2);
if (!subject || !localUserId || flags.some((flag) => flag !== "--apply"))
  throw new Error(
    "Usage: tsx scripts/map-compass-identity.mts <Rock-user-id> <Program-user-id> [--apply]",
  );
const client = database();
try {
  const user = await client.user.findUniqueOrThrow({
    where: { id: localUserId },
  });
  if (!user.active) throw new Error("Target account is inactive");
  const mapping = await client.account.findUnique({
    where: { providerId_accountId: { providerId: "rock", accountId: subject } },
  });
  if (mapping && mapping.userId !== localUserId)
    throw new Error("Subject already mapped to another account");
  const other = await client.account.findFirst({
    where: {
      providerId: "rock",
      userId: localUserId,
      accountId: { not: subject },
    },
  });
  if (other)
    throw new Error("Target account already has a different Compass identity");
  console.log(
    JSON.stringify({
      subject,
      localUserId,
      email: user.email,
      role: user.role,
      change: mapping ? "none" : "link",
      apply: flags.includes("--apply"),
    }),
  );
  if (flags.includes("--apply") && !mapping)
    await client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(87341602)`;
      const target = await tx.user.findUniqueOrThrow({
        where: { id: localUserId },
      });
      if (
        !target.active ||
        (await tx.account.findFirst({
          where: { providerId: "rock", userId: localUserId },
        }))
      )
        throw new Error("Target changed; review mapping again");
      await tx.account.create({
        data: {
          id: randomUUID(),
          providerId: "rock",
          accountId: subject,
          userId: localUserId,
        },
      });
      await tx.changeEvent.create({
        data: {
          action: "sso.identity.mapped",
          entityType: "User",
          entityId: localUserId,
          details: {
            subject,
            method: "operator-cli",
            permissionsChanged: false,
          },
        },
      });
    });
} finally {
  await client.$disconnect();
}
