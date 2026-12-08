"use client";
import { Fragment, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DeleteRecordButton } from "./delete-record-button";
import { MultiSelect } from "@/components/ui/multi-select";
import { ProductOptionsEditor } from "./product-options-editor";
import { CapabilityOutcomesEditor } from "./capability-outcomes-editor";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
export type { FieldValue } from "@/lib/domain/planning";
import type { FieldValue } from "@/lib/domain/planning";
import { levelName } from "@/lib/domain/maturity";
export type FieldSpec = {
  key: string;
  label: string;
  type?:
    | "text"
    | "textarea"
    | "number"
    | "select"
    | "multi"
    | "checkbox"
    | "date"
    | "products"
    | "maturity";
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: { id: string; label: string; hint?: string }[];
  help?: string;
  numeric?: boolean;
  placeholder?: string;
  /** Label that depends on the current values (for example the work's stage). */
  labelFor?: (values: Record<string, FieldValue>) => string;
  /** Show the field only when this returns true for the current values. */
  visible?: (values: Record<string, FieldValue>) => boolean;
  /** Displayed value derived from several stored fields. */
  read?: (values: Record<string, FieldValue>) => FieldValue;
  /** Stored fields written when the value changes. */
  write?: (value: FieldValue) => Record<string, FieldValue>;
  capabilityReference?: {
    id: string;
    label: string;
    current: number | null;
    target: number | null;
  }[];
};
export type RecordDraft = {
  kind: string;
  id?: string;
  revision?: string;
  values: Record<string, FieldValue>;
};
const editorHelp: Record<string, string> = {
  responsibility:
    "Describe ongoing work and who is accountable. Link the capability and requirement drivers so the same responsibility can support multiple planning decisions.",
  issue:
    "Describe a specific capability gap and why it matters. Ownership comes from the capability; link the improvements that would address it.",
  initiative:
    "Describe the work and what it needs: team effort, technology, new positions and prerequisites. Timing and priority are decided in Planning & Funding; record committed dates only for approved or in-progress work. Completion does not change assessed maturity.",
  technology:
    "Describe a technology need or a specific product. Compare candidates, then record selection, purchase and deployment separately. Portfolio state controls baseline versus proposed spending; selecting a product does not approve funding.",
  activity:
    "Record one unique work activity using sourced estimates. Volume, frequency, and effort determine annual demand; map it to a responsibility without entering the same work again for each capability.",
  assignment:
    "Allocate productive time from an authoritative position to a responsibility for a defined date range. Use sourced paid and productive hours; vacant positions supply no actual capacity.",
  constraint:
    "Record a coverage, continuity, expertise, or separation requirement. Explain its source. These constraints are evaluated separately from workload-derived staffing demand.",
  skill:
    "Record a position's assessed knowledge or skill. NICE mappings describe work and expertise; they do not prescribe a headcount.",
  scenario:
    "Create one funding alternative. After saving, use Include / defer resource to choose shared improvements, positions, and technology with scenario-specific timing.",
  item: "Choose a shared improvement or resource for this scenario and set its inclusion and timing. This changes this scenario's plan, not the shared baseline record.",
  target:
    "Set the intended capability maturity for one year in this scenario. A planning target does not change the current assessment.",
  budget:
    "Enter the sourced funding limit for one scenario year. Costs above it remain visible as a funding constraint.",
  cost: "Add a distinct sourced cost or savings line. Reuse one cost identity for one expense; do not duplicate a position or technology cost already included through a resource.",
};
const deleteWarning: Record<string, string> = {
  initiative: "Its scenario inclusions and cost lines are deleted too.",
  technology: "Its scenario inclusions and cost lines are deleted too.",
  scenario: "Its inclusions, yearly targets and budgets are deleted too.",
  objective: "Linked capabilities, improvements and deficiencies stay.",
};
const editorNoun: Record<string, string> = {
  issue: "deficiency",
  initiative: "improvement",
  activity: "work activity",
  assignment: "capacity assignment",
  constraint: "workforce constraint",
  skill: "skill observation",
  item: "scenario item",
  target: "planning target",
  cost: "cost line",
};
/** "Edit improvement", "Add cost line": planner words, not record kinds. */
export const editorTitle = (kind: string, editing: boolean) =>
  `${editing ? "Edit" : "Add"} ${editorNoun[kind] ?? kind}`;
