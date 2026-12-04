import Link from "next/link";
import { Settings } from "lucide-react";

/** Header shortcut to the Settings section that holds this page's editable names and assumptions. */
export function SettingsLink({
  tab,
  label = "Settings",
}: {
  tab: "general" | "teams" | "workforce" | "methods" | "users";
  label?: string;
}) {
  return (
    <Link
      href={`/settings?tab=${tab}`}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-dense font-medium text-foreground transition-colors hover:bg-hover"
    >
      <Settings className="size-3.5" aria-hidden />
      {label}
    </Link>
  );
}
