"use client";
import type { PositionView } from "@/lib/domain/workforce";
import { statusLabel } from "@/lib/domain/position-status";

type LeadPosition = Pick<PositionView, "id" | "title" | "status" | "pillarId">;

export function leadPositionLabel(
  position: LeadPosition,
  pillars: { id: string; name: string }[],
) {
  return `${position.title} · ${statusLabel(position.status)} · ${pillars.find((p) => p.id === position.pillarId)?.name ?? "No pillar"}`;
}

/** Leadership does not allocate the position's capacity or change its team. */
export function TeamLeadSelect({
  value,
  onChange,
  positions,
  pillars,
  legacyLead,
  ...props
}: {
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  positions: LeadPosition[];
  pillars: { id: string; name: string }[];
  legacyLead?: string | null;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <select
      {...props}
      value={value === undefined && legacyLead ? "__legacy__" : (value ?? "")}
      onChange={(e) => onChange(e.target.value || null)}
    >
      {value === undefined && legacyLead && (
        <option value="__legacy__" disabled>
          {legacyLead} (previous person assignment)
        </option>
      )}
      <option value="">No lead</option>
      {positions
        .filter((p) => p.status !== "eliminated" || p.id === value)
        .map((p) => (
          <option key={p.id} value={p.id}>
            {leadPositionLabel(p, pillars)}
            {positions.some(
              (other) => other.id !== p.id && other.title === p.title,
            )
              ? ` · ${p.id.slice(-8)}`
              : ""}
          </option>
        ))}
    </select>
  );
}
