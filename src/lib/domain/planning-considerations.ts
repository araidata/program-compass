export type ConsiderationSection =
  "basics" | "schedule" | "teams" | "dependencies" | "links";
export type Consideration = {
  level: "critical" | "caution" | "info";
  title: string;
  detail?: string;
  section?: ConsiderationSection;
};

const rules: [
  RegExp,
  Consideration["level"],
  string,
  ConsiderationSection | undefined,
][] = [
  [/^Circular/, "critical", "Dependencies form a loop", "dependencies"],
  [/^Required initiative/, "critical", "Prerequisite missing", "dependencies"],
  [/^Waits on /, "critical", "Prerequisite not scheduled", "dependencies"],
  [
    /^Forecast depends on confirming/,
    "caution",
    "Prerequisite needs resources",
    "dependencies",
  ],
  [
    /^Dependency timing unresolved: /,
    "caution",
    "Dates overlap a prerequisite",
    "dependencies",
  ],
  [
    /^Prerequisite outstanding: /,
    "info",
    "Waiting on a prerequisite",
    "dependencies",
  ],
  [
    /^Requested completion/,
    "critical",
    "Finishes after the requested date",
    "schedule",
  ],
  [/^Fixed window/, "critical", "Dates conflict with the plan", "schedule"],
  [/^Fixed commitment cannot/, "critical", "Dates can't be checked", undefined],
  [/^Earliest eligible/, "critical", "Can't start within the plan", "schedule"],
  [/ has no time to start this/, "critical", "Waiting for a team", "teams"],
  [/^Insufficient /, "critical", "Not enough team capacity", "teams"],
  [/fixed commitment exceeds/, "critical", "Team is overbooked", "teams"],
  [/^Ongoing operations/, "caution", "Ongoing work exceeds capacity", "teams"],
  [
    /^Assign an operating owner/,
    "caution",
    "Ongoing work has no owner",
    "teams",
  ],
  [/^Required position/, "critical", "Required position unstaffed", "links"],
  [
    /^Required technology/,
    "critical",
    "Required technology unavailable",
    "links",
  ],
  [/^Source initiative is blocked/, "critical", "Initiative blocked", "basics"],
  [
    /^Internal work does not fit/,
    "critical",
    "Work doesn't fit the plan",
    "teams",
  ],
  [/^Conditional forecast/, "caution", "Forecast not confirmed", undefined],
];

const bare: Record<string, ConsiderationSection> = {
  "No owner": "basics",
  "No implementation dates": "schedule",
};
const coordination = /^(.*): participation needs coordination; /;

/** Planning messages as a short headline, the original reason and where to fix it. */
export function planningConsiderations(flags: string[]): Consideration[] {
  const found: Consideration[] = [];
  const outside: string[] = [];
  for (const flag of new Set(flags)) {
    const team = coordination.exec(flag)?.[1];
    if (team) {
      outside.push(team);
      continue;
    }
    const rule = rules.find(([match]) => match.test(flag));
    const repeat = rule && found.find((c) => c.title === rule[2]);
    if (repeat) {
      repeat.detail += `\n${flag}`;
      continue;
    }
    found.push(
      rule
        ? { level: rule[1], title: rule[2], detail: flag, section: rule[3] }
        : {
            level: bare[flag] ? "caution" : "info",
            title: flag,
            section: bare[flag],
          },
    );
  }
  if (outside.length)
    found.push({
      level: "info",
      title: "Outside participation to confirm",
      detail: `${new Intl.ListFormat("en").format(outside)} ${outside.length > 1 ? "need" : "needs"} coordination. Completion of that work isn't confirmed.`,
      section: "teams",
    });
  const order = { critical: 0, caution: 1, info: 2 };
  return found.sort((a, b) => order[a.level] - order[b.level]);
}
