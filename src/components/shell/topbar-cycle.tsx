"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Camera, Check, ChevronDown, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { notify } from "@/components/ui/toast";

type Cycle = { id: string; name: string; asOf: string };

const LIVE_ONLY = ["/settings", "/reports/data", "/guide"];

/** Current plan status and secondary planning history controls. */
export function TopbarCycle({ canWrite }: { canWrite: boolean }) {
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const current = params.get("cycle") ?? "";
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [showCapture, setShowCapture] = useState(false);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/cycles", { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((p) => {
        setFailed(false);
        setCycles(
          p.data.map((c: Cycle) => ({
            id: c.id,
            name: c.name,
            asOf: c.asOf.slice(0, 10),
          })),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [version]);

  if (LIVE_ONLY.some((p) => path === p || path.startsWith(`${p}/`)))
    return null;

  async function capture() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/cycles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, notes: null }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Capture failed");
      notify({
        type: "success",
        title: "Planning snapshot saved",
        description: name,
      });
      setName("");
      setOpen(false);
      setShowCapture(false);
      setVersion((v) => v + 1);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Capture failed");
    } finally {
      setBusy(false);
    }
  }

  function selectCycle(id: string) {
    const next = new URLSearchParams(params);
    if (id) next.set("cycle", id);
    else next.delete("cycle");
    router.replace(`${path}${next.size ? `?${next}` : ""}`);
    setOpen(false);
  }

  const selected = cycles.find((cycle) => cycle.id === current);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className="max-w-40 truncate text-dense font-medium text-foreground 2xl:max-w-56"
        title={
          current
            ? `${selected?.name ?? "Historical snapshot"} - read only`
            : "Live working plan"
        }
      >
        {current ? (selected?.name ?? "Historical snapshot") : "Current plan"}
      </span>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setShowCapture(false);
        }}
      >
        <PopoverTrigger
          render={<Button variant="ghost" size="sm" className="gap-1.5" />}
        >
          <History aria-hidden="true" />
          History
          <ChevronDown aria-hidden="true" className="size-3" />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-80"
          aria-label="Planning history"
        >
          {showCapture ? (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void capture();
              }}
            >
              <div>
                <p className="text-body font-medium">Save planning snapshot</p>
                <p className="mt-1 text-dense text-muted-foreground">
                  Freeze the current plan across all modules for later review
                  and comparison. Your live plan stays editable.
                </p>
              </div>
              <label className="block space-y-1 text-dense font-medium">
                <span>Snapshot name</span>
                <input
                  required
                  maxLength={150}
                  autoFocus
                  className="form-input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              {error ? (
                <p role="alert" className="text-dense text-critical">
                  {error}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setShowCapture(false)}
                >
                  Back
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? "Saving..." : "Save snapshot"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="space-y-2">
              <p className="text-body font-medium">Planning history</p>
              <button
                type="button"
                aria-pressed={!current}
                className="flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-left text-dense font-medium hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => selectCycle("")}
              >
                <span className="flex size-4 items-center">
                  {!current && <Check aria-hidden="true" className="size-4" />}
                </span>
                Current plan
                <span className="ml-auto text-meta font-normal text-muted-foreground">
                  Live
                </span>
              </button>
              <div className="border-t pt-2">
                <p className="px-2 pb-1 text-meta text-muted-foreground">
                  Saved snapshots - read only
                </p>
                {failed ? (
                  <div className="px-2 py-2 text-dense">
                    <p role="alert">History is unavailable.</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2"
                      onClick={() => setVersion((value) => value + 1)}
                    >
                      Retry
                    </Button>
                  </div>
                ) : cycles.length ? (
                  <div className="max-h-64 overflow-y-auto">
                    {cycles.map((cycle) => (
                      <button
                        key={cycle.id}
                        type="button"
                        aria-pressed={current === cycle.id}
                        className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 py-1 text-left text-dense hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
                        onClick={() => selectCycle(cycle.id)}
                      >
                        <span className="flex size-4 shrink-0 items-center">
                          {current === cycle.id && (
                            <Check aria-hidden="true" className="size-4" />
                          )}
                        </span>
                        <span className="min-w-0 break-words">
                          {cycle.name}
                          <span className="block text-meta text-muted-foreground">
                            {cycle.asOf}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="px-2 py-2 text-dense text-muted-foreground">
                    No snapshots saved yet.
                  </p>
                )}
              </div>
              {canWrite && !current ? (
                <div className="border-t pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start gap-2"
                    onClick={() => setShowCapture(true)}
                  >
                    <Camera aria-hidden="true" /> Save planning snapshot
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Slim read-only notice shown beneath the top bar for captured cycles. */
export function HistoricalBar() {
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const cycle = params.get("cycle");
  if (!cycle || LIVE_ONLY.some((p) => path === p || path.startsWith(`${p}/`)))
    return null;
  return (
    <div
      role="status"
      className="print-hidden flex h-9 items-center justify-between gap-4 border-b bg-caution-subtle px-8 text-dense text-foreground"
    >
      <p>
        <span className="font-medium">Historical snapshot · read only.</span>{" "}
        <span className="text-muted-foreground">
          Detail history refers to the live record.
        </span>
      </p>
      <button
        type="button"
        className="font-medium text-link hover:underline"
        onClick={() => {
          const next = new URLSearchParams(params);
          next.delete("cycle");
          const query = next.toString();
          router.replace(query ? `${path}?${query}` : path);
        }}
      >
        Return to current plan
      </button>
    </div>
  );
}
