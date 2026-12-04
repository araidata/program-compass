"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  coverageOptions,
  riskOptions,
  priorityOptions,
} from "@/lib/domain/capability-assessment";
import { cn } from "@/lib/utils";
import { byGroup, gap, type CapabilityView } from "@/lib/domain/capabilities";
import { MaturityBar } from "@/components/analytics/visuals";
import { RatingInput } from "./rating-input";
import { GapValue, ReviewBadge } from "./format";
import { useMethods } from "@/components/planning/method-provider";
import type { CapabilityPatch } from "./capability-workspace";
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
      {high ? (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-1.5 size-1.5 rounded-full",
            value === "Critical" ? "bg-critical" : "bg-caution",
          )}
        />
      ) : null}
      <select
        aria-label={label}
        title={`${value ?? "Not recorded"}${definition ? `: ${definition}` : ""}`}
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(
          "h-7 w-full min-w-0 appearance-none truncate rounded-md border border-transparent bg-transparent pr-4 text-dense transition-colors",
          high ? "pl-4" : "pl-1.5",
          empty ? "text-subtle-foreground" : "text-foreground",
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

/**
 * Assessment grid: capabilities grouped by function. Current maturity is a
 * keyboard radio scale (0–5 types the level, Shift+0–5 sets target, ↑/↓ move
 * rows, Enter opens detail); planning dimensions are quiet inline selects.
 * Every change autosaves through the workspace queue.
 */
export function AssessmentView({
  items,
  canEdit,
  now,
  selectedId,
  onOpen,
  onUpdate,
}: {
  items: CapabilityView[];
  canEdit: boolean;
  now: Date;
  selectedId?: string | null;
  onOpen: (id: string) => void;
  onUpdate: (id: string, patch: CapabilityPatch) => void;
}) {
  const { levels } = useMethods();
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
    "sticky top-0 z-10 h-9 border-b bg-card px-2 text-meta font-medium text-muted-foreground";
  return (
    <div className="rounded-lg border bg-card">
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-dense">
        <thead className="[&_th]:top-12">
          <tr>
            <th scope="col" className={cn(head, "rounded-tl-lg pl-4")}>
              Capability
            </th>
            <th scope="col" className={head} style={{ width: 146 }}>
              Current
            </th>
            <th scope="col" className={head} style={{ width: 92 }}>
              Target
            </th>
            <th
              scope="col"
              className={cn(head, "hidden min-[1440px]:table-cell")}
              style={{ width: 120 }}
            >
              Profile
            </th>
            <th
              scope="col"
              className={cn(head, "text-right")}
              style={{ width: 40 }}
            >
              Gap
            </th>
            <th scope="col" className={head} style={{ width: 92 }}>
              Coverage
            </th>
            <th scope="col" className={head} style={{ width: 80 }}>
              Risk
            </th>
            <th scope="col" className={head} style={{ width: 80 }}>
              Priority
            </th>
            <th
              scope="col"
              className={cn(head, "rounded-tr-lg pr-4")}
              style={{ width: 128 }}
            >
              Accountable · review
            </th>
          </tr>
        </thead>
        {groups.length === 0 ? <EmptyRows colSpan={8} /> : null}
        {groups.map((entry) => {
          const hidden = collapsed.has(entry.key);
          const rows = items.filter((item) => item.groupCode === entry.key);
          return (
            <tbody key={entry.key}>
              <tr>
                <th
                  scope="rowgroup"
                  colSpan={8}
                  className="h-9 border-b border-hairline bg-muted/50 px-2 text-left font-normal"
                >
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggle(entry.key)}
                      aria-expanded={!hidden}
                      aria-label={`${hidden ? "Expand" : "Collapse"} ${entry.name}`}
                      className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-dense font-semibold text-foreground hover:bg-hover"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "size-3.5 text-subtle-foreground transition-transform",
                          hidden && "-rotate-90",
                        )}
                      />
                      {entry.name}
                    </button>
                    <span className="text-meta text-muted-foreground tabular">
                      {entry.count} · avg{" "}
                      {entry.averageCurrent?.toFixed(1) ?? "—"} →{" "}
                      {entry.averageTarget?.toFixed(1) ?? "—"}
                      {entry.belowTarget
                        ? ` · ${entry.belowTarget} below target`
                        : ""}
                    </span>
                    <MaturityBar
                      current={entry.averageCurrent}
                      target={entry.averageTarget}
                      size="sm"
                      className="ml-auto w-40 max-w-40 min-w-0"
                    />
                  </span>
                </th>
                <td
                  aria-hidden="true"
                  className="hidden border-b border-hairline bg-muted/50 min-[1440px]:table-cell"
                />
              </tr>
              {rows.map((item) => {
                const index = row++;
                if (hidden) return null;
                const selected = item.id === selectedId;
                const owner =
                  item.ownerPersonName ??
                  item.accountableFunctionName ??
                  item.operationalOwner;
                const cell = "border-b border-hairline px-2 py-1";
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      "group/row transition-colors duration-100",
                      selected ? "bg-selected" : "hover:bg-hover/60",
                      !item.applicable && "text-muted-foreground",
                    )}
                  >
                    <td className={cn(cell, "pl-4")}>
                      <button
                        type="button"
                        onClick={() => onOpen(item.id)}
                        title={item.name}
                        className="flex w-full min-w-0 items-baseline gap-2 rounded-sm text-left"
                      >
                        <span className="w-11 shrink-0 font-mono text-meta text-muted-foreground">
                          {item.code}
                        </span>
                        <span className="truncate font-medium text-foreground group-hover/row:underline group-hover/row:decoration-border group-hover/row:underline-offset-2">
                          {item.name}
                        </span>
                      </button>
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
                              label={`Current maturity for ${item.code} ${item.name}`}
                              column="current"
                              row={index}
                              onOpen={() => onOpen(item.id)}
                            />
                          ) : (
                            <ReadOnlyLevel value={item.currentLevel} />
                          )}
                        </td>
                        <td className={cell}>
                          {canEdit ? (
                            <span className="relative flex items-center">
                              <select
                                aria-label={`Target maturity for ${item.code} ${item.name}`}
                                title={
                                  item.targetLevel == null
                                    ? "Not Assessed"
                                    : levels.find(
                                        (l) => l.level === item.targetLevel,
                                      )?.definition
                                }
                                className={cn(
                                  "h-7 w-full min-w-0 cursor-pointer appearance-none rounded-md border border-transparent bg-transparent pr-1 pl-1.5 text-dense tabular transition-colors hover:border-input hover:bg-card focus-visible:border-ring focus-visible:bg-card",
                                  item.targetLevel == null
                                    ? "text-subtle-foreground"
                                    : "text-foreground",
                                )}
                                value={item.targetLevel ?? ""}
                                onChange={(e) =>
                                  onUpdate(item.id, {
                                    targetLevel:
                                      e.target.value === ""
                                        ? null
                                        : Number(e.target.value),
                                  })
                                }
                              >
                                <option value="" aria-label="Not Assessed">
                                  —
                                </option>
                                {levels.map((l) => (
                                  <option
                                    key={l.level}
                                    value={l.level}
                                    title={l.definition}
                                  >
                                    {l.level} {l.name}
                                  </option>
                                ))}
                              </select>
                            </span>
                          ) : (
                            <ReadOnlyLevel value={item.targetLevel} />
                          )}
                        </td>
                        <td
                          className={cn(cell, "hidden min-[1440px]:table-cell")}
                        >
                          <MaturityBar
                            current={item.currentLevel}
                            target={item.targetLevel}
                            size="sm"
                          />
                        </td>
                        <td className={cn(cell, "text-right tabular")}>
                          <GapValue value={gap(item)} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td
                          colSpan={2}
                          className={cn(cell, "text-meta italic")}
                        >
                          Not applicable to this organization
                        </td>
                        <td
                          className={cn(cell, "hidden min-[1440px]:table-cell")}
                        />
                        <td className={cell} />
                      </>
                    )}
                    <td className={cn(cell, "px-1")}>
                      <CellSelect
                        label={"Coverage for " + item.code}
                        value={item.coverage}
                        options={coverageOptions}
                        optional
                        disabled={!canEdit}
                        onChange={(v) => onUpdate(item.id, { coverage: v })}
                      />
                    </td>
                    <td className={cn(cell, "px-1")}>
                      <CellSelect
                        label={"Risk for " + item.code}
                        value={item.riskExposure ?? "Not Assessed"}
                        options={riskOptions}
                        emptyValues={["Not Assessed"]}
                        emphasis
                        disabled={!canEdit}
                        onChange={(v) =>
                          onUpdate(item.id, { riskExposure: v! })
                        }
                      />
                    </td>
                    <td className={cn(cell, "px-1")}>
                      <CellSelect
                        label={"Priority for " + item.code}
                        value={item.planningPriority ?? "Not Assigned"}
                        options={priorityOptions}
                        emptyValues={["Not Assigned"]}
                        emphasis
                        disabled={!canEdit}
                        onChange={(v) =>
                          onUpdate(item.id, { planningPriority: v! })
                        }
                      />
                    </td>
                    <td className={cn(cell, "pr-4")}>
                      <span
                        className={cn(
                          "block truncate text-dense",
                          owner ? "text-foreground" : "text-subtle-foreground",
                        )}
                      >
                        {owner ?? "Unassigned"}
                      </span>
                      <ReviewBadge capability={item} now={now} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
      <p className="px-4 py-2.5 text-meta text-muted-foreground">
        {canEdit ? (
          <>
            Focus a rating and type <Key>0</Key>–<Key>5</Key> for current,{" "}
            <Key>Shift</Key>+digit for target. <Key>↑</Key> <Key>↓</Key> move
            rows, <Key>Backspace</Key> clears, <Key>Enter</Key> opens detail.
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
