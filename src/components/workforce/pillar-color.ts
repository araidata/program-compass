const palette = [
  "var(--work-eng)",
  "var(--work-arch)",
  "var(--work-ops)",
  "var(--work-grc)",
  "var(--work-infra)",
  "var(--work-ea)",
  "var(--work-sw)",
  "var(--work-lead)",
];

/** Stable pillar colour from the pillar's position in the workforce list. */
export function pillarColor(
  pillars: { id: string }[],
  pillarId: string | null,
) {
  const i = pillars.findIndex((p) => p.id === pillarId);
  return i < 0 ? "var(--work-lead)" : palette[i % palette.length];
}
