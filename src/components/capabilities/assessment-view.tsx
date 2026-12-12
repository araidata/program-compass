"use client";
import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { riskOptions } from "@/lib/domain/capability-assessment";
import { cn } from "@/lib/utils";
import { byGroup, gap, type CapabilityView } from "@/lib/domain/capabilities";
import { RatingInput } from "./rating-input";
import { useMethods } from "@/components/planning/method-provider";
import type { CapabilityPatch } from "./capability-workspace";
import { DomainDetail, type PanelTab } from "./domain-detail";
import type { DomainLinks } from "./domain-links";
import { EmptyRows } from "./empty-rows";
import { levelFill, levelInk } from "@/lib/domain/maturity";

const HIGH = new Set(["High", "Critical"]);

/**
 * Quiet inline select: reads as text until hovered or focused, opens the
 * native list on click or keyboard. Risk and priority show a semantic dot
 * only for High/Critical so the column stays scannable.
 */
function CellSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  optional = false,
  emptyValues = [],
  emphasis = false,
}: {
  label: string;
  value: string | null | undefined;
  options: readonly { value: string; definition: string }[];
  onChange: (value: string | null) => void;
  disabled?: boolean;
  optional?: boolean;
  emptyValues?: string[];
  emphasis?: boolean;
}) {
  const empty = value == null || emptyValues.includes(value);
  const high = emphasis && value != null && HIGH.has(value);
  const definition = options.find((o) => o.value === value)?.definition;
  return (
    <span className="relative flex items-center">
      <select
        aria-label={label}
        title={`${value ?? "Not recorded"}${definition ? `: ${definition}` : ""}`}
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(
          "h-7 w-full min-w-0 appearance-none truncate rounded-md border border-transparent bg-transparent pr-4 pl-1.5 text-dense transition-colors",
          empty ? "text-subtle-foreground" : "text-foreground",
          high &&
            (value === "Critical"
              ? "bg-critical-subtle font-medium text-critical"
              : "bg-caution-subtle font-medium text-caution"),
          !disabled &&
            "cursor-pointer hover:border-input hover:bg-card focus-visible:border-ring focus-visible:bg-card",
          disabled && "cursor-default",
        )}
      >
        {optional && (
          <option value="" aria-label="Not recorded">
            —
          </option>
        )}
        {options.map((o) => (
          <option
            key={o.value}
            value={o.value}
            title={`${o.value}: ${o.definition}`}
            aria-label={o.value}
          >
            {emptyValues.includes(o.value) ? "—" : o.value}
          </option>
        ))}
      </select>
      {!disabled ? (
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-1 size-3 text-subtle-foreground opacity-0 transition-opacity [span:hover>&]:opacity-100"
        />
      ) : null}
    </span>
  );
}

function TargetCell({
  item,
  canEdit,
  onUpdate,
}: {
  item: CapabilityView;
  canEdit: boolean;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
}) {
  const { levels, levelName } = useMethods();
  const value = item.targetLevel;
  return (
    <span className="relative inline-flex max-w-full items-center gap-2 rounded-md px-1 py-0.5 has-[select:hover]:bg-hover has-[select:focus-visible]:ring-2 has-[select:focus-visible]:ring-ring">
      {value == null ? (
        <span className="text-subtle-foreground">—</span>
      ) : (
        <>
          <span className="grid h-6 w-[22px] shrink-0 place-items-center rounded-[4px] bg-foreground/10 text-meta font-bold tabular">
            {value}
          </span>
          <span className="truncate text-muted-foreground">
            {levelName(value)}
          </span>
        </>
      )}
      {canEdit ? (
        <select
          aria-label={`Target maturity for ${item.name}`}
          title={
            value == null
              ? "Not Assessed"
              : levels.find((l) => l.level === value)?.definition
          }
          className="absolute inset-0 cursor-pointer opacity-0"
          value={value ?? ""}
          onChange={(e) =>
            onUpdate(item.id, {
              targetLevel:
                e.target.value === "" ? null : Number(e.target.value),
            })
          }
        >
          <option value="">Not Assessed</option>
          {levels.map((l) => (
            <option key={l.level} value={l.level}>
              {l.level} {l.name}
            </option>
          ))}
        </select>
      ) : null}
    </span>
  );
}

