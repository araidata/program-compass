export const displayGroups = [
  { code: "GV", name: "Govern" },
  { code: "ID", name: "Identify" },
  { code: "PR", name: "Protect" },
  { code: "DE", name: "Detect" },
  { code: "RR", name: "Respond & Recover" },
] as const;

export type GroupCode = (typeof displayGroups)[number]["code"];

export function groupName(code: string): string {
  return displayGroups.find((entry) => entry.code === code)?.name ?? code;
}
