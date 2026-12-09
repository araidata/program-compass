import type { SnapshotDataset } from "../server/capture";
export type SearchResult = {
  type: "Domain" | "Initiative" | "Technology" | "Position";
  id: string;
  title: string;
  detail: string;
  href: string;
};

export function searchResult(
  type: SearchResult["type"],
  id: string,
  title: string,
  detail?: string,
): SearchResult {
  const term = encodeURIComponent(title);
  switch (type) {
    case "Domain":
      return {
        type,
        id,
        title,
        detail: detail ?? "",
        href: `/capabilities?topic=${encodeURIComponent(id)}`,
      };
    case "Initiative":
      return {
        type,
        id,
        title,
        detail: "Roadmap",
        href: `/roadmap?view=initiative&search=${term}`,
      };
    case "Technology":
      return {
        type,
        id,
        title,
        detail: detail || "Technology",
        href: `/technology?search=${term}`,
      };
    case "Position":
      return {
        type,
        id,
        title,
        detail: "Position",
        href: `/workforce?view=positions&search=${term}`,
      };
  }
}

/** The command palette can only discover records present in the selected capture. */
export function capturedSearchRecords(
  data: SnapshotDataset | null,
  capabilities = data?.capabilities ?? [],
): SearchResult[] {
  return [
    ...capabilities.map((c) => searchResult("Domain", c.id, c.name, c.code)),
    ...(data?.planning?.rows ?? []).flatMap((r) => {
      if (r.kind === "initiative")
        return [searchResult("Initiative", r.id, String(r.values.title))];
      if (r.kind === "technology")
        return [
          searchResult(
            "Technology",
            r.id,
            String(r.values.title),
            String(r.values.vendor ?? ""),
          ),
        ];
      return [];
    }),
    ...(data?.workforce?.positions ?? []).map((p) =>
      searchResult("Position", p.id, p.title),
    ),
  ];
}
