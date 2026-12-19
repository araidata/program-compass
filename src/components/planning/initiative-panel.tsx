"use client";
import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import { ImprovementFocus, type InitiativeSection } from "./improvement-focus";
import { InitiativeEditor } from "./initiative-editor";
import type { RecordDraft } from "./record-editor";
import type { RoadmapItem } from "./roadmap-model";

const InitiativeTechnology = dynamic(() =>
  import("./initiative-technology").then(
    (module) => module.InitiativeTechnology,
  ),
);

/** One slide-out for reading and editing an initiative. */
export function InitiativePanel({
  row,
  draft,
  section,
  data,
  items,
  link,
  canEdit,
  onOpen,
  onEdit,
  onCancelEdit,
  onClose,
  onSaved,
  onDeleted,
}: {
  row: PlanningRow | null;
  draft: RecordDraft | null;
  section?: InitiativeSection;
  data: PlanningData;
  items: RoadmapItem[];
  link: (href: string) => string;
  canEdit: boolean;
  onOpen: (row: PlanningRow) => void;
  onEdit: (row: PlanningRow, section?: InitiativeSection) => void;
  onCancelEdit: () => void;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}) {
  const [trail, setTrail] = useState<string[]>([]);
  const [leaving, setLeaving] = useState<"close" | "cancel" | null>(null);
  const [technologyOpen, setTechnologyOpen] = useState(false);
  const editor = useRef({ dirty: false, busy: false });
  const go = (to: "close" | "cancel") => {
    setLeaving(null);
    editor.current = { dirty: false, busy: false };
    // Without an overview behind it, cancelling an edit closes the panel.
    if (to === "cancel" && row) onCancelEdit();
    else {
      setTrail([]);
      setTechnologyOpen(false);
      onClose();
    }
  };
  const leave = (to: "close" | "cancel") => {
    if (draft && editor.current.busy) return;
    if (draft && editor.current.dirty) setLeaving(to);
    else go(to);
  };
  const previous = data.rows.find((r) => r.id === trail.at(-1));
  const objectives = row
    ? ((row.values.objectiveIds as string[] | undefined) ?? []).flatMap(
        (id) => data.options.objectives.find((o) => o.id === id)?.label ?? [],
      )
    : [];
  return (
    <Sheet
      open={!!row || !!draft}
      onOpenChange={(open) => {
        if (!open) leave("close");
      }}
    >
      <SheetContent className="gap-0 p-0 data-[side=right]:w-[min(1240px,88vw)] data-[side=right]:sm:max-w-none">
        {draft ? (
          <InitiativeEditor
            key={draft.id ?? "new"}
            draft={draft}
            efforts={
              data.rows.find((r) => r.id === draft.id)?.teamEfforts ?? []
            }
            section={section}
            data={data}
            items={items}
            readOnly={!canEdit}
            leaving={!!leaving}
            onState={(state) => {
              editor.current = state;
            }}
            onKeep={() => setLeaving(null)}
            onDiscard={() => leaving && go(leaving)}
            onCancel={() => leave("cancel")}
            onSaved={() => {
              setLeaving(null);
              onSaved();
            }}
            onDeleted={onDeleted}
          />
        ) : row ? (
          <>
            <header className="flex items-start gap-4 py-4 pr-14 pl-7">
              <div className="min-w-0 flex-1">
                <SheetDescription className="text-dense text-muted-foreground">
                  {previous && (
                    <button
                      type="button"
                      className="mr-3 font-medium text-link hover:underline"
                      aria-label={`Back to ${String(previous.values.title)}`}
                      onClick={() => {
                        setTrail((t) => t.slice(0, -1));
                        onOpen(previous);
                      }}
                    >
                      Back
                    </button>
                  )}
                  {objectives.join(", ") || "Strategic initiative"}
                </SheetDescription>
                <SheetTitle className="mt-0.5 text-[1.375rem] leading-[1.875rem] font-semibold tracking-tight text-balance">
                  {String(row.values.title ?? "Initiative")}
                </SheetTitle>
              </div>
              {canEdit && (
                <Button onClick={() => onEdit(row)}>Edit initiative</Button>
              )}
            </header>
            <div key={row.id} className="min-h-0 flex-1 overflow-y-auto px-7">
              <ImprovementFocus
                row={row}
                data={data}
                item={items.find((i) => i.row.id === row.id)}
                items={items}
                link={link}
                onEdit={canEdit ? (target) => onEdit(row, target) : undefined}
                onOpen={(next) => {
                  setTrail((t) => [...t, row.id]);
                  onOpen(next);
                }}
              />
              {Array.isArray(row.values.technologyIds) &&
                row.values.technologyIds.length > 0 && (
                  <details
                    className="pc-disclosure my-4"
                    open={technologyOpen}
                    onToggle={(event) =>
                      setTechnologyOpen(event.currentTarget.open)
                    }
                  >
                    <summary className="px-3 py-2 text-dense font-medium">
                      Technology and product candidates
                    </summary>
                    {technologyOpen && (
                      <InitiativeTechnology
                        initiative={row}
                        canEdit={canEdit}
                      />
                    )}
                  </details>
                )}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
