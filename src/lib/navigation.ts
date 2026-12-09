import {
  LayoutGrid,
  Gauge,
  Target,
  GanttChart,
  Users,
  Server,
  FileText,
  Settings,
  BookOpen,
  ClipboardList,
  Calculator,
  CalendarRange,
  UserPlus,
  DatabaseBackup,
  Compass,
  Wallet,
  Sheet,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
  /** Implementation phase in which the module's first workflows arrive. */
  phase: number;
  /** Planned views, shown as the module's tabs once implemented. */
  views: readonly string[];
  /** Indent a directly accessible workspace beneath its related module. */
  nested?: boolean;
};

export type NavGroup = {
  label: string | null;
  items: readonly NavItem[];
};

export const navigationGroups: readonly NavGroup[] = [
  {
    label: null,
    items: [
      {
        title: "Command",
        href: "/",
        icon: LayoutGrid,
        description:
          "Program posture for the selected scope: objective outlook, exposure watchlist, pending decisions and the next 90 days.",
        phase: 2,
        views: ["Objectives", "Exposure", "Decisions"],
      },
    ],
  },
  {
    label: "Assessment",
    items: [
      {
        title: "Domains",
        href: "/capabilities",
        icon: Gauge,
        description:
          "Domain catalogue by pillar with current and target maturity and assessment cycles.",
        phase: 2,
        views: ["Matrix", "Targets", "Assessment history"],
      },
      {
        title: "Responsibilities & Deficiencies",
        href: "/capabilities/planning",
        icon: ClipboardList,
        description:
          "Assign ongoing responsibilities and track domain planning deficiencies.",
        phase: 4,
        views: ["Responsibilities", "Deficiencies"],
      },
    ],
  },
  {
    label: "Strategy",
    items: [
      {
        title: "Objectives",
        href: "/objectives",
        icon: Target,
        description:
          "Strategic outcomes, supporting domains and directly attributed delivery.",
        phase: 2,
        views: ["Objectives"],
      },
      {
        title: "Effort Estimates",
        href: "/objectives/effort",
        icon: Sheet,
        description:
          "Review and edit implementation and ongoing hours for every improvement and contributing team.",
        phase: 5,
        views: ["Effort"],
      },
      {
        title: "Roadmap",
        href: "/roadmap",
        icon: GanttChart,
        description:
          "Strategic initiatives, implementation timing, ownership and resource dependencies.",
        phase: 4,
        views: ["Timeline", "List"],
      },
      {
        title: "Capacity plan",
        href: "/roadmap/capacity",
        icon: UserPlus,
        description:
          "Initiatives scheduled by priority and team capacity, with what-if headcount.",
        phase: 4,
        views: ["Timeline", "List"],
      },
      {
        title: "Planning & Funding",
        href: "/roadmap/plan",
        icon: CalendarRange,
        description:
          "Choose initiatives, set priority and timing per scenario, and see the funding and staffing each plan needs.",
        phase: 5,
        views: ["Plan", "Timeline and capacity", "Outcomes", "Compare"],
      },
    ],
  },
  {
    label: "Resources",
    items: [
      {
        title: "Workforce",
        href: "/workforce",
        icon: Users,
        description:
          "People, positions, reporting relationships, and ownership.",
        phase: 3,
        views: ["People", "Positions"],
      },
      {
        title: "Workload & capacity",
        href: "/workforce/planning",
        icon: Calculator,
        description:
          "Work demand, productive capacity, skills, and position justifications.",
        phase: 3,
        views: ["Workload", "Assignments", "Justifications"],
      },
      {
        title: "Technology",
        href: "/technology",
        icon: Server,
        description:
          "Security tools, costs, lifecycle, and coverage alternatives.",
        phase: 3,
        views: ["Portfolio", "Coverage", "Lifecycle"],
      },
    ],
  },
  {
    label: "Financial Management",
    items: [
      {
        title: "Annual Budget",
        href: "/budgets",
        icon: Calculator,
        description:
          "Fiscal-year expenditure requests, worksheets and account rollups.",
        phase: 5,
        views: [
          "Summary",
          "Software",
          "Training",
          "Hardware",
          "Conferences",
          "Travel",
          "Organizational Dues",
          "Professional Services",
        ],
      },
      {
        title: "Maintenance & Renewals",
        href: "/renewals",
        icon: CalendarRange,
        description:
          "Recurring technology and service obligations, renewal exposure and costs.",
        phase: 4,
        views: ["Register", "Financial", "History"],
      },
    ],
  },
  {
    label: "Planning assistant",
    items: [
      {
        title: "Assistant",
        href: "/assistant",
        icon: MessageSquare,
        description:
          "Review program records, research options, and evaluate draft plans.",
        phase: 5,
        views: ["Conversation", "Proposals", "Results", "Sources", "Knowledge"],
      },
    ],
  },
  {
    label: "Reporting",
    items: [
      {
        title: "Reports",
        href: "/reports",
        icon: FileText,
        description:
          "Board, management, and pillar review packs for a chosen scope.",
        phase: 5,
        views: ["Packs", "Exports"],
      },
      {
        title: "Data export & restore",
        href: "/reports/data",
        icon: DatabaseBackup,
        description: "Export business data and preview a validated restore.",
        phase: 5,
        views: ["Export", "Import"],
      },
    ],
  },
];

