"use client";
export function DimensionSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  optional = false,
  compact = false,
}: {
  label: string;
  value: string | null | undefined;
  options: readonly { value: string; definition: string }[];
  onChange: (value: string | null) => void;
  disabled?: boolean;
  optional?: boolean;
  compact?: boolean;
}) {
  const short: Record<string, string> = {
    "Not Assessed": "—",
    "Not Assigned": "—",
    "Not Applicable": "N/A",
    Unknown: "?",
    Substantial: "Most",
    Complete: "Full",
    Moderate: "Mod.",
    Critical: "Crit.",
  };
  return (
    <select
      aria-label={label}
      title={`${value ?? "Not recorded"}: ${options.find((o) => o.value === value)?.definition ?? label}`}
      className={
        compact
          ? "h-7 w-full min-w-0 max-w-[88px] rounded border bg-card px-1 text-[11px]"
          : "form-input h-8 py-0 text-[13px]"
      }
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value || null)}
    >
      {optional && (
        <option value="" aria-label="Not recorded">
          {compact ? "—" : "Not recorded"}
        </option>
      )}
      {options.map((o) => (
        <option
          key={o.value}
          value={o.value}
          title={`${o.value}: ${o.definition}`}
          aria-label={o.value}
        >
          {compact ? (short[o.value] ?? o.value) : o.value}
        </option>
      ))}
    </select>
  );
}
