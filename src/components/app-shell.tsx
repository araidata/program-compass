"use client";

import Link, { useLinkStatus } from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Suspense } from "react";
import {
  findNavItem,
  findWorkspace,
  workspaces,
  type NavItem,
  type Workspace,
} from "@/lib/navigation";
import { withScope, withCycle, type Pillar } from "@/lib/pillars";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/ui/kbd";
import { buttonVariants } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { InitiativeDetailHost } from "@/components/planning/initiative-detail-host";
import { ToastRegion } from "@/components/ui/toast";
import { ScopedLink } from "@/components/scoped-link";
import { ScopeSwitcher } from "@/components/scope-switcher";
import {
  ScopeContext,
  useScope,
  CapturedRecordsContext,
  useCycleNavigation,
} from "@/components/use-scope";
import { authenticationDisabled } from "@/lib/auth-mode";
import { LogoutButton } from "@/components/auth-controls";
import { ThemeMenu } from "@/components/shell/theme-menu";
import { HistoricalBar, TopbarCycle } from "@/components/shell/topbar-cycle";
import {
  CommandPalette,
  openCommandPalette,
} from "@/components/shell/command-palette";

function CompassMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-block", className)}>
      <Image
        src="/branding/program-compass-light-v1.png"
        alt=""
        width={34}
        height={34}
        className="size-full object-contain dark:hidden"
        priority
      />
      <Image
        src="/branding/program-compass-dark-v1.png"
        alt=""
        width={34}
        height={34}
        className="hidden size-full object-contain dark:block"
        priority
      />
    </span>
  );
}

function href(item: NavItem, pillar: Pillar | null, cycle: string | null) {
  return withCycle(
    withScope(item.href, pillar),
    item.href === "/settings" ? null : cycle,
  );
}

/** Primary navigation: one icon-and-label destination per workspace. */
/**
 * Confirms a navigation click while the next page is prepared on the server.
 * It appears only if the page takes longer than a moment, and takes no space.
 */
function PendingHint({ className }: { className: string }) {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      data-nav-pending={pending || undefined}
      className={cn(
        "pointer-events-none absolute rounded-full bg-sidebar-primary opacity-0",
        pending &&
          "animate-pulse opacity-100 transition-opacity delay-100 motion-reduce:animate-none",
        className,
      )}
    />
  );
}

function RailLink({
  workspace,
  pillar,
  cycle,
  ready,
  active,
}: {
  workspace: Workspace;
  pillar: Pillar | null;
  cycle: string | null;
  ready: boolean;
  active: boolean;
}) {
  const Icon = workspace.icon;
  const className = cn(
    "rail-link relative flex w-[60px] flex-col items-center gap-1 rounded-[10px] pt-2 pb-1.5 text-[10.5px] font-medium leading-none text-sidebar-foreground transition-colors duration-100",
    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    active &&
      "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:top-2.5 before:bottom-2.5 before:-left-1.5 before:w-[3px] before:rounded-full before:bg-sidebar-primary",
  );
  const body = (
    <>
      <Icon className="size-[19px]" strokeWidth={1.75} aria-hidden="true" />
      <span>{workspace.title}</span>
    </>
  );
  if (!ready)
    return (
      <span
        role="link"
        aria-disabled="true"
        className={cn(className, "opacity-60")}
      >
        {body}
      </span>
    );
  return (
    <Link
      href={href(workspace.items[0], pillar, cycle)}
      aria-current={active ? "page" : undefined}
      className={className}
    >
      {body}
      {!active && (
        <PendingHint className="top-2.5 bottom-2.5 -left-1.5 w-[3px]" />
      )}
    </Link>
  );
}

function Rail({
  pillar,
  cycle,
  ready = true,
}: {
  pillar: Pillar | null;
  cycle?: string | null;
  ready?: boolean;
}) {
  const current = findWorkspace(usePathname());
  const link = (w: Workspace) => (
    <RailLink
      key={w.id}
      workspace={w}
      pillar={pillar}
      cycle={cycle ?? null}
      ready={ready}
      active={current === w}
    />
  );
  return (
    <nav
      aria-label="Main navigation"
      className="flex min-h-0 flex-1 flex-col items-center gap-1 pb-3"
    >
      {workspaces.filter((w) => !w.footer).map(link)}
      <span className="flex-1" />
      {workspaces.filter((w) => w.footer).map(link)}
    </nav>
  );
}

function ScopedRail() {
  return <Rail pillar={useScope()} cycle={useSearchParams().get("cycle")} />;
}

