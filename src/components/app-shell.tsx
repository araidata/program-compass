"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { Suspense, useSyncExternalStore } from "react";
import {
  findNavGroupLabel,
  findNavItem,
  footerItems,
  navigationGroups,
  type NavItem,
} from "@/lib/navigation";
import { withScope, withCycle, type Pillar } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { ToastRegion } from "@/components/ui/toast";
import { ScopeSwitcher } from "@/components/scope-switcher";
import { useScope } from "@/components/use-scope";
import { authenticationDisabled } from "@/lib/auth-mode";
import { LogoutButton } from "@/components/auth-controls";
import { ThemeMenu } from "@/components/shell/theme-menu";
import { HistoricalBar, TopbarCycle } from "@/components/shell/topbar-cycle";
import {
  CommandPalette,
  openCommandPalette,
} from "@/components/shell/command-palette";

// Per-viewer layout preference only; never application data.
const COLLAPSE_KEY = "pc.sidebar.collapsed";
const collapseListeners = new Set<() => void>();

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
  } catch {
    /* storage unavailable: preference lasts for this page only */
  }
  collapseListeners.forEach((listener) => listener());
}

function subscribeCollapsed(listener: () => void) {
  collapseListeners.add(listener);
  return () => collapseListeners.delete(listener);
}

/** Routes already rebuilt on the Cobalt component system (Phase 3). */
const migrated = new Set(["/", "/capabilities"]);

function CompassMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={className}>
      <rect width="20" height="20" rx="5" className="fill-primary" />
      <path
        d="M10 4.2 12.3 10 10 15.8 7.7 10Z"
        className="fill-primary-foreground"
        opacity="0.95"
      />
      <path d="M10 4.2 12.3 10H7.7Z" className="fill-primary-foreground" />
      <circle cx="10" cy="10" r="1.1" className="fill-primary" />
    </svg>
  );
}

