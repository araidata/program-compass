import "server-only";
import { db } from "./db";

export type SearchResult = {
  type:
    | "Capability"
    | "Initiative"
    | "Technology"
    | "Person"
    | "Position"
    | "Requirement";
  id: string;
  title: string;
  detail: string;
  href: string;
};

const LIMIT = 8;
const enc = encodeURIComponent;

/**
 * Read-only lookup across existing records for the command palette. Returns
 * deep links into existing workspaces; no new data or relationships.
 */
export async function searchRecords(query: string): Promise<SearchResult[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const contains = { contains: q, mode: "insensitive" as const };
  const client = db();
  const [
    capabilities,
    initiatives,
    technologies,
    people,
    positions,
    requirements,
  ] = await Promise.all([
    client.capability.findMany({
      where: { archived: false, OR: [{ name: contains }, { code: contains }] },
      select: { id: true, code: true, name: true },
      orderBy: { code: "asc" },
      take: LIMIT,
    }),
    client.initiative.findMany({
      where: { title: contains },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
      take: LIMIT,
    }),
    client.technology.findMany({
      where: { OR: [{ title: contains }, { vendor: contains }] },
      select: { id: true, title: true, vendor: true },
      orderBy: { title: "asc" },
      take: LIMIT,
    }),
    client.person.findMany({
      where: { OR: [{ name: contains }, { title: contains }] },
      select: { id: true, name: true, title: true },
      orderBy: { name: "asc" },
      take: LIMIT,
    }),
    client.position.findMany({
      where: { title: contains },
      select: { id: true, title: true },
      orderBy: { title: "asc" },
      take: LIMIT,
    }),
    client.frameworkRequirement.findMany({
      where: { OR: [{ identifier: contains }, { title: contains }] },
      select: {
        id: true,
        identifier: true,
        title: true,
        frameworkId: true,
        framework: { select: { name: true } },
      },
      orderBy: { identifier: "asc" },
      take: LIMIT,
    }),
  ]);
  return [
    ...capabilities.map((c) => ({
      type: "Capability" as const,
      id: c.id,
      title: c.name,
      detail: c.code,
      href: `/capabilities?topic=${enc(c.id)}`,
    })),
    ...initiatives.map((i) => ({
      type: "Initiative" as const,
      id: i.id,
      title: i.title,
      detail: "Roadmap",
      href: `/roadmap?view=initiative&search=${enc(i.title)}`,
    })),
    ...technologies.map((t) => ({
      type: "Technology" as const,
      id: t.id,
      title: t.title,
      detail: t.vendor || "Technology",
      href: `/technology?search=${enc(t.title)}`,
    })),
    ...people.map((p) => ({
      type: "Person" as const,
      id: p.id,
      title: p.name,
      detail: p.title,
      href: `/workforce?view=people&search=${enc(p.name)}`,
    })),
    ...positions.map((p) => ({
      type: "Position" as const,
      id: p.id,
      title: p.title,
      detail: "Position",
      href: `/workforce?view=positions&search=${enc(p.title)}`,
    })),
    ...requirements.map((r) => ({
      type: "Requirement" as const,
      id: r.id,
      title: `${r.identifier} ${r.title}`.trim(),
      detail: r.framework.name,
      href: `/compliance?framework=${enc(r.frameworkId)}&search=${enc(r.identifier)}`,
    })),
  ];
}