/** Secondary navigation: the destinations inside the current workspace. */
function SectionTabs({
  pillar,
  cycle,
}: {
  pillar: Pillar | null;
  cycle: string | null;
}) {
  const pathname = usePathname();
  const workspace = findWorkspace(pathname);
  const active = findNavItem(pathname);
  if (!workspace || workspace.items.length < 2) return null;
  return (
    <nav
      aria-label="Section navigation"
      className="flex h-full items-stretch gap-1"
    >
      {workspace.items.map((item) => (
        <Link
          key={item.href}
          href={href(item, pillar, cycle)}
          aria-current={active === item ? "page" : undefined}
          className={cn(
            "relative -mb-px flex items-center border-b-2 border-transparent px-2.5 text-dense font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
            active === item && "border-primary text-foreground",
          )}
        >
          {item.title}
          {active !== item && (
            <PendingHint className="inset-x-2.5 -bottom-0.5 h-0.5 bg-primary" />
          )}
        </Link>
      ))}
    </nav>
  );
}

function ScopedSectionTabs() {
  return (
    <SectionTabs pillar={useScope()} cycle={useSearchParams().get("cycle")} />
  );
}

function SearchTrigger() {
  return (
    <button
      type="button"
      onClick={openCommandPalette}
      className="flex h-8 w-full min-w-0 max-w-[20rem] items-center gap-2 rounded-md border border-input bg-card px-2.5 text-dense text-subtle-foreground transition-colors hover:border-border hover:text-muted-foreground"
    >
      <Search aria-hidden="true" className="size-3.5" />
      <span className="flex-1 truncate text-left">
        Search
        <span className="hidden 2xl:inline">
          {" "}
          domains, initiatives, positions…
        </span>
      </span>
      <Kbd>Ctrl K</Kbd>
    </button>
  );
}

export function AppShell({
  children,
  canWrite = false,
  canAccessRock = false,
  scopeOptions,
}: {
  children: React.ReactNode;
  canWrite?: boolean;
  canAccessRock?: boolean;
  scopeOptions: readonly Pillar[];
}) {
  const { cycle, navigation, failed } = useCycleNavigation();
  const pathname = usePathname();
  const workspace = findWorkspace(pathname);
  const item = findNavItem(pathname);
  const sectioned = (workspace?.items.length ?? 0) > 1;

  return (
    <ScopeContext value={cycle ? (navigation?.options ?? []) : scopeOptions}>
      <CapturedRecordsContext
        value={cycle ? (navigation?.records ?? []) : null}
      >
        <TooltipProvider delay={400}>
          <ToastRegion>
            <div className="app-shell min-h-screen">
              <a
                href="#main-content"
                className="sr-only z-[100] rounded-md bg-card p-2 text-body focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
              >
                Skip to content
              </a>
              <aside className="app-sidebar fixed inset-y-0 left-0 z-30 flex w-[72px] flex-col items-center border-r border-sidebar-border bg-sidebar pt-3">
                <ScopedLink
                  href="/"
                  aria-label="Program Compass home"
                  className="mb-4"
                >
                  <CompassMark className="size-[34px]" />
                </ScopedLink>
                <Suspense fallback={<Rail pillar={null} ready={false} />}>
                  <ScopedRail />
                </Suspense>
              </aside>
              <div className="app-content pl-[72px]">
                <header className="app-topbar sticky top-0 z-20 flex h-[52px] items-center gap-4 border-b bg-card px-8">
                  <p className="flex min-w-0 shrink-0 items-baseline gap-1.5 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                    {workspace?.title ?? item?.title ?? "Not found"}
                  </p>
                  {sectioned ? (
                    <Suspense>
                      <ScopedSectionTabs />
                    </Suspense>
                  ) : null}
                  <div className="flex min-w-0 flex-1 justify-center">
                    <SearchTrigger />
                  </div>
                  <div className="flex min-w-0 shrink-0 items-center gap-2">
                    <ScopeSwitcher />
                    <Suspense>
                      <TopbarCycle canWrite={canWrite} />
                    </Suspense>
                    <span aria-hidden="true" className="h-5 w-px bg-border" />
                    {canAccessRock && (
                      <a
                        href="https://www.vrocks.org/workspace?rock=1"
                        className={buttonVariants({
                          variant: "ghost",
                          size: "sm",
                        })}
                      >
                        Rock Compass
                      </a>
                    )}
                    <ThemeMenu />
                    {!authenticationDisabled && <LogoutButton />}
                  </div>
                </header>
                <Suspense>
                  <HistoricalBar />
                  <CommandPalette key={cycle ?? "current"} />
                </Suspense>
                {failed && (
                  <p role="alert" className="px-8 pt-2 text-dense">
                    The captured navigation could not be loaded. Reload to
                    retry.
                  </p>
                )}
                <main
                  id="main-content"
                  tabIndex={-1}
                  className="px-8 pt-5 pb-12 outline-none"
                >
                  {children}
                  <InitiativeDetailHost
                    key={`${pathname}:${cycle ?? "current"}`}
                  />
                </main>
              </div>
            </div>
          </ToastRegion>
        </TooltipProvider>
      </CapturedRecordsContext>
    </ScopeContext>
  );
}
