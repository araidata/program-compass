"use client";
import { useState } from "react";
import {
  measuredLifecycles,
  technologyLifecycles,
} from "@/lib/domain/technology";
import { ConfirmDialog } from "@/components/ui/dialog";
import type { FindingView } from "@/lib/server/technology";
import { VisitLink, WebsiteCard } from "./website-card";
import { safeHref, type Lookups, type Option, type Tech } from "./model";

export function Pill({ lifecycle }: { lifecycle: string }) {
  const l = technologyLifecycles.find((x) => x.key === lifecycle);
  return (
    <span
      className="pill"
      style={{ "--c": `var(--s-${lifecycle})` } as React.CSSProperties}
    >
      <span className="dot" />
      {l?.label ?? lifecycle}
    </span>
  );
}

function Tokens({
  label,
  hint,
  ids,
  options,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  ids: string[];
  options: Option[];
  onChange: (ids: string[]) => void;
  disabled: boolean;
}) {
  const name = new Map(options.map((o) => [o.id, o.label]));
  return (
    <div className="tech-sec">
      <h3>
        {label} {hint && <small className="muted">{hint}</small>}
      </h3>
      {ids.map((id) => (
        <span className="tech-tok" key={id}>
          {name.get(id) ?? "Unknown"}
          {!disabled && (
            <button
              type="button"
              aria-label={`Remove ${name.get(id)}`}
              onClick={() => onChange(ids.filter((x) => x !== id))}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <select
          className="tech-add"
          value=""
          aria-label={`Add ${label.toLowerCase()}`}
          onChange={(e) => e.target.value && onChange([...ids, e.target.value])}
        >
          <option value="">
            + Add {label.toLowerCase().replace(/s$/, "")}
          </option>
          {options
            .filter((o) => !ids.includes(o.id))
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
        </select>
      )}
      {disabled && !ids.length && <span className="muted">None</span>}
    </div>
  );
}

const numberOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

export function TechnologyPanel({
  tech,
  lookups,
  findings,
  canEdit,
  onSave,
  onDelete,
  onClose,
  onResearch,
}: {
  tech: Tech;
  lookups: Lookups;
  findings: FindingView[];
  canEdit: boolean;
  onSave: (t: Tech) => Promise<void>;
  onDelete: (t: Tech) => Promise<void>;
  onClose: () => void;
  onResearch: (query: string) => void;
}) {
  const [d, setD] = useState(tech);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [badLink, setBadLink] = useState(false);
  const set = (p: Partial<Tech>) => setD((x) => ({ ...x, ...p }));
  const ro = !canEdit;
  const phases = [...new Set(technologyLifecycles.map((l) => l.phase))];
  const measured = measuredLifecycles.includes(d.lifecycle);
  const save = async () => {
    if (!d.name.trim()) return;
    setBusy(true);
    await onSave(d).finally(() => setBusy(false));
  };
  return (
    <>
      <header>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Pill lifecycle={d.lifecycle} />
          <input
            className="title"
            value={d.name}
            readOnly={ro}
            placeholder="Product name"
            aria-label="Product name"
            maxLength={150}
            onChange={(e) => set({ name: e.target.value })}
          />
          <div className="muted" style={{ fontSize: 12.5 }}>
            {tech.row
              ? ro
                ? "Read only"
                : "Changes save together"
              : "New technology"}
          </div>
        </div>
        <VisitLink url={d.websiteUrl} />
        <button
          type="button"
          className="x"
          aria-label="Close"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="body">
        <div className="tech-cols">
          <div>
            <div className="tech-sec">
              <h3>Description</h3>
              <textarea
                value={d.description}
                readOnly={ro}
                aria-label="Description"
                maxLength={4000}
                onChange={(e) => set({ description: e.target.value })}
              />
            </div>
            <Tokens
              label="Functions"
              hint="What this product does · a product can have several"
              ids={d.functionIds}
              options={lookups.functions}
              disabled={ro}
              onChange={(functionIds) => set({ functionIds })}
            />
            {measured && (
              <div className="tech-sec">
                <h3>Adoption</h3>
                <div className="tech-two">
                  {(
                    [
                      [
                        "deployed",
                        "Deployed",
                        "Share of the intended scope where it is installed and configured",
                      ],
                      [
                        "used",
                        "Used",
                        "Share of that deployment in active use: people, features or licences",
                      ],
                    ] as const
                  ).map(([k, label, help]) => (
                    <label className="tech-field" key={k}>
                      <span>
                        {label}
                        <b>{d[k] == null ? "Not measured" : `${d[k]}%`}</b>
                      </span>
                      <input
                        type="range"
                        aria-label={`${label} percentage`}
                        aria-valuetext={
                          d[k] == null ? "Not measured" : `${d[k]}%`
                        }
                        min={0}
                        max={100}
                        step={5}
                        disabled={ro}
                        value={d[k] ?? 0}
                        onChange={(e) => set({ [k]: Number(e.target.value) })}
                      />
                      <small>{help}</small>
                    </label>
                  ))}
                </div>
                <label className="tech-field">
                  <span>Measured against</span>
                  <input
                    className="inp"
                    aria-label="Adoption measured against"
                    value={d.adoptionScope}
                    readOnly={ro}
                    maxLength={300}
                    placeholder="e.g. 4,100 managed endpoints"
                    onChange={(e) => set({ adoptionScope: e.target.value })}
                  />
                </label>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {d.deployed == null && d.used == null
                    ? "Not measured yet"
                    : `Last updated ${d.adoptionUpdatedAt ?? "on save"}`}
                  {!ro && (d.deployed != null || d.used != null) && (
                    <button
                      type="button"
                      className="btn sm ghost"
                      onClick={() => set({ deployed: null, used: null })}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="tech-sec">
              <h3>
                Cost and effort <small className="muted">Optional</small>
              </h3>
              <div className="tech-two">
                <label className="tech-field">
                  <span>Annual cost ({d.currency})</span>
                  <span className="tech-cost">
                    <input
                      className="inp"
                      type="number"
                      aria-label={`Annual cost in ${d.currency}`}
                      min={0}
                      step="0.01"
                      readOnly={ro}
                      value={d.annualCost ?? ""}
                      style={
                        d.costBasis === "estimate"
                          ? { fontStyle: "italic" }
                          : undefined
                      }
                      onChange={(e) =>
                        set({ annualCost: numberOrNull(e.target.value) })
                      }
                    />
                    <select
                      className="inp"
                      aria-label="Cost basis"
                      disabled={ro}
                      value={d.costBasis}
                      onChange={(e) =>
                        set({
                          costBasis:
                            e.target.value === "actual" ? "actual" : "estimate",
                        })
                      }
                    >
                      <option value="estimate">Estimate</option>
                      <option value="actual">Actual</option>
                    </select>
                  </span>
                  {d.annualOperatingCost != null && (
                    <small>
                      Plus {d.annualOperatingCost.toLocaleString("en-US")}{" "}
                      {d.currency} operating cost recorded earlier
                    </small>
                  )}
                </label>
                <label className="tech-field">
                  <span>Management hours per month</span>
                  <input
                    className="inp"
                    type="number"
                    aria-label="Management hours per month"
                    min={0}
                    step="0.5"
                    readOnly={ro}
                    value={d.managementHours ?? ""}
                    onChange={(e) =>
                      set({ managementHours: numberOrNull(e.target.value) })
                    }
                  />
                  <small>Ongoing administration and upkeep</small>
                </label>
              </div>
            </div>
            <Tokens
              label="Domains"
              hint="Optional"
              ids={d.capabilityIds}
              options={lookups.capabilities}
              disabled={ro}
              onChange={(capabilityIds) => set({ capabilityIds })}
            />
            <Tokens
              label="Initiatives"
              hint="Optional"
              ids={d.initiativeIds}
              options={lookups.initiatives}
              disabled={ro}
              onChange={(initiativeIds) => set({ initiativeIds })}
            />
            {tech.row && (
              <div className="tech-sec">
                <h3>
                  Research notes{" "}
                  <small className="muted">
                    Findings saved to this product
                  </small>
                </h3>
                {findings.length ? (
                  findings.map((f) => (
                    <div className="tech-box" key={f.id}>
                      <strong>{f.name}</strong>
                      {f.vendor && <span className="muted"> · {f.vendor}</span>}
                      <p>{f.summary}</p>
                      {f.fit && <p>{f.fit}</p>}
                      {f.sources.map((s) => (
                        <a
                          key={s.url}
                          className="src"
                          href={safeHref(s.url)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          ↗ {s.title}
                        </a>
                      ))}
                    </div>
                  ))
                ) : (
                  <p className="muted" style={{ marginBottom: 8 }}>
                    No research saved yet.
                  </p>
                )}
                {!ro && (
                  <button
                    type="button"
                    className="btn sm ai"
                    onClick={() =>
                      onResearch(
                        lookups.functions.find((f) => f.id === d.functionIds[0])
                          ?.label ?? d.name,
                      )
                    }
                  >
                    ✦ Research alternatives
                  </button>
                )}
              </div>
            )}
          </div>
          <div>
            <WebsiteCard
              name={d.name}
              url={d.websiteUrl}
              saved={tech.row ? { id: tech.id, url: tech.websiteUrl } : null}
              readOnly={ro}
              onChange={(websiteUrl) => set({ websiteUrl })}
              onInvalid={setBadLink}
            />
            <div className="tech-sec">
              <h3>Lifecycle</h3>
              <div
                className="tech-steps"
                role="radiogroup"
                aria-label="Lifecycle"
              >
                {phases.map((p) => (
                  <div key={p}>
                    <h4>{p}</h4>
                    {technologyLifecycles
                      .filter((l) => l.phase === p)
                      .map((l) => (
                        <button
                          type="button"
                          role="radio"
                          key={l.key}
                          disabled={ro}
                          aria-checked={d.lifecycle === l.key}
                          style={
                            {
                              "--c": `var(--s-${l.key})`,
                            } as React.CSSProperties
                          }
                          onClick={() => set({ lifecycle: l.key })}
                        >
                          <span className="rd" />
                          <span>
                            <b>{l.label}</b>
                            <small>{l.description}</small>
                          </span>
                        </button>
                      ))}
                  </div>
                ))}
              </div>
            </div>
            <label className="tech-field">
              <span>Vendor</span>
              <input
                className="inp"
                aria-label="Vendor"
                value={d.vendor}
                readOnly={ro}
                maxLength={150}
                placeholder="Not selected yet"
                onChange={(e) => set({ vendor: e.target.value })}
              />
            </label>
            <label className="tech-field">
              <span>Responsible team</span>
              <select
                className="inp"
                aria-label="Responsible team"
                value={d.teamId ?? ""}
                disabled={ro}
                onChange={(e) => set({ teamId: e.target.value || null })}
              >
                <option value="">Not assigned</option>
                {lookups.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>
      <footer>
        {canEdit && tech.row && (
          <button
            type="button"
            className="btn ghost danger"
            onClick={() => setConfirm(true)}
          >
            Delete
          </button>
        )}
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose}>
          {canEdit ? "Cancel" : "Close"}
        </button>
        {canEdit && (
          <button
            type="button"
            className="btn p"
            disabled={busy || badLink || !d.name.trim()}
            onClick={save}
          >
            {busy ? "Saving…" : tech.row ? "Save changes" : "Add technology"}
          </button>
        )}
      </footer>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete ${tech.name}?`}
        description="Products referenced by renewal history cannot be deleted; set them to Retired instead."
        confirmLabel="Delete"
        destructive
        onConfirm={() => void onDelete(tech)}
      />
    </>
  );
}
