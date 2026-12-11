"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useScope } from "@/components/use-scope";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { withScope } from "@/lib/pillars";
import type {
  PlanObjective,
  ScenarioOutcome,
} from "@/lib/domain/scenario-outcome";
import { tally, type ScenarioView, type Tally } from "./scenario-view";

export type ScenarioAction =
  | "rename"
  | "duplicate"
  | "default"
  | "archive"
  | "delete"
  | "snapshot"
  | "export"
  | "advanced";

/** The row and editor menus; the editor's holds the less common actions too. */
export function ScenarioMenu({
  view,
  inside,
  editable,
  onAction,
}: {
  view: ScenarioView;
  inside?: boolean;
  editable: boolean;
  onAction: (action: ScenarioAction) => void;
}) {
  const router = useRouter();
  const scope = useScope();
  const historical = useSearchParams().get("cycle") !== null;
  const item = (action: ScenarioAction, label: string, className?: string) => (
    <MenuItem className={className} onClick={() => onAction(action)}>
      {label}
    </MenuItem>
  );
  if (!editable && !inside) return null;
  return (
    <Menu>
      <MenuTrigger
        className={inside ? "btn" : "ic"}
        aria-label={`More actions for ${view.title}`}
      >
        {inside ? "More" : <MoreHorizontal className="size-4" aria-hidden />}
      </MenuTrigger>
      <MenuContent className="min-w-[200px]">
        {editable && item("duplicate", "Duplicate")}
        {editable && !inside && item("rename", "Rename")}
        {editable &&
          !view.isDefault &&
          !view.archived &&
          item("default", "Make default")}
        {inside && editable && item("snapshot", "Save snapshot for reports")}
        {inside && item("export", "Export to spreadsheet")}
        {inside && editable && (
          <>
            {item("advanced", "Advanced settings")}
            {!historical && (
              <MenuItem
                onClick={() =>
                  router.push(
                    withScope(
                      `/assistant?${new URLSearchParams({
                        kind: "scenario",
                        recordId: view.id,
                        recordTitle: view.title,
                      })}`,
                      scope,
                    ),
                  )
                }
              >
                Ask Assistant
              </MenuItem>
            )}
          </>
        )}
        {editable && (
          <>
            <MenuSeparator />
            {item("archive", view.archived ? "Restore" : "Archive")}
            {item("delete", "Delete", "text-critical")}
          </>
        )}
      </MenuContent>
    </Menu>
  );
}

export function StatusMix({
  view,
  objectives,
  outcome,
}: {
  view: ScenarioView;
  objectives: PlanObjective[];
  outcome: ScenarioOutcome | null;
}) {
  const count = tally(view, objectives, outcome);
  return (
    <div className="mix" aria-hidden="true">
      {(["on-time", "late", "waiting", "no-fit"] as (keyof Tally)[])
        .filter((k) => count[k])
        .map((k) => (
          <i key={k} className={k} style={{ flex: count[k] }} />
        ))}
    </div>
  );
}

/** A checkbox that can also be partly ticked. */
export function TriCheckbox({
  state,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "checked"> & {
  state: "none" | "some" | "all";
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "some";
  }, [state]);
  return (
    <input ref={ref} type="checkbox" checked={state === "all"} {...props} />
  );
}

export function Dialog({
  title,
  wide,
  onClose,
  children,
}: {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : undefined}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}
