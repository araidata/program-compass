"use client";
import { TechnologyEditor } from "@/components/capabilities/improvements-tab";
import { useCapabilityPlanning } from "@/components/capabilities/use-capability-planning";
import { SaveIndicator } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import type { PlanningRow } from "@/lib/domain/planning";

/** Reuse the existing resource editor and save queue inside the shared window. */
export function InitiativeTechnology({
  initiative,
  canEdit,
}: {
  initiative: PlanningRow;
  canEdit: boolean;
}) {
  const planning = useCapabilityPlanning();
  const current =
    planning.data?.rows.find((row) => row.id === initiative.id) ?? initiative;
  const ids = (current.values.technologyIds as string[] | undefined) ?? [];
  const data = planning.data;
  if (!data)
    return <p role="status">{planning.error || "Loading technology…"}</p>;
  return (
    <div className="space-y-3 p-3">
      {ids.map((id) => {
        const row = data.rows.find(
          (candidate) => candidate.kind === "technology" && candidate.id === id,
        );
        return row ? (
          <TechnologyEditor
            key={id}
            row={row}
            planning={planning}
            editable={canEdit && !planning.readOnly}
            onUnlink={() =>
              void planning.update("initiative", initiative.id, {
                technologyIds: ids.filter((value) => value !== id),
              })
            }
          />
        ) : null;
      })}
      <SaveIndicator
        state={planning.saveState}
        message={planning.error ?? undefined}
      />
      {planning.saveState === "error" && (
        <Button variant="outline" onClick={() => void planning.retry()}>
          Retry technology save
        </Button>
      )}
    </div>
  );
}
