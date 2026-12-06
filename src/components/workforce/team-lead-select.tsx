"use client";
import type { PositionView } from "@/lib/domain/workforce";
import { statusLabel } from "@/lib/domain/position-status";

type LeadPosition = Pick<
  PositionView,
  "id" | "title" | "status" | "pillarId" | "teamId"
>;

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
  teamId,
  ...props
}: {
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  teamId?: string;
  positions: LeadPosition[];
  pillars: { id: string; name: string }[];
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <select
      {...props}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
    >
      <option value="">No lead</option>
      {positions
        .filter(
          (p) =>
            p.id === value ||
            (p.status !== "eliminated" && (!teamId || p.teamId === teamId)),
        )
        .map((p) => (
          <option key={p.id} value={p.id}>
            {leadPositionLabel(p, pillars)}
          </option>
        ))}
    </select>
  );
}
