"use client";
import type { CapacityData, CapacityRow } from "@/lib/domain/capacity";
import type { WorkforceData } from "@/lib/domain/workforce";
export function SkillsMatrix({
  data,
  workforce,
  onSelect,
}: {
  data: CapacityData;
  workforce: WorkforceData;
  onSelect: (r: CapacityRow) => void;
}) {
  const rows = data.rows.filter((r) => r.kind === "skill" && r.values.active);
  const columns = data.nice.filter((n) =>
    rows.some((r) => r.values.niceElementId === n.id),
  );
  const people = workforce.positions.filter((p) =>
    rows.some((r) => r.values.positionId === p.id),
  );
  return (
    <section className="space-y-3">
      <h2>Skills matrix</h2>
      <p className="text-dense text-muted-foreground">
        Observed → target; unknown observations stay unknown. Organization 1–5
        skills scale; NICE defines work, not required headcount. Select a cell
        for its sourced observation.
      </p>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="pc-table">
          <thead>
            <tr>
              <th className="p-2">Position</th>
              {columns.map((n) => (
                <th className="p-2" key={n.id}>
                  <span className="line-clamp-2 block max-w-48 text-left font-normal">
                    {n.title}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr className="border-t" key={p.id}>
                <th className="p-2">{p.title}</th>
                {columns.map((n) => {
                  const r = rows.find(
                    (r) =>
                      r.values.positionId === p.id &&
                      r.values.niceElementId === n.id,
                  );
                  return (
                    <td className="p-2" key={n.id}>
                      {r ? (
                        <button
                          className="text-primary hover:underline"
                          onClick={() => onSelect(r)}
                          aria-label={`${p.title}, ${n.title}: current ${r.values.currentLevel ?? "unknown"}, target ${r.values.targetLevel ?? "unknown"}`}
                        >
                          {String(r.values.currentLevel ?? "?")} →{" "}
                          {String(r.values.targetLevel ?? "?")}
                        </button>
                      ) : (
                        "Unassessed"
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && (
        <p className="text-dense text-muted-foreground">
          No skill observations entered.
        </p>
      )}
    </section>
  );
}
