"use client";
import { openInitiative } from "@/components/planning/initiative-link";
import { Dialog } from "@base-ui/react/dialog";
import { useRouter, useSearchParams } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { navigation, findNavGroupLabel } from "@/lib/navigation";
import { withCycle, withScope } from "@/lib/pillars";
import { CapturedRecordsContext, useScope } from "@/components/use-scope";
import { Kbd } from "@/components/ui/kbd";

type Entry = {
  key: string;
  group: string;
  title: string;
  detail?: string;
  href: string;
};
type Result = {
  type: string;
  id: string;
  title: string;
  detail: string;
  href: string;
};

const listeners = new Set<(open: boolean) => void>();
export function openCommandPalette() {
  listeners.forEach((l) => l(true));
}

/** ⌘K / Ctrl+K: jump to any destination or existing record. */
export function CommandPalette() {
  const router = useRouter();
  const params = useSearchParams();
  const pillar = useScope();
  const cycle = params.get("cycle");
  const capturedRecords = useContext(CapturedRecordsContext);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (value: boolean) => setOpen(value);
    listeners.add(handler);
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      listeners.delete(handler);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (cycle || q.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((p) => setResults(p.data ?? []))
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 160);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, cycle]);

  const scoped = useCallback(
    (href: string) => withCycle(withScope(href, pillar), cycle),
    [pillar, cycle],
  );

  const entries = useMemo<Entry[]>(() => {
    const q = query.trim().toLowerCase();
    const pages = navigation
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q),
      )
      .map((item) => ({
        key: `nav:${item.href}`,
        group: "Go to",
        title: item.title,
        detail: findNavGroupLabel(item) ?? undefined,
        href: scoped(item.href),
      }));
    const records =
      q.length >= 2
        ? (capturedRecords
            ? capturedRecords
                .filter(
                  (r) =>
                    r.title.toLowerCase().includes(q) ||
                    r.detail.toLowerCase().includes(q),
                )
                .slice(0, 32)
            : results
          ).map((r) => ({
            key: `${r.type}:${r.id}`,
            group: r.type,
            title: r.title,
            detail: r.detail,
            href: scoped(r.href),
          }))
        : [];
    return [...pages, ...records];
  }, [query, results, scoped, capturedRecords]);

  const go = (entry: Entry | undefined) => {
    if (!entry) return;
    setOpen(false);
    setQuery("");
    if (entry.key.startsWith("Initiative:")) {
      requestAnimationFrame(() =>
        openInitiative({
          id: entry.key.slice("Initiative:".length),
          cycleId: cycle ?? undefined,
        }),
      );
    } else router.push(entry.href);
  };

  let lastGroup = "";
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) setQuery("");
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[85] bg-[rgb(10_14_24/0.24)] transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-[rgb(0_0_0/0.5)]" />
        <Dialog.Popup className="fixed top-[14vh] left-1/2 z-[85] w-[min(640px,calc(100vw-4rem))] -translate-x-1/2 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-float outline-none transition-[transform,opacity] duration-150 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0">
          <Dialog.Title className="sr-only">
            Search Program Compass
          </Dialog.Title>
          <div className="flex items-center gap-2.5 border-b px-4">
            <Search
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
            <input
              autoFocus
              role="combobox"
              aria-expanded="true"
              aria-controls="command-results"
              aria-activedescendant={
                entries[active] ? `cmd-${active}` : undefined
              }
              aria-label="Search domains, initiatives, positions and pages"
              placeholder="Search domains, initiatives, positions, pages…"
              className="h-12 flex-1 bg-transparent text-body outline-none placeholder:text-subtle-foreground"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
                if (e.target.value.trim().length < 2) setResults([]);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const n = entries.length;
                  if (!n) return;
                  const next =
                    (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
                  setActive(next);
                  listRef.current
                    ?.querySelector(`#cmd-${next}`)
                    ?.scrollIntoView({ block: "nearest" });
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(entries[active]);
                }
              }}
            />
            {loading ? (
              <span className="text-meta text-muted-foreground">
                Searching…
              </span>
            ) : null}
          </div>
          <div
            id="command-results"
            role="listbox"
            ref={listRef}
            aria-label="Results"
            className="max-h-[52vh] overflow-y-auto p-1.5"
          >
            {entries.length === 0 ? (
              <p className="px-3 py-8 text-center text-body text-muted-foreground">
                {query.trim().length >= 2 && !loading
                  ? "No matching records or pages."
                  : "Type to search records."}
              </p>
            ) : (
              entries.map((entry, index) => {
                const header = entry.group !== lastGroup ? entry.group : null;
                lastGroup = entry.group;
                return (
                  <div key={entry.key}>
                    {header ? (
                      <p
                        className="px-2.5 pt-2.5 pb-1 text-meta font-medium text-muted-foreground"
                        aria-hidden="true"
                      >
                        {header}
                      </p>
                    ) : null}
                    <div
                      id={`cmd-${index}`}
                      role="option"
                      aria-selected={index === active}
                      onMouseMove={() => setActive(index)}
                      onClick={() => go(entry)}
                      className={cn(
                        "flex h-9 cursor-default items-center gap-3 rounded-md px-2.5 text-body",
                        index === active && "bg-hover",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {entry.title}
                      </span>
                      {entry.detail ? (
                        <span className="max-w-[40%] shrink-0 truncate text-dense text-muted-foreground">
                          {entry.detail}
                        </span>
                      ) : null}
                      {index === active ? (
                        <CornerDownLeft
                          aria-hidden="true"
                          className="size-3.5 text-muted-foreground"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div className="flex items-center gap-4 border-t px-4 py-2 text-meta text-muted-foreground">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd> open
            </span>
            <span className="flex items-center gap-1">
              <Kbd>Esc</Kbd> close
            </span>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
