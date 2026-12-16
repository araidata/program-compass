"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { objectiveCapabilities, type ContextData } from "@/lib/domain/context";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";
import { useScope } from "@/components/use-scope";
import { useHistorical } from "@/components/planning/historical-provider";
import {
  LinkRow,
  LinkSearch,
  ViaPicker,
} from "@/components/strategy/link-editor";
import { Button } from "@/components/ui/button";
import { withScope, withCycle } from "@/lib/pillars";
import { announcePlanningChange } from "./domain-links";

const ids = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const titles = (rows: PlanningRow[]) =>
  rows.map((r) => String(r.values.title)).join(", ");

/**
 * Objectives served by a Domain, through Initiatives that impact it or
 * deficiencies they address. Adding or removing one edits those links.
 */
export function ContextLinks({
  capabilityId,
  capabilityName,
  planning = null,
  canEdit = false,
  onChanged,
}: {
  capabilityId: string;
  capabilityName: string;
  planning?: PlanningData | null;
  canEdit?: boolean;
  /** Planning rows changed revision; reload them. */
  onChanged?: () => Promise<unknown>;
}) {
  const [state, setState] = useState<{
    data: ContextData | null;
    error: boolean;
    loaded: boolean;
  }>({ data: null, error: false, loaded: false });
  const [version, setVersion] = useState(0);
  const [picking, setPicking] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const scope = useScope();
  const historical = useHistorical();
  useEffect(() => {
    if (historical) return;
    const controller = new AbortController();
    fetch("/api/context", { signal: controller.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((p) => setState({ data: p.data, error: false, loaded: true }))
      .catch(() => {
        if (!controller.signal.aborted)
          setState({ data: null, error: true, loaded: true });
      });
    return () => controller.abort();
  }, [capabilityId, historical, version]);
  const effective = historical
    ? { data: historical.dataset?.context ?? null, error: false, loaded: true }
    : state;
  const rows = planning?.rows ?? [];
  const editable = canEdit && !historical && !!planning;
  const active = effective.data?.objectives.filter((o) => o.active) ?? [];
  // How each objective reaches this domain.
  const through = (objectiveId: string) => ({
    initiatives: rows.filter(
      (r) =>
        r.kind === "initiative" &&
        ids(r.values.capabilityIds).includes(capabilityId) &&
        ids(r.values.objectiveIds).includes(objectiveId),
    ),
    deficiencies: rows.filter(
      (r) =>
        r.kind === "issue" &&
        ids(r.values.capabilityIds).includes(capabilityId) &&
        (active
          .find((o) => o.id === objectiveId)
          ?.deficiencyIds.includes(r.id) ??
          false),
    ),
  });
  const objectives = active
    .filter(
      (o) =>
        (historical
          ? objectiveCapabilities(o, historical.dataset?.planning ?? null)
          : o.capabilityIds
        ).includes(capabilityId) || through(o.id).deficiencies.length > 0,
    )
    .sort((a, b) => a.title.localeCompare(b.title));

  const save = useCallback(
    async (body: unknown, done: string) => {
      setBusy(true);
      setMessage("");
      try {
        const r = await fetch("/api/domain-links", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const result = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(result.error?.message ?? "Save failed");
        setPicking(null);
        setConfirming(null);
        setVersion((v) => v + 1);
        await onChanged?.();
        announcePlanningChange();
        setMessage(done);
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Save failed");
      } finally {
        setBusy(false);
      }
    },
    [onChanged],
  );

  const href = (title: string) =>
    withCycle(
      withScope(
        `/objectives?view=objectives&search=${encodeURIComponent(title)}`,
        scope,
      ),
      historical?.cycleId ?? null,
    );
  const objectiveInitiatives = (objectiveId: string) =>
    rows.filter(
      (r) =>
        r.kind === "initiative" &&
        ids(r.values.objectiveIds).includes(objectiveId),
    );

  return (
    <section className="space-y-2 border-t px-5 py-4">
      <h3 className="text-xs font-semibold text-muted-foreground">
        Strategic objectives
      </h3>
      {!effective.loaded ? (
        <p className="text-xs">Loading relationships…</p>
      ) : effective.error ? (
        <p className="text-xs">
          Context unavailable. Reopen this panel to retry.
        </p>
      ) : !editable ? (
        <>
          <p className="text-xs">{objectives.length} objectives</p>
          <ul className="space-y-1 text-sm">
            {objectives.map((o) => (
              <li key={o.id}>
                <Link
                  className="text-link hover:underline"
                  href={href(o.title)}
                >
                  {o.title}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="rounded-md border text-sm">
          <ul>
            {objectives.map((o) => {
              const via = through(o.id);
              const shared = via.initiatives.filter(
                (r) => ids(r.values.objectiveIds).length > 1,
              );
              return confirming === o.id ? (
                <li
                  key={o.id}
                  className="border-t border-hairline bg-critical-subtle/40 px-3 py-2.5 first:border-t-0"
                >
                  <p className="text-dense">
                    Remove <b>{o.title}</b>?{" "}
                    {via.initiatives.length > 0 &&
                      `${capabilityName} is taken off ${titles(via.initiatives)}. `}
                    {via.deficiencies.length > 0 &&
                      `The objective stops addressing ${titles(via.deficiencies)}.`}
                  </p>
                  {shared.length > 0 && (
                    <p className="mt-1 text-meta text-caution">
                      {titles(shared)} also serve
                      {shared.length === 1 ? "s" : ""} another objective, which
                      loses this domain too.
                    </p>
                  )}
                  <div className="mt-2 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void save(
                          {
                            initiativeDomains: via.initiatives.map((r) => ({
                              initiativeId: r.id,
                              capabilityId,
                              linked: false,
                            })),
                            objectiveDeficiencies: via.deficiencies.map(
                              (r) => ({
                                objectiveId: o.id,
                                deficiencyId: r.id,
                                linked: false,
                              }),
                            ),
                          },
                          `Removed ${o.title}`,
                        )
                      }
                    >
                      Remove
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setConfirming(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </li>
              ) : (
                <LinkRow
                  key={o.id}
                  name={
                    <Link
                      className="text-link hover:underline"
                      href={href(o.title)}
                    >
                      {o.title}
                    </Link>
                  }
                  via={
                    <>
                      {via.initiatives.length > 0 && (
                        <>
                          Through{" "}
                          {via.initiatives.map((r, n) => (
                            <span key={r.id}>
                              {n > 0 && ", "}
                              <InitiativeLink id={r.id}>
                                {String(r.values.title)}
                              </InitiativeLink>
                            </span>
                          ))}
                        </>
                      )}
                      {via.deficiencies.length > 0 && (
                        <>
                          {via.initiatives.length > 0 && " · "}Addresses{" "}
                          {titles(via.deficiencies)}
                        </>
                      )}
                    </>
                  }
                  aside={o.targetPeriod}
                  removeLabel={`Remove ${o.title}`}
                  onRemove={() => setConfirming(o.id)}
                />
              );
            })}
            {!objectives.length && (
              <li className="px-3 py-2 text-meta text-muted-foreground">
                No objectives yet
              </li>
            )}
          </ul>
          {picking ? (
            <ViaPicker
              key={picking}
              question={
                <>
                  <b>{active.find((o) => o.id === picking)?.title}</b>: which of
                  its initiatives impacts {capabilityName}?
                </>
              }
              multiple
              choices={objectiveInitiatives(picking).map((r) => ({
                id: r.id,
                label: String(r.values.title),
              }))}
              empty="This objective has no initiatives yet. Add one from the Roadmap first."
              confirm="Add objective"
              busy={busy}
              onCancel={() => setPicking(null)}
              onConfirm={(chosen) =>
                void save(
                  {
                    initiativeDomains: chosen.map((initiativeId) => ({
                      initiativeId,
                      capabilityId,
                      linked: true,
                    })),
                  },
                  `Added ${active.find((o) => o.id === picking)?.title}`,
                )
              }
            />
          ) : (
            <LinkSearch
              label="Add an objective"
              options={active
                .filter((o) => !objectives.includes(o))
                .sort((a, b) => a.title.localeCompare(b.title))
                .map((o) => ({
                  id: o.id,
                  label: o.title,
                  hint: `${objectiveInitiatives(o.id).length} initiatives${o.targetPeriod ? ` · ${o.targetPeriod}` : ""}`,
                }))}
              onPick={setPicking}
            />
          )}
        </div>
      )}
      <p role="status" className="text-meta text-muted-foreground">
        {message}
      </p>
      <Link
        className="text-xs text-link hover:underline"
        href={withCycle(
          withScope("/objectives", scope),
          historical?.cycleId ?? null,
        )}
      >
        Manage objectives
      </Link>
    </section>
  );
}