function NavLink({
  item,
  pillar,
  cycle,
  ready = true,
  active,
  collapsed,
}: {
  item: NavItem;
  pillar: Pillar | null;
  cycle?: string | null;
  ready?: boolean;
  active: boolean;
  collapsed: boolean;
}) {
  const Icon = item.icon;
  const className = cn(
    "group flex h-8 items-center gap-2.5 rounded-md px-2 text-dense font-medium text-sidebar-foreground transition-colors duration-100",
    "hover:bg-hover hover:text-foreground",
    active &&
      "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    collapsed && "w-9 justify-center px-0",
  );
  const icon = (
    <Icon
      className={cn(
        "size-4 shrink-0 text-subtle-foreground transition-colors group-hover:text-foreground",
        active &&
          "text-sidebar-accent-foreground group-hover:text-sidebar-accent-foreground",
      )}
      strokeWidth={1.75}
      aria-hidden="true"
    />
  );
  if (!ready)
    return (
      <span
        role="link"
        aria-disabled="true"
        className={cn(className, "opacity-60")}
      >
        {icon}
        <span className={cn("truncate", collapsed && "sr-only")}>
          {item.title}
        </span>
      </span>
    );
  const link = (
    <Link
      href={withCycle(withScope(item.href, pillar), cycle ?? null)}
      aria-current={active ? "page" : undefined}
      className={className}
    >
      {icon}
      <span className={cn("truncate", collapsed && "sr-only")}>
        {item.title}
      </span>
    </Link>
  );
  return collapsed ? (
    <Tooltip content={item.title} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function Navigation({
  pillar,
  cycle,
  ready = true,
  collapsed = false,
}: {
  pillar: Pillar | null;
  cycle?: string | null;
  ready?: boolean;
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const active = findNavItem(pathname);
  return (
    <nav aria-label="Main navigation" className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto px-3 pt-1 pb-4">
        {navigationGroups.map((group, index) => (
          <div key={group.label ?? `group-${index}`} className="space-y-0.5">
            {group.label ? (
              <p
                className={cn(
                  "px-2 pb-1 text-meta font-medium text-subtle-foreground",
                  collapsed && "sr-only",
                )}
              >
                {group.label}
              </p>
            ) : null}
            {group.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                pillar={pillar}
                cycle={cycle}
                ready={ready}
                active={active === item}
                collapsed={collapsed}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="space-y-0.5 border-t border-sidebar-border px-3 py-3">
        {footerItems.map((item) => (
          <NavLink
            key={item.href}
            item={item}
            ready={ready}
            pillar={pillar}
            cycle={item.href === "/settings" ? null : cycle}
            active={active === item}
            collapsed={collapsed}
          />
        ))}
      </div>
    </nav>
  );
}

function ScopedNavigation({ collapsed }: { collapsed?: boolean }) {
  return (
    <Navigation
      pillar={useScope()}
      cycle={useSearchParams().get("cycle")}
      collapsed={collapsed}
    />
  );
}

function MainNavigation({ collapsed }: { collapsed?: boolean }) {
  return (
    <Suspense
      fallback={
        <Navigation pillar={null} ready={false} collapsed={collapsed} />
      }
    >
      <ScopedNavigation collapsed={collapsed} />
    </Suspense>
  );
}

function SearchTrigger() {
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      className="flex h-8 w-full min-w-0 max-w-[22rem] items-center gap-2 rounded-md border border-input bg-card px-2.5 text-dense text-subtle-foreground transition-colors hover:border-border hover:text-muted-foreground"
    >
      <Search aria-hidden="true" className="size-3.5" />
      <span className="flex-1 truncate text-left">
        Search
        <span className="hidden 2xl:inline">
          {" "}
          capabilities, initiatives, people…
        </span>
      </span>
      <Kbd>Ctrl K</Kbd>
    </button>
  );
}

export function AppShell({
  children,
  canWrite = false,
}: {
  children: React.ReactNode;
  canWrite?: boolean;
}) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    readCollapsed,
    () => false,
  );
  const item = findNavItem(pathname);
  const group = item ? findNavGroupLabel(item) : null;
  const legacy = !migrated.has(pathname);

  return (
    <TooltipProvider delay={400}>
      <ToastRegion>
        <div className="app-shell min-h-screen">
          <a
            href="#main-content"
            className="sr-only z-[100] rounded-md bg-card p-2 text-body focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            Skip to content
          </a>
          <aside
            className={cn(
              "app-sidebar fixed inset-y-0 left-0 z-30 flex flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-150",
              collapsed ? "w-[60px]" : "w-60",
            )}
          >
            <div
              className={cn(
                "flex h-12 shrink-0 items-center",
                collapsed ? "justify-center" : "justify-between pr-2 pl-4",
              )}
            >
              {collapsed ? null : (
                <Link
                  href="/"
                  className="flex items-center gap-2 text-body font-semibold text-foreground"
                >
                  <CompassMark className="size-5" />
                  Program Compass
                </Link>
              )}
              <Tooltip
                content={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                side="right"
              >
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => writeCollapsed(!collapsed)}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-expanded={!collapsed}
                >
                  {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
                </Button>
              </Tooltip>
            </div>
            <div
              className={cn(
                "flex min-h-0 flex-1 flex-col pt-2",
                collapsed && "[&_nav>div]:px-[11px]",
              )}
            >
              <MainNavigation collapsed={collapsed} />
            </div>
          </aside>
          <div
            className={cn(
              "app-content transition-[padding] duration-150",
              collapsed ? "pl-[60px]" : "pl-60",
            )}
          >
            <header className="app-topbar sticky top-0 z-20 flex h-12 items-center gap-4 border-b bg-card/90 px-6 backdrop-blur supports-[backdrop-filter]:bg-card/80">
              <p className="flex min-w-0 shrink-0 items-center gap-1.5 text-dense">
                {group ? (
                  <>
                    <span className="text-muted-foreground">{group}</span>
                    <span aria-hidden="true" className="text-subtle-foreground">
                      /
                    </span>
                  </>
                ) : null}
                <span className="truncate font-medium text-foreground">
                  {item?.title ?? "Not found"}
                </span>
              </p>
              <div className="flex min-w-0 flex-1 justify-center">
                <SearchTrigger />
              </div>
              <div className="flex min-w-0 shrink-0 items-center gap-2">
                <ScopeSwitcher />
                <Suspense>
                  <TopbarCycle canWrite={canWrite} />
                </Suspense>
                <span aria-hidden="true" className="h-5 w-px bg-border" />
                <ThemeMenu />
                {!authenticationDisabled && <LogoutButton />}
              </div>
            </header>
            <Suspense>
              <HistoricalBar />
              <CommandPalette />
            </Suspense>
            <main
              id="main-content"
              tabIndex={-1}
              className={cn(
                "px-8 pt-6 pb-12 outline-none",
                legacy && "legacy-workspace",
              )}
            >
              {children}
            </main>
          </div>
        </div>
      </ToastRegion>
    </TooltipProvider>
  );
}
