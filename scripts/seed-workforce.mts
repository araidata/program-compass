import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { database } from "./database";
import { workforceSource, workforceImportTitle } from "./workforce-source";

// Owner-authorized Acme release import; reruns preserve source inputs and custom titles.
const args = process.argv.slice(2);
if (
  args.some(
    (arg) => arg !== "--rename-legacy-title" && !arg.startsWith("--name="),
  )
)
  throw new Error("Unknown workforce import option");
const title = (
  args.find((arg) => arg.startsWith("--name="))?.slice(7) ?? "Acme"
).trim();
if (!title || title.length > 150 || /[\r\n]/.test(title))
  throw new Error("Invalid assessment name");
const spec = await readFile("plan/Program_Compass_Workforce_Spec.md", "utf8");
const seed = await readFile("plan/Program_Compass_Workforce_Seed.json", "utf8");
const sourceHash = createHash("sha256")
  .update(spec)
  .update("\0")
  .update(seed)
  .digest("hex");
const values = workforceSource(seed, spec);
const client = database();
try {
  const result = await client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(731245, 1)`;
      const imported = await tx.changeEvent.findFirst({
        where: {
          entityType: "WorkforceAssessment",
          action: "assessment.imported",
          details: { path: ["sourceHash"], equals: sourceHash },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      const existing = imported
        ? await tx.workforceAssessment.findUnique({
            where: { id: imported.entityId },
          })
        : null;
      if (existing) {
        const nextTitle = workforceImportTitle(
          existing.title,
          title,
          args.includes("--rename-legacy-title"),
        );
        if (nextTitle !== existing.title) {
          await tx.workforceAssessment.update({
            where: { id: existing.id },
            data: { title: nextTitle },
          });
          await tx.changeEvent.create({
            data: {
              entityType: "WorkforceAssessment",
              entityId: existing.id,
              action: "assessment.renamed",
              details: {
                before: existing.title,
                after: nextTitle,
                sourceHash,
                reason: "Owner requested Acme release",
              },
            },
          });
        }
        return { id: existing.id, title: nextTitle, created: false };
      }
      const assessment = await tx.workforceAssessment.create({
        data: {
          title,
          values,
          sourceSpec: spec,
          sourceHash,
        },
      });
      await tx.changeEvent.create({
        data: {
          entityType: "WorkforceAssessment",
          entityId: assessment.id,
          action: "assessment.imported",
          details: {
            sourceHash,
            sources: [
              "Program_Compass_Workforce_Spec.md",
              "Program_Compass_Workforce_Seed.json",
            ],
            notes:
              "No roster or existing scenarios changed; reconstructed occupancy remains unknown.",
          },
        },
      });
      return { id: assessment.id, title: assessment.title, created: true };
    },
    { timeout: 30000 },
  );
  console.log(JSON.stringify(result));
} finally {
  await client.$disconnect();
}
