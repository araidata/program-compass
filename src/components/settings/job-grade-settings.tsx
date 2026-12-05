"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { CompensationToggle } from "@/components/compensation-visibility";
import type { JobGradeView } from "@/lib/domain/compensation";

export function JobGradeSettings({ initial }: { initial: JobGradeView[] }) {
  const [baseline, setBaseline] = useState(initial);
  const [visible, setVisible] = useState(false);
  const [grades, setGrades] = useState(
    initial.map((g) => ({ ...g, revision: g.revision as string | null })),
  );
  const [removed, setRemoved] = useState<{ code: string; revision: string }[]>(
    [],
  );
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const affected = grades.reduce(
    (sum, g) =>
      sum +
      (baseline.find((i) => i.code === g.code)?.annualSalary !== g.annualSalary
        ? g.positionCount
        : 0),
    0,
  );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/workforce/job-grades", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grades: grades.map(({ positionCount, ...g }) => {
            void positionCount;
            return g;
          }),
          removed,
        }),
      });
      const result = await r.json();
      if (!r.ok)
        throw Error(result.error?.message ?? "Could not save job grades");
      const response = await fetch("/api/workforce", { cache: "no-store" });
      if (!response.ok)
        throw Error(
          "Saved. Reload to refresh the salary schedule before editing again.",
        );
      const data = await response.json();
      setGrades(data.data.jobGrades);
      setBaseline(data.data.jobGrades);
      setRemoved([]);
      setMessage(
        `Salary schedule saved; ${result.data.affectedPositions} positions recalculated.`,
      );
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save job grades");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4 rounded-lg border bg-card p-5">
      <h2 className="text-section">Job grades</h2>
      <p className="text-dense text-muted-foreground">
        Initial schedule: FY2027. Salaries are annual USD amounts for 1.0 FTE.
        Saving changes updates all live positions using the changed grades;
        captured plans retain their recorded costs.
      </p>
      <CompensationToggle visible={visible} onChange={setVisible} />
      {visible && (
        <form onSubmit={save}>
          <fieldset disabled={busy} className="space-y-4">
            <table className="w-full text-dense">
              <caption className="sr-only">Job grade salary schedule</caption>
              <thead>
                <tr className="text-left">
                  <th scope="col">Job grade</th>
                  <th scope="col">Annual salary (USD)</th>
                  <th scope="col">Positions</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {grades.map((g, index) => (
                  <tr key={index} className="border-t">
                    <td className="py-2 pr-3">
                      <input
                        aria-label={`Grade code row ${index + 1}`}
                        className="form-input"
                        required
                        pattern="[A-Z][A-Z0-9_-]{0,19}"
                        readOnly={g.revision !== null}
                        value={g.code}
                        onChange={(e) =>
                          setGrades(
                            grades.map((v, n) =>
                              n === index
                                ? { ...v, code: e.target.value.toUpperCase() }
                                : v,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        aria-label={`Annual salary ${g.code || `row ${index + 1}`}`}
                        className="form-input"
                        type="number"
                        min="0"
                        max="10000000000"
                        step="0.01"
                        required
                        value={
                          Number.isFinite(g.annualSalary) ? g.annualSalary : ""
                        }
                        onChange={(e) =>
                          setGrades(
                            grades.map((v, n) =>
                              n === index
                                ? {
                                    ...v,
                                    annualSalary:
                                      e.target.value === ""
                                        ? NaN
                                        : Number(e.target.value),
                                  }
                                : v,
                            ),
                          )
                        }
                      />
                    </td>
                    <td>{g.positionCount}</td>
                    <td>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={g.positionCount > 0}
                        aria-label={`Remove grade ${g.code || `row ${index + 1}`}`}
                        onClick={() => {
                          if (g.revision)
                            setRemoved([
                              ...removed,
                              { code: g.code, revision: g.revision },
                            ]);
                          setGrades(grades.filter((_, n) => n !== index));
                        }}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setGrades([
                  ...grades,
                  {
                    code: "",
                    annualSalary: 0,
                    sortOrder:
                      Math.max(-1, ...grades.map((g) => g.sortOrder)) + 1,
                    revision: null,
                    positionCount: 0,
                  },
                ])
              }
            >
              Add grade
            </Button>
            <p className="text-dense" aria-live="polite">
              {affected} live positions will be recalculated. Referenced grades
              cannot be removed.
            </p>
            <Button type="submit">
              {busy ? "Saving…" : "Save salary schedule"}
            </Button>
          </fieldset>
        </form>
      )}
      {error && (
        <p role="alert" className="text-critical">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