export function RecordEditor({
  draft,
  fields,
  title,
  endpoint,
  onClose,
  onSaved,
  children,
  readOnly = false,
  deletable = true,
  onDeleted,
  extra,
  extraBody,
  saveDisabledReason,
  hideCompensation = false,
}: {
  draft: RecordDraft;
  fields: FieldSpec[];
  title: string;
  endpoint: string;
  onClose: () => void;
  onSaved: () => void;
  children?: React.ReactNode;
  readOnly?: boolean;
  /** Show a Delete action for saved records (default); the endpoint must accept DELETE. */
  deletable?: boolean;
  onDeleted?: () => void;
  /** Additional controls rendered inside the form after the standard fields. */
  extra?: React.ReactNode;
  /** Additional top-level properties sent with the save request. */
  saveDisabledReason?: string;
  hideCompensation?: boolean;
  extraBody?: Record<string, unknown>;
}) {
  const fieldPrefix = useId();
  const [values, setValues] = useState(draft.values);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;
  const [error, setError] = useState("");
  function set(key: string, value: FieldValue) {
    setValues((v) => ({
      ...v,
      [key]: value,
      ...(draft.kind === "initiative" && key === "capabilityIds"
        ? {
            capabilityOutcomes:
              (
                v.capabilityOutcomes as
                  | import("@/lib/domain/planning").CapabilityOutcome[]
                  | undefined
              )?.filter((o) => (value as string[]).includes(o.capabilityId)) ??
              [],
            enhancementCapabilityIds: (
              (v.enhancementCapabilityIds as string[]) ?? []
            ).filter((id) => (value as string[]).includes(id)),
          }
        : {}),
    }));
  }
  async function save() {
    if (saveDisabledReason) {
      setError(saveDisabledReason);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(
        `${endpoint}${draft.id ? `/${draft.id}` : ""}`,
        {
          method: draft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: draft.kind,
            values,
            ...(draft.id ? { revision: draft.revision } : {}),
            ...extraBody,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Save failed");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }
  const sections: Record<string, string> = {
    ownerId: "Accountability",
    startDate: "Schedule",
    capabilityIds: "Relationships",
    scenarioId: "Plan relationship",
    methodVersionId: "Planning assumptions",
    identity: "Cost identity and classification",
    ...(draft.kind === "technology"
      ? {
          recordType: "Need and product identity",
          state: "Portfolio and purchase",
          decision: "Investment and deployment",
          maintenanceHoursPerMonth: "Ongoing resource demand",
          productOptions: "Product evaluation and costs",
        }
      : {}),
  };
  const wide = (f: FieldSpec) =>
    f.type === "textarea" ||
    f.type === "multi" ||
    f.type === "products" ||
    f.type === "maturity" ||
    f.key === "title";
  const helpId = (f: FieldSpec) =>
    f.help ? `${fieldPrefix}-${f.key}-help` : undefined;
  const visibleFields = fields
    .map((f) => (f.labelFor ? { ...f, label: f.labelFor(values) } : f))
    .filter(
      (f) =>
        (!f.visible || f.visible(values)) &&
        !(
          hideCompensation &&
          draft.kind === "cost" &&
          (values.positionId ||
            draft.values.positionId ||
            String(values.identity ?? "").startsWith("position:")) &&
          ["amount", "escalationPercent"].includes(f.key)
        ),
    );
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <SheetContent className="gap-0 p-0 data-[side=right]:w-[760px] data-[side=right]:sm:max-w-[760px]">
        <header className="border-b px-7 pt-6 pb-5 pr-14">
          <SheetTitle className="text-section font-semibold">
            {title}
          </SheetTitle>
          <SheetDescription className="mt-1.5 max-w-[60ch] text-dense text-muted-foreground">
            {editorHelp[draft.kind] ??
              "Maintain planning facts and relationships. Save changes to the shared workspace."}
          </SheetDescription>
        </header>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-7 py-6">
            {children}
            <fieldset
              disabled={readOnly || busy}
              className="grid min-w-0 grid-cols-2 gap-x-5 gap-y-5"
            >
              {visibleFields.map((f) => (
                <Fragment key={f.key}>
                  {sections[f.key] && (
                    <h3 className="col-span-2 mt-2 border-t pt-6 text-meta font-semibold text-muted-foreground">
                      {sections[f.key]}
                    </h3>
                  )}
                  <div className={cn("min-w-0", wide(f) && "col-span-2")}>
                    {f.type === "maturity" ? (
                      <CapabilityOutcomesEditor
                        key={JSON.stringify([draft.id, values.capabilityIds])}
                        commitMode="form"
                        values={values}
                        capabilities={f.capabilityReference ?? []}
                        disabled={readOnly || busy}
                        onChange={(patch) =>
                          setValues((v) => ({ ...v, ...patch }))
                        }
                      />
                    ) : f.type === "products" ? (
                      <ProductOptionsEditor
                        options={values.productOptions}
                        selected={values.selectedOption}
                        onChange={(productOptions, selectedOption) =>
                          setValues((v) => ({
                            ...v,
                            productOptions,
                            selectedOption,
                          }))
                        }
                      />
                    ) : f.type === "multi" ? (
                      <div>
                        <FieldLabel>{f.label}</FieldLabel>
                        <MultiSelect
                          label={f.label}
                          options={(f.options ?? []).filter(
                            (o) =>
                              f.key !== "maturityPrerequisiteIds" ||
                              o.id !== draft.id,
                          )}
                          value={(values[f.key] as string[]) ?? []}
                          onChange={(next) => set(f.key, next)}
                          disabled={readOnly || busy}
                          describedBy={helpId(f)}
                        />
                      </div>
                    ) : f.type === "checkbox" ? (
                      <label className="flex h-full items-center gap-2.5 pt-6 text-body text-foreground">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          aria-describedby={helpId(f)}
                          checked={!!values[f.key]}
                          onChange={(e) => set(f.key, e.target.checked)}
                        />
                        {f.label}
                      </label>
                    ) : (
                      <label className="block">
                        <FieldLabel>
                          {f.label}
                          {f.required && (
                            <span aria-hidden="true" className="text-critical">
                              {" "}
                              *
                            </span>
                          )}
                        </FieldLabel>
                        {f.capabilityReference
                          ?.filter((c) =>
                            ((values.capabilityIds as string[]) ?? []).includes(
                              c.id,
                            ),
                          )
                          .map((c) => (
                            <span
                              key={c.id}
                              className="mb-1 block text-meta font-normal text-muted-foreground"
                            >
                              {c.label}: assessed {c.current ?? "Not assessed"}{" "}
                              ({levelName(c.current)}); target{" "}
                              {c.target ?? "Not set"}.
                            </span>
                          ))}
                        {f.type === "textarea" ? (
                          <textarea
                            className="form-input min-h-20 resize-y leading-relaxed [field-sizing:content]"
                            aria-describedby={helpId(f)}
                            required={f.required}
                            maxLength={
                              draft.kind === "responsibility" &&
                              f.key === "description"
                                ? 16000
                                : 4000
                            }
                            rows={3}
                            placeholder={f.placeholder}
                            value={String(values[f.key] ?? "")}
                            onChange={(e) => set(f.key, e.target.value || null)}
                          />
                        ) : f.type === "select" ? (
                          <select
                            aria-label={
                              f.key === "expectedMaturity" ? f.label : undefined
                            }
                            className="form-input h-9"
                            aria-describedby={helpId(f)}
                            required={f.required}
                            value={String(
                              (f.read ? f.read(values) : values[f.key]) ?? "",
                            )}
                            onChange={(e) => {
                              const value =
                                e.target.value === ""
                                  ? null
                                  : f.numeric
                                    ? Number(e.target.value)
                                    : e.target.value;
                              if (f.write) {
                                const patch = f.write(value);
                                setValues((v) => ({ ...v, ...patch }));
                              } else set(f.key, value);
                            }}
                          >
                            <option value="">
                              {f.placeholder ?? "Not set"}
                            </option>
                            {f.options?.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.hint ? `${o.label} — ${o.hint}` : o.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            className="form-input h-9"
                            aria-describedby={helpId(f)}
                            type={
                              f.type === "number"
                                ? "number"
                                : f.type === "date"
                                  ? "date"
                                  : "text"
                            }
                            required={f.required}
                            min={f.min}
                            max={f.max}
                            step={f.step ?? 1}
                            maxLength={f.type === "number" ? undefined : 150}
                            placeholder={f.placeholder}
                            value={String(values[f.key] ?? "")}
                            onChange={(e) =>
                              set(
                                f.key,
                                f.type === "number"
                                  ? e.target.value === ""
                                    ? null
                                    : Number(e.target.value)
                                  : f.type === "date" && !e.target.value
                                    ? null
                                    : e.target.value,
                              )
                            }
                          />
                        )}
                      </label>
                    )}
                    {f.help && (
                      <p
                        id={helpId(f)}
                        className="mt-1.5 text-meta text-muted-foreground"
                      >
                        {f.help}
                      </p>
                    )}
                  </div>
                </Fragment>
              ))}
              {extra && <div className="col-span-2">{extra}</div>}
            </fieldset>
          </div>
          <footer className="flex items-center gap-2 border-t bg-popover px-7 py-4">
            {deletable && !readOnly && draft.id && (
              <DeleteRecordButton
                url={`${endpoint}/${draft.id}`}
                body={{ kind: draft.kind, revision: draft.revision }}
                label={editorNoun[draft.kind] ?? draft.kind}
                warning={deleteWarning[draft.kind]}
                disabled={busy}
                onBusy={setDeleting}
                onError={setError}
                onDeleted={onDeleted ?? onSaved}
              />
            )}
            <div className="ml-auto flex items-center gap-3">
              {error ? (
                <p role="alert" className="max-w-80 text-dense text-critical">
                  {error}
                </p>
              ) : saveDisabledReason ? (
                <p className="max-w-80 text-dense text-caution">
                  {saveDisabledReason}
                </p>
              ) : null}
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onClose}
              >
                {readOnly ? "Close" : "Cancel"}
              </Button>
              {!readOnly && (
                <Button type="submit" disabled={busy || !!saveDisabledReason}>
                  {saving ? "Saving…" : draft.id ? "Save changes" : "Create"}
                </Button>
              )}
            </div>
          </footer>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="mb-1.5 block text-meta font-medium text-foreground">
      {children}
    </span>
  );
}
