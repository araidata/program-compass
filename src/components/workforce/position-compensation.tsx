"use client";
import type { PositionView } from "@/lib/domain/workforce";
import { positionAnnualCost } from "@/lib/domain/workforce";
import {
  positionCompensation,
  type JobGradeView,
} from "@/lib/domain/compensation";

export function PositionCompensation({
  position,
  grades,
  onChange,
}: {
  position: PositionView;
  grades: JobGradeView[];
  onChange: (p: PositionView) => void;
}) {
  const grade = grades.find((g) => g.code === position.jobGradeCode);
  const lines = grade
    ? positionCompensation(grade.annualSalary, position.fte)
    : null;
  const money = (v: number) =>
    v.toLocaleString("en-US", {
      style: "currency",
      currency: grade ? "USD" : position.currency,
    });
  return (
    <section className="space-y-3 rounded border p-3">
      <label className="block">
        Job grade
        <select
          className="form-input mt-1"
          value={position.jobGradeCode ?? ""}
          onChange={(e) => {
            const selected = grades.find((g) => g.code === e.target.value);
            onChange({
              ...position,
              jobGradeCode: selected?.code ?? null,
              annualSalary: selected?.annualSalary ?? null,
              benefitsRate: null,
              annualCost: selected
                ? positionCompensation(selected.annualSalary, position.fte)
                    .annualCost
                : null,
              ...(selected ? { currency: "USD" } : {}),
            });
          }}
        >
          <option value="">No grade selected</option>
          {grades.map((g) => (
            <option key={g.code} value={g.code}>
              {g.code}
            </option>
          ))}
        </select>
      </label>
      {grade && (
        <p className="text-meta text-muted-foreground">
          Annual salary for 1.0 FTE: {money(grade.annualSalary)} USD
        </p>
      )}
      {lines ? (
        <dl className="space-y-2 text-dense">
          {[
            ["Annual salary", lines.annualSalary],
            ["General Group Insurance ($9,800 × FTE)", lines.insurance],
            ["Retirement (13%)", lines.retirement],
            ["FICA (7.65%)", lines.fica],
            ["Fully Burdened Employee Cost", lines.annualCost],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt>{label}</dt>
              <dd className="font-medium tabular-nums">
                {money(Number(value))}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-dense">
          {positionAnnualCost(position) == null
            ? "Select a job grade to calculate compensation."
            : `Existing ungraded annual cost: ${money(positionAnnualCost(position)!)}. Preserved until a grade is selected.`}
        </p>
      )}
    </section>
  );
}
