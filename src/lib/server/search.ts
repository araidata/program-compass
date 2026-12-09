import "server-only";
import { db } from "./db";

import { searchResult, type SearchResult } from "../domain/record-search";
const LIMIT = 8;

/**
 * Read-only lookup across existing records for the command palette. Returns
 * deep links into existing workspaces; no new data or relationships.
 */
export async function searchRecords(query: string): Promise<SearchResult[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const contains = { contains: q, mode: "insensitive" as const };
  const client = db();
  const [capabilities, initiatives, technologies, positions] =
    await Promise.all([
      client.capability.findMany({
        where: { OR: [{ name: contains }, { code: contains }] },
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
      client.position.findMany({
        where: { title: contains },
        select: { id: true, title: true },
        orderBy: { title: "asc" },
        take: LIMIT,
      }),
    ]);
  return [
    ...capabilities.map((c) => searchResult("Domain", c.id, c.name, c.code)),
    ...initiatives.map((i) => searchResult("Initiative", i.id, i.title)),
    ...technologies.map((t) =>
      searchResult("Technology", t.id, t.title, t.vendor ?? undefined),
    ),
    ...positions.map((p) => searchResult("Position", p.id, p.title)),
  ];
}
