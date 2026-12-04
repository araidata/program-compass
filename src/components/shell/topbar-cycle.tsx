"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Camera, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { notify } from "@/components/ui/toast";

type Cycle = { id: string; name: string; asOf: string };

const LIVE_ONLY = ["/settings", "/reports/data", "/guide"];

/** Global planning-cycle selector and capture action, always in the top bar. */
export function TopbarCycle({ canWrite }: { canWrite: boolean }) {
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const current = params.get("cycle") ?? "";
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [currentName, setCurrentName] = useState<string | null>(null);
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
        setCurrentName(p.currentName ?? null);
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
      notify({ type: "success", title: "Cycle captured", description: name });
      setName("");
      setOpen(false);
      setVersion((v) => v + 1);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Capture failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-1">
      <label className="relative flex items-center">
        <span className="sr-only">Planning cycle</span>
        <History
          aria-hidden="true"
          className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground"
        />
        <select
          aria-label="Planning cycle"
          disabled={failed}
          title={
            failed ? "Cycle list unavailable. Reload to retry." : undefined
          }
          className="h-8 max-w-44 appearance-none 2xl:max-w-64 truncate rounded-md border border-transparent bg-transparent pr-6 pl-7 text-dense font-medium text-foreground hover:bg-hover focus-visible:border-ring focus-visible:outline-none"
          value={current}
          onChange={(e) => {
            const next = new URLSearchParams(params);
            if (e.target.value) next.set("cycle", e.target.value);
            else next.delete("cycle");
            const query = next.toString();
            router.replace(query ? `${path}?${query}` : path);
          }}
        >
          <option value="">
            {currentName
              ? `${currentName} · current assessment`
              : "Current assessment"}
          </option>
          {cycles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.asOf}
            </option>
          ))}
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 10 6"
          className="pointer-events-none absolute right-2 size-2.5 text-muted-foreground"
        >
          <path
            d="M1 1l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </label>
      {canWrite && !current ? (
        <Popover open={open} onOpenChange={setOpen}>
          <Tooltip content="Capture an immutable snapshot of the current assessment">
            <PopoverTrigger
              render={<Button variant="ghost" size="sm" className="gap-1.5" />}
            >
              <Camera aria-hidden="true" />
              <span className="sr-only 2xl:not-sr-only">Capture cycle</span>
            </PopoverTrigger>
          </Tooltip>
          <PopoverContent align="end" className="w-80">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void capture();
              }}
            >
              <div>
                <p className="text-body font-medium">Capture planning cycle</p>
                <p className="mt-0.5 text-dense text-muted-foreground">
                  Freezes every module as a read-only baseline for later
                  comparison.
                </p>
              </div>
              <label className="block space-y-1 text-dense font-medium">
                <span>Cycle name</span>
                <input
                  required
                  maxLength={150}
                  autoFocus
                  className="form-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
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
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  {busy ? "Capturing…" : "Save snapshot"}
                </Button>
              </div>
            </form>
          </PopoverContent>
        </Popover>
      ) : null}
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
        Return to current assessment
      </button>
    </div>
  );
}