/** Help destination pinned with Settings at the bottom of the sidebar. */
export const guideItem: NavItem = {
  title: "How to use",
  href: "/guide",
  icon: BookOpen,
  description:
    "Where to start, how the workflow connects, and what the planning numbers mean.",
  phase: 5,
  views: ["Workflow", "Worked example", "Definitions"],
};

/** Pinned to the bottom of the sidebar. */
export const settingsItem: NavItem = {
  title: "Settings",
  href: "/settings",
  icon: Settings,
  description:
    "Reference data (pillars, domain catalogue, scales), users and roles.",
  phase: 1,
  views: ["Reference data", "Users and roles", "Glossary"],
};

export const navigation: readonly NavItem[] = [
  ...navigationGroups.flatMap((group) => group.items),
  guideItem,
  settingsItem,
];

/** Sidebar footer destinations. */
export const footerItems: readonly NavItem[] = [guideItem, settingsItem];

export function findNavItem(pathname: string): NavItem | undefined {
  if (pathname === "/") return navigation[0];
  return [...navigation]
    .sort((a, b) => b.href.length - a.href.length)
    .find(
      (item) =>
        item.href !== "/" &&
        (pathname === item.href || pathname.startsWith(`${item.href}/`)),
    );
}

export function findNavGroupLabel(item: NavItem): string | null {
  if (item === guideItem) return "Help";
  return (
    navigationGroups.find((group) => group.items.includes(item))?.label ?? null
  );
}

/**
 * Workspaces are the primary navigation (the rail). Each groups existing
 * destinations, shown as section tabs in the top bar; no route changes.
 */
export type Workspace = {
  id: string;
  title: string;
  icon: LucideIcon;
  items: readonly NavItem[];
  footer?: boolean;
};

const byHref = (href: string) => {
  const item = navigation.find((n) => n.href === href);
  if (!item) throw new Error(`Unknown navigation destination ${href}`);
  return item;
};

export const workspaces: readonly Workspace[] = [
  { id: "command", title: "Command", icon: Compass, items: [byHref("/")] },
  {
    id: "strategy",
    title: "Strategy",
    icon: Target,
    items: [byHref("/objectives"), byHref("/objectives/effort")],
  },
  {
    id: "capabilities",
    title: "Domains",
    icon: Gauge,
    items: [byHref("/capabilities"), byHref("/capabilities/planning")],
  },
  {
    id: "plan",
    title: "Plan",
    icon: GanttChart,
    items: [
      byHref("/roadmap"),
      byHref("/roadmap/capacity"),
      byHref("/roadmap/plan"),
    ],
  },
  {
    id: "resources",
    title: "Resources",
    icon: Users,
    items: [
      byHref("/workforce"),
      byHref("/workforce/planning"),
      byHref("/technology"),
    ],
  },
  {
    id: "finance",
    title: "Finance",
    icon: Wallet,
    items: [byHref("/budgets"), byHref("/renewals")],
  },
  {
    id: "assistant",
    title: "Assistant",
    icon: MessageSquare,
    items: [byHref("/assistant")],
  },
  {
    id: "reports",
    title: "Reports",
    icon: FileText,
    items: [byHref("/reports"), byHref("/reports/data")],
    footer: true,
  },
  {
    id: "settings",
    title: "Settings",
    icon: Settings,
    items: [settingsItem, guideItem],
    footer: true,
  },
];

export function findWorkspace(pathname: string): Workspace | undefined {
  const item = findNavItem(pathname);
  return item ? workspaces.find((w) => w.items.includes(item)) : undefined;
}
