"use client";

export function CompensationToggle({
  visible,
  onChange,
}: {
  visible: boolean;
  onChange: (visible: boolean) => void;
}) {
  return (
    <label className="print-hidden inline-flex items-center gap-2 text-dense font-medium">
      <input
        type="checkbox"
        checked={visible}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-primary"
      />
      Show compensation details
    </label>
  );
}
