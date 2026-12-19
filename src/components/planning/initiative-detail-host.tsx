"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { initiativeOpenEvent, type InitiativeRequest } from "./initiative-link";
import { notify } from "@/components/ui/toast";
import { MethodProvider } from "./method-provider";
import { HistoricalProvider } from "./historical-provider";
import type { PlanningData } from "@/lib/domain/planning";
import type { FinanceData } from "@/lib/domain/finance";
import type { WorkforceData } from "@/lib/domain/workforce";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { Methods } from "@/lib/domain/methods";
import type { SnapshotDataset } from "@/lib/server/snapshots";
const Workspace = dynamic(() =>
  import("./planning-workspace").then((m) => m.PlanningWorkspace),
);
type Context = {
  initial: PlanningData;
  finance: FinanceData | null;
  workforce: WorkforceData | null;
  capabilities: CapabilityView[];
  methods: Methods;
  canEdit: boolean;
  now: string;
  cycle: { id: string; dataset: SnapshotDataset | null } | null;
};

export function InitiativeDetailHost() {
  const [opened, setOpened] = useState<{
    request: InitiativeRequest;
    context: Context;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const activeRequest = useRef<InitiativeRequest | null>(null);
  const refreshVersion = useRef(0);
  const origin = useRef<HTMLElement | null>(null);
  const params = useSearchParams();
  const router = useRouter();
  const cycleId = params.get("cycle");
  useEffect(() => {
    const open = async (event: Event) => {
      const request = (event as CustomEvent<InitiativeRequest>).detail;
      controller.current?.abort();
      const next = new AbortController();
      controller.current = next;
      origin.current = document.activeElement as HTMLElement;
      setLoading(true);
      try {
        const cycle = request.cycleId ?? cycleId;
        const response = await fetch(
          `/api/planning/initiative-context${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`,
          { cache: "no-store", signal: next.signal },
        );
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error?.message ?? "Unable to open initiative.");
        const context: Context = body.data;
        if (
          !context.initial.rows.some(
            (r) => r.kind === "initiative" && r.id === request.id,
          )
        )
          throw new Error("This initiative is no longer available.");
        activeRequest.current = request;
        setOpened({ request, context });
      } catch (error) {
        if (!next.signal.aborted)
          notify({
            title:
              error instanceof Error
                ? error.message
                : "Unable to open initiative.",
            type: "error",
          });
      } finally {
        if (!next.signal.aborted) setLoading(false);
      }
    };
    window.addEventListener(initiativeOpenEvent, open);
    return () => {
      window.removeEventListener(initiativeOpenEvent, open);
      controller.current?.abort();
      activeRequest.current = null;
    };
  }, [cycleId]);
  useEffect(() => {
    const changed = () => {
      router.refresh();
      const request = activeRequest.current;
      if (!request) return;
      const version = ++refreshVersion.current;
      const cycle = request.cycleId ?? cycleId;
      void fetch(
        `/api/planning/initiative-context${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`,
        { cache: "no-store" },
      )
        .then(async (response) => {
          if (!response.ok) throw new Error();
          return response.json();
        })
        .then((body) => {
          if (
            activeRequest.current === request &&
            refreshVersion.current === version
          )
            setOpened({ request, context: body.data });
        })
        .catch(() =>
          notify({
            title:
              "Saved, but initiative context could not refresh. Reopen to retry.",
            type: "error",
          }),
        );
    };
    window.addEventListener("program-compass:planning-changed", changed);
    return () =>
      window.removeEventListener("program-compass:planning-changed", changed);
  }, [router, cycleId]);
  const close = () => {
    activeRequest.current = null;
    setOpened(null);
    requestAnimationFrame(
      () =>
        origin.current?.isConnected &&
        origin.current.focus({ preventScroll: true }),
    );
  };
  let panel = opened ? (
    <Workspace
      key={`${opened.request.id}:${opened.request.scenarioId ?? ""}:${opened.context.cycle?.id ?? ""}`}
      {...opened.context}
      canEdit={opened.context.canEdit && !params.has("release")}
      kinds={["initiative"]}
      detail={{
        id: opened.request.id,
        scenarioId: opened.request.scenarioId,
        onClose: close,
      }}
    />
  ) : null;
  if (opened?.context.cycle)
    panel = (
      <HistoricalProvider
        cycleId={opened.context.cycle.id}
        dataset={opened.context.cycle.dataset}
      >
        {panel}
      </HistoricalProvider>
    );
  return (
    <>
      {loading && (
        <p
          role="status"
          className="fixed right-6 bottom-6 z-50 rounded border bg-card px-4 py-2 text-dense"
        >
          Opening initiative…
        </p>
      )}
      {opened && (
        <MethodProvider methods={opened.context.methods}>
          {panel}
        </MethodProvider>
      )}
    </>
  );
}
