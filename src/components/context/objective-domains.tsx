"use client";
import { InitiativeLink } from "@/components/planning/initiative-link";

import { useEffect, useMemo, useState } from "react";
import {
  LinkGroup,
  LinkRow,
  LinkSearch,
  ViaPicker,
} from "@/components/strategy/link-editor";
import type { CapabilityView } from "@/lib/domain/capabilities";
import type { DomainLinks } from "@/lib/domain/context";
import type { PlanningData, PlanningRow } from "@/lib/domain/planning";

/** Link changes sent with the objective save. */
export type ObjectiveLinkChanges = {
  initiativeDomains: DomainLinks["initiativeDomains"];
  objectiveDeficiencies: { deficiencyId: string; linked: boolean }[];
};

const ids = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const titles = (rows: PlanningRow[]) =>
  rows.map((r) => String(r.values.title)).join(", ");

/**
 * Domains of an objective. Associated Domains come from its Initiatives and
 * supported Domains from the deficiencies it addresses, so editing here edits
 * those links; nothing is stored on the objective itself.
 */
export function ObjectiveDomains({
  objectiveId,
  deficiencyIds,
  planning,
  capabilities,
  onChange,
}: {
  objectiveId?: string;
  deficiencyIds: string[];
  planning: PlanningData | null;
  capabilities: CapabilityView[];
  onChange: (changes: ObjectiveLinkChanges) => void;
}) {
  const rows = useMemo(() => planning?.rows ?? [], [planning]);
  const initiatives = useMemo(
    () =>
      objectiveId
        ? rows.filter(
            (r) =>
              r.kind === "initiative" &&
              ids(r.values.objectiveIds).includes(objectiveId),
          )
        : [],
    [rows, objectiveId],
  );
  const issues = rows.filter((r) => r.kind === "issue");
  const name = (id: string) =>
    capabilities.find((c) => c.id === id)?.name ?? "Domain";
  const level = (id: string) => {
    const c = capabilities.find((x) => x.id === id);
    return !c
      ? null
      : !c.applicable
        ? "Not applicable"
        : `Maturity ${c.currentLevel ?? "not assessed"}`;
  };
  // Pending changes, applied when the objective is saved.
  const [added, setAdded] = useState<
    { kind: "assoc" | "sup"; capabilityId: string; via: string[] }[]
  >([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState<{
    kind: "assoc" | "sup";
    capabilityId: string;
  } | null>(null);

  const linked = (kind: "assoc" | "sup") => {
    const map = new Map<string, PlanningRow[]>();
    const add = (capabilityId: string, r: PlanningRow) =>
      map.set(capabilityId, [...(map.get(capabilityId) ?? []), r]);
    if (kind === "assoc")
      for (const r of initiatives)
        for (const c of ids(r.values.capabilityIds)) add(c, r);
    else
      for (const r of issues.filter((i) => deficiencyIds.includes(i.id)))
        for (const c of ids(r.values.capabilityIds)) add(c, r);
    return map;
  };
  const assoc = linked("assoc");
  const sup = linked("sup");

  const changes = useMemo<ObjectiveLinkChanges>(() => {
    const result: ObjectiveLinkChanges = {
      initiativeDomains: [],
      objectiveDeficiencies: [],
    };
    for (const a of added)
      for (const v of a.via)
        if (a.kind === "assoc")
          result.initiativeDomains.push({
            initiativeId: v,
            capabilityId: a.capabilityId,
            linked: true,
          });
        else
          result.objectiveDeficiencies.push({ deficiencyId: v, linked: true });
    for (const key of removed) {
      const [kind, capabilityId] = key.split(":");
      for (const r of (kind === "assoc" ? assoc : sup).get(capabilityId) ?? [])
        if (kind === "assoc")
          result.initiativeDomains.push({
            initiativeId: r.id,
            capabilityId,
            linked: false,
          });
        else
          result.objectiveDeficiencies.push({
            deficiencyId: r.id,
            linked: false,
          });
    }
    return result;
    // assoc and sup derive from the saved rows, which do not change while editing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [added, removed]);
  useEffect(() => onChange(changes), [changes, onChange]);

  const section = (kind: "assoc" | "sup") => {
    const map = kind === "assoc" ? assoc : sup;
    const fresh = added.filter((a) => a.kind === kind);
    const taken = new Set([...map.keys(), ...fresh.map((a) => a.capabilityId)]);
    // A supported domain needs an unresolved deficiency to address.
    const open = (capabilityId: string) =>
      issues.filter(
        (i) =>
          ids(i.values.capabilityIds).includes(capabilityId) &&
          i.values.status !== "resolved" &&
          !deficiencyIds.includes(i.id),
      );
    const options = capabilities
      .filter(
        (c) => !taken.has(c.id) && (kind === "assoc" || open(c.id).length > 0),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => ({
        id: c.id,
        label: c.name,
        hint:
          kind === "sup"
            ? `${open(c.id).length} open deficienc${open(c.id).length === 1 ? "y" : "ies"}`
            : (level(c.id) ?? undefined),
      }));
    const rowsShown = [
      ...[...map].map(([capabilityId, via]) => ({
        capabilityId,
        via,
        isNew: false,
      })),
      ...fresh.map((a) => ({
        capabilityId: a.capabilityId,
        via: rows.filter((r) => a.via.includes(r.id)),
        isNew: true,
      })),
    ].sort((a, b) => name(a.capabilityId).localeCompare(name(b.capabilityId)));
    return (
      <LinkGroup
        title={kind === "assoc" ? "Associated" : "Supported"}
        note={
          kind === "assoc"
            ? "impacted by this objective's initiatives"
            : "deficiencies this objective commits to address"
        }
      >
        <ul>
          {rowsShown.map(({ capabilityId, via, isNew }) => {
            const key = `${kind}:${capabilityId}`;
            const removing = removed.has(key);
            const shared =
              kind === "assoc"
                ? via.filter((r) => ids(r.values.objectiveIds).length > 1)
                : [];
            return (
              <LinkRow
                key={key}
                name={name(capabilityId)}
                via={
                  <>
                    {kind === "assoc" ? "Through " : "Addresses "}
                    {via.map((r, n) => (
                      <span key={r.id}>
                        {n > 0 && ", "}
                        {r.kind === "initiative" ? (
                          <InitiativeLink id={r.id}>
                            {String(r.values.title)}
                          </InitiativeLink>
                        ) : (
                          String(r.values.title)
                        )}
                      </span>
                    ))}
                  </>
                }
                aside={level(capabilityId)}
                state={isNew ? "new" : removing ? "removing" : undefined}
                warning={
                  removing && shared.length
                    ? `${titles(shared)} also serve${shared.length === 1 ? "s" : ""} another objective; the domain is removed from ${shared.length === 1 ? "that initiative" : "those initiatives"} everywhere.`
                    : undefined
                }
                removeLabel={`Remove ${name(capabilityId)}`}
                onRemove={() =>
                  isNew
                    ? setAdded((list) =>
                        list.filter(
                          (a) =>
                            !(
                              a.kind === kind && a.capabilityId === capabilityId
                            ),
                        ),
                      )
                    : setRemoved((s) => new Set(s).add(key))
                }
                onUndo={() =>
                  setRemoved((s) => {
                    const next = new Set(s);
                    next.delete(key);
                    return next;
                  })
                }
              />
            );
          })}
          {!rowsShown.length && (
            <li className="px-3 py-2 text-meta text-muted-foreground">
              None yet
            </li>
          )}
        </ul>
        {picking?.kind === kind ? (
          <ViaPicker
            key={picking.capabilityId}
            question={
              <>
                <b>{name(picking.capabilityId)}</b>:{" "}
                {kind === "assoc"
                  ? "which of this objective's initiatives impacts it?"
                  : "which deficiency does this objective address?"}
              </>
            }
            multiple={kind === "assoc"}
            choices={
              kind === "assoc"
                ? initiatives.map((r) => ({
                    id: r.id,
                    label: String(r.values.title),
                    hint:
                      ids(r.values.objectiveIds).length > 1
                        ? "also serves another objective"
                        : undefined,
                  }))
                : open(picking.capabilityId).map((r) => ({
                    id: r.id,
                    label: String(r.values.title),
                  }))
            }
            empty={
              objectiveId
                ? "Associate an initiative with this objective and save it first."
                : "Save the objective with its initiatives first."
            }
            confirm="Add domain"
            onCancel={() => setPicking(null)}
            onConfirm={(via) => {
              setAdded((list) => [
                ...list,
                { kind, capabilityId: picking.capabilityId, via },
              ]);
              setPicking(null);
            }}
          />
        ) : (
          <LinkSearch
            label={
              kind === "assoc"
                ? "Add an associated domain"
                : "Add a supported domain"
            }
            options={options}
            onPick={(capabilityId) => setPicking({ kind, capabilityId })}
          />
        )}
      </LinkGroup>
    );
  };

  const count = added.length + removed.size;
  return (
    <section aria-label="Domains">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-dense font-medium">Domains</span>
        {count > 0 && (
          <span className="text-meta text-muted-foreground">
            {count} change{count === 1 ? "" : "s"} on save
          </span>
        )}
      </div>
      <div className="overflow-visible rounded-md border">
        {section("assoc")}
        {section("sup")}
      </div>
      <p className="mt-1.5 text-meta text-muted-foreground">
        Domains come from initiatives and deficiencies, so the Domains page
        shows the same change.
      </p>
    </section>
  );
}