function GapCell({ item }: { item: CapabilityView }) {
  const value = gap(item);
  if (value == null) return <span className="text-subtle-foreground">—</span>;
  if (value > 0)
    return (
      <span className="font-medium text-caution">
        {value} level{value === 1 ? "" : "s"} below
      </span>
    );
  if (value < 0)
    return <span className="font-medium text-link">Above target</span>;
  return <span className="font-medium text-positive">At target</span>;
}

/**
 * Assessment grid: domains grouped by section. Current maturity is a keyboard
 * radio scale (0–6 types the level, Shift+0–6 sets target, ↑/↓ move rows,
 * Enter expands the row). Selecting a row expands it inline; full editing stays
 * in the domain panel. Every change autosaves through the workspace queue.
 */
export function AssessmentView({
  items,
  canEdit,
  expandedId,
  links,
  onToggle,
  onEdit,
  onUpdate,
}: {
  items: CapabilityView[];
  canEdit: boolean;
  expandedId?: string | null;
  links: DomainLinks;
  onToggle: (id: string) => void;
  onEdit: (id: string, tab: PanelTab) => void;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const groups = byGroup(items).filter((entry) =>
    items.some((item) => item.groupCode === entry.key),
  );
  const toggle = (key: string) =>
    setCollapsed((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  let row = 0;
  const head =
    "sticky top-0 z-10 h-9 border-b bg-card px-2 text-[11px] font-semibold tracking-wider text-subtle-foreground uppercase";
  return (
    <div className="rounded-lg border bg-card">
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-dense">
        <thead className="[&_th]:top-12">
          <tr>
            <th scope="col" className={cn(head, "rounded-tl-lg pl-4")}>
              Domain
            </th>
            <th scope="col" className={head} style={{ width: 128 }}>
              Exposure
            </th>
            <th scope="col" className={head} style={{ width: 196 }}>
              Current maturity
            </th>
            <th scope="col" className={head} style={{ width: 168 }}>
              Target
            </th>
            <th
              scope="col"
              className={cn(head, "rounded-tr-lg pr-4")}
              style={{ width: 140 }}
            >
              Gap
            </th>
          </tr>
        </thead>
        {groups.length === 0 ? <EmptyRows colSpan={5} /> : null}
        {groups.map((entry) => {
          const hidden = collapsed.has(entry.key);
          const rows = items.filter((item) => item.groupCode === entry.key);
          return (
            <tbody key={entry.key}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={5}
                  className="border-y border-border bg-foreground/[0.07] px-3 py-2 text-left font-normal shadow-[inset_4px_0_0_var(--primary)]"
                >
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggle(entry.key)}
                      aria-expanded={!hidden}
                      aria-label={`${hidden ? "Expand" : "Collapse"} ${entry.name}`}
                      className="flex items-center gap-2 rounded-md px-1 py-0.5 text-base font-bold tracking-tight text-foreground hover:bg-hover"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "size-4 transition-transform",
                          hidden && "-rotate-90",
                        )}
                      />
                      {entry.name}
                    </button>
                    <span className="ml-auto flex gap-4 text-meta text-muted-foreground tabular">
                      <span>
                        <b className="text-foreground">{entry.count}</b> domains
                      </span>
                      <span>
                        avg{" "}
                        <b className="text-foreground">
                          {entry.averageCurrent?.toFixed(1) ?? "—"}
                        </b>{" "}
                        → {entry.averageTarget?.toFixed(1) ?? "—"}
                      </span>
                      <span>
                        <b className="text-foreground">{entry.belowTarget}</b>{" "}
                        below target
                      </span>
                    </span>
                  </span>
                </th>
              </tr>
              {rows.map((item) => {
                const index = row++;
                if (hidden) return null;
                const expanded = item.id === expandedId;
                const deficiencies = links.deficiencies(item.id).length;
                const cell = "border-b border-hairline px-2 py-1.5";
                return (
                  <Fragment key={item.id}>
                    <tr
                      className={cn(
                        "group/row transition-colors duration-100",
                        expanded ? "bg-selected" : "hover:bg-hover/60",
                        !item.applicable && "text-muted-foreground",
                      )}
                    >
                      <td
                        className={cn(
                          cell,
                          "pl-3",
                          expanded &&
                            "border-b-transparent shadow-[inset_3px_0_0_var(--primary)]",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onToggle(item.id)}
                          aria-expanded={expanded}
                          aria-label={item.name}
                          title={item.name}
                          className="flex w-full min-w-0 items-center gap-2 rounded-sm text-left"
                        >
                          <ChevronRight
                            aria-hidden="true"
                            className={cn(
                              "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
                              expanded && "rotate-90 text-primary",
                            )}
                          />
                          <span className="truncate font-medium text-foreground group-hover/row:underline group-hover/row:decoration-border group-hover/row:underline-offset-2">
                            {item.name}
                          </span>
                          {deficiencies ? (
                            <span
                              className="shrink-0 rounded-full bg-critical-subtle px-1.5 text-[11px] font-semibold text-critical"
                              title={`${deficiencies} open deficienc${deficiencies === 1 ? "y" : "ies"}`}
                            >
                              {deficiencies}
                            </span>
                          ) : null}
                        </button>
                      </td>
                      <td className={cn(cell, "px-1")}>
                        <CellSelect
                          label={"Risk for " + item.name}
                          value={
                            item.assessedRiskExposure ??
                            item.riskExposure ??
                            "Not Assessed"
                          }
                          options={riskOptions}
                          emptyValues={["Not Assessed"]}
                          emphasis
                          disabled={!canEdit}
                          onChange={(v) =>
                            onUpdate(item.id, { riskExposure: v! })
                          }
                        />
                      </td>
                      {item.applicable ? (
                        <>
                          <td className={cn(cell, "px-1")}>
                            {canEdit ? (
                              <RatingInput
                                value={item.currentLevel}
                                onChange={(value) =>
                                  onUpdate(item.id, { currentLevel: value })
                                }
                                onTarget={(value) =>
                                  onUpdate(item.id, { targetLevel: value })
                                }
                                label={`Current maturity for ${item.name}`}
                                column="current"
                                row={index}
                                onOpen={() => onToggle(item.id)}
                              />
                            ) : (
                              <ReadOnlyLevel value={item.currentLevel} />
                            )}
                          </td>
                          <td className={cell}>
                            <TargetCell
                              item={item}
                              canEdit={canEdit}
                              onUpdate={onUpdate}
                            />
                          </td>
                          <td className={cn(cell, "pr-4")}>
                            <GapCell item={item} />
                          </td>
                        </>
                      ) : (
                        <td
                          colSpan={3}
                          className={cn(cell, "pr-4 text-meta italic")}
                        >
                          Not applicable to this organization
                        </td>
                      )}
                    </tr>
                    {expanded ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="border-b border-border bg-selected px-3 pb-3.5 shadow-[inset_3px_0_0_var(--primary)]"
                        >
                          <DomainDetail
                            item={item}
                            links={links}
                            canEdit={canEdit}
                            onEdit={(tab) => onEdit(item.id, tab)}
                            onClose={() => onToggle(item.id)}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          );
        })}
      </table>
      <p className="px-4 py-2.5 text-meta text-muted-foreground">
        {canEdit ? (
          <>
            Focus a rating and type <Key>0</Key>–<Key>6</Key> for current,{" "}
            <Key>Shift</Key>+digit for target. <Key>↑</Key> <Key>↓</Key> move
            rows, <Key>Backspace</Key> clears, <Key>Enter</Key> expands the row.
            Changes save automatically. — means not recorded.
          </>
        ) : (
          "Read-only view. — means not recorded."
        )}
      </p>
    </div>
  );
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-sm border border-b-2 bg-card px-1 font-sans text-[11px] text-muted-foreground">
      {children}
    </kbd>
  );
}

function ReadOnlyLevel({ value }: { value: number | null }) {
  const { levelName } = useMethods();
  if (value == null)
    return <span className="text-subtle-foreground">Not assessed</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-[4px] text-meta font-semibold tabular",
          levelFill[value],
          levelInk[value],
        )}
      >
        {value}
      </span>
      <span className="truncate text-dense">{levelName(value)}</span>
    </span>
  );
}
