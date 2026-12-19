"use client";
import { useMemo, useState } from "react";
import { ChevronDown, Link2, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  badgeTones,
  componentKinds,
  effectiveOption,
  optionSchema,
  priorities,
  selectedOption,
  type CanvasContent,
  type CombinationResult,
  type DesignComponent,
  type DesignOption,
  type BadgeTone,
  type Layer,
  type TechRef,
} from "@/lib/domain/solution-design";
import { kindMeta, money, newId, signedMoney, zoneColors } from "./model";
import { Avatar, NOTE_TONE_LABEL, type Selection } from "./design-canvas";

const layerLabel: Record<Layer, string> = {
  both: "Current and target",
  current: "Current state only",
  target: "Target state only",
};

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="sd-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

const toneLabel: Record<BadgeTone, string> = {
  positive: "Green",
  caution: "Yellow",
  critical: "Red",
  neutral: "Grey",
  ai: "Purple",
};

const badgePresets = (c: DesignComponent) =>
  [
    { key: "new", text: "New", tone: "positive" },
    { key: "stays", text: "Stays", tone: "neutral" },
    {
      key: "replaces",
      text: `Replaces ${c.current?.name ?? "current system"}`,
      tone: "caution",
    },
    { key: "review", text: "Under review", tone: "neutral" },
    { key: "eliminated", text: "Eliminated", tone: "critical" },
  ] as const;

function BadgeField({
  c,
  set,
}: {
  c: DesignComponent;
  set: (patch: Partial<DesignComponent>) => void;
}) {
  const presets = badgePresets(c);
  const b = c.badge;
  const [editing, setEditing] = useState(false);
  const value = !b
    ? "auto"
    : !b.text
      ? "none"
      : (presets.find((p) => p.text === b.text && p.tone === b.tone)?.key ??
        "custom");
  const choose = (v: string) => {
    if (v === "auto") return set({ badge: null });
    if (v === "none") return set({ badge: { text: "", tone: "neutral" } });
    if (v === "custom")
      return set({
        badge: { text: b?.text || "Badge", tone: b?.tone ?? "neutral" },
      });
    const p = presets.find((x) => x.key === v);
    if (p) set({ badge: { text: p.text, tone: p.tone } });
  };
  return (
    <>
      <Field label="Badge">
        <select
          className="sd-input"
          value={value}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="auto">Automatic</option>
          <option value="none">No badge</option>
          {presets.map((p) => (
            <option key={p.key} value={p.key}>
              {p.text}
            </option>
          ))}
          <option value="custom">Custom…</option>
        </select>
      </Field>
      {b && (b.text || editing) ? (
        <div className="sd-badge-edit">
          <input
            className="sd-input"
            value={b.text}
            maxLength={40}
            aria-label="Badge text"
            onFocus={() => setEditing(true)}
            onBlur={() => setEditing(false)}
            onChange={(e) => set({ badge: { ...b, text: e.target.value } })}
          />
          <select
            className="sd-input"
            value={b.tone}
            aria-label="Badge colour"
            onChange={(e) =>
              set({ badge: { ...b, tone: e.target.value as BadgeTone } })
            }
          >
            {badgeTones.map((t) => (
              <option key={t} value={t}>
                {toneLabel[t]}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </>
  );
}

const numberOrNull = (v: string) =>
  v.trim() === "" ? null : Math.max(0, Number(v));

function NumberInput({
  value,
  onChange,
  placeholder,
  step = 1,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      className="sd-input tabular"
      value={value ?? ""}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => onChange(numberOrNull(e.target.value))}
    />
  );
}

export function DesignInspector({
  doc,
  onChange,
  selection,
  onSelect,
  combinationId,
  result,
  techs,
  canEdit,
  pageTitle,
}: {
  doc: CanvasContent;
  onChange: (next: CanvasContent) => void;
  selection: Selection;
  onSelect: (s: Selection) => void;
  combinationId: string | null;
  result: CombinationResult;
  techs: TechRef[];
  canEdit: boolean;
  pageTitle: string;
}) {
  const techMap = useMemo(() => new Map(techs.map((t) => [t.id, t])), [techs]);
  if (selection?.type === "component") {
    const c = doc.components.find((x) => x.id === selection.id);
    if (c)
      return (
        <ComponentEditor
          key={c.id}
          c={c}
          doc={doc}
          onChange={onChange}
          onSelect={onSelect}
          combinationId={combinationId}
          techs={techs}
          techMap={techMap}
          canEdit={canEdit}
          conflict={
            result.conflicts.find((x) => x.componentId === c.id)?.message ??
            null
          }
        />
      );
  }
  if (selection?.type === "flow") {
    const f = doc.flows.find((x) => x.id === selection.id);
    if (f) {
      const set = (patch: Partial<typeof f>) =>
        onChange({
          ...doc,
          flows: doc.flows.map((x) => (x.id === f.id ? { ...x, ...patch } : x)),
        });
      const name = (id: string) =>
        doc.components.find((c) => c.id === id)?.label ?? "?";
      return (
        <fieldset className="sd-insp" disabled={!canEdit}>
          <p className="sd-eyebrow">Flow</p>
          <h2 className="sd-title">
            {name(f.from)} → {name(f.to)}
          </h2>
          <Field label="Label">
            <input
              className="sd-input"
              value={f.label}
              maxLength={80}
              placeholder="e.g. Syslog / CEF"
              onChange={(e) => set({ label: e.target.value })}
            />
          </Field>
          <Field label="Step number">
            <input
              className="sd-input"
              type="number"
              min={1}
              max={99}
              value={f.step ?? ""}
              placeholder="None"
              onChange={(e) => {
                const v = Math.round(Number(e.target.value));
                set({
                  step:
                    e.target.value === "" || !Number.isFinite(v)
                      ? null
                      : Math.min(99, Math.max(1, v)),
                });
              }}
            />
          </Field>
          <Field label="Appears in">
            <select
              className="sd-input"
              value={f.layer}
              onChange={(e) => set({ layer: e.target.value as Layer })}
            >
              {Object.entries(layerLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <label className="sd-check">
            <input
              type="checkbox"
              checked={f.secondary}
              onChange={(e) => set({ secondary: e.target.checked })}
            />
            Secondary flow (dashed; not a delivery dependency)
          </label>
          <div className="sd-row-actions">
            <Button
              variant="outline"
              size="sm"
              onClick={() => set({ from: f.to, to: f.from })}
            >
              Reverse direction
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-critical"
              onClick={() => {
                onChange({
                  ...doc,
                  flows: doc.flows.filter((x) => x.id !== f.id),
                });
                onSelect(null);
              }}
            >
              <Trash2 /> Delete flow
            </Button>
          </div>
        </fieldset>
      );
    }
  }
  if (selection?.type === "note") {
    const n = doc.notes.find((x) => x.id === selection.id);
    if (n) {
      const set = (patch: Partial<typeof n>) =>
        onChange({
          ...doc,
          notes: doc.notes.map((x) => (x.id === n.id ? { ...x, ...patch } : x)),
        });
      return (
        <fieldset className="sd-insp" disabled={!canEdit}>
          <p className="sd-eyebrow">Note</p>
          <Field label="Type">
            <select
              className="sd-input"
              value={n.tone}
              onChange={(e) => set({ tone: e.target.value as typeof n.tone })}
            >
              {Object.entries(NOTE_TONE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Number">
            <input
              className="sd-input"
              type="number"
              min={1}
              max={99}
              value={n.number ?? ""}
              placeholder="None"
              onChange={(e) => {
                const v = Math.round(Number(e.target.value));
                set({
                  number:
                    e.target.value === "" || !Number.isFinite(v)
                      ? null
                      : Math.min(99, Math.max(1, v)),
                });
              }}
            />
          </Field>
          <Field label="Heading">
            <input
              className="sd-input"
              value={n.title}
              maxLength={80}
              onChange={(e) => set({ title: e.target.value })}
            />
          </Field>
          <Field label="Text">
            <textarea
              className="sd-input"
              rows={5}
              value={n.text}
              maxLength={600}
              onChange={(e) => set({ text: e.target.value })}
            />
          </Field>
          <Field label="Width">
            <input
              className="sd-input"
              type="number"
              min={140}
              max={600}
              step={10}
              value={n.width}
              onChange={(e) =>
                set({
                  width: Math.min(
                    600,
                    Math.max(140, Math.round(Number(e.target.value) || 240)),
                  ),
                })
              }
            />
          </Field>
          <Field label="Appears in">
            <select
              className="sd-input"
              value={n.layer}
              onChange={(e) => set({ layer: e.target.value as Layer })}
            >
              {Object.entries(layerLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Button
            variant="ghost"
            size="sm"
            className="text-critical"
            onClick={() => {
              onChange({
                ...doc,
                notes: doc.notes.filter((x) => x.id !== n.id),
              });
              onSelect(null);
            }}
          >
            <Trash2 /> Delete note
          </Button>
        </fieldset>
      );
    }
  }
  if (selection?.type === "zone") {
    const z = doc.zones.find((x) => x.id === selection.id);
    if (z) {
      const set = (patch: Partial<typeof z>) =>
        onChange({
          ...doc,
          zones: doc.zones.map((x) => (x.id === z.id ? { ...x, ...patch } : x)),
        });
      return (
        <fieldset className="sd-insp" disabled={!canEdit}>
          <p className="sd-eyebrow">Boundary</p>
          <Field label="Name">
            <input
              className="sd-input"
              value={z.label}
              maxLength={120}
              onChange={(e) => set({ label: e.target.value || "Boundary" })}
            />
          </Field>
          <Field label="Colour">
            <span className="sd-swatches">
              {Object.entries(zoneColors).map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  aria-label={k}
                  aria-pressed={z.color === k}
                  style={{ background: v }}
                  onClick={() => set({ color: k })}
                />
              ))}
            </span>
          </Field>
          <Field label="Appears in">
            <select
              className="sd-input"
              value={z.layer}
              onChange={(e) => set({ layer: e.target.value as Layer })}
            >
              {Object.entries(layerLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <p className="sd-hint">
            Drag the label to move the boundary with everything inside it. Drag
            the corners to resize.
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="text-critical"
            onClick={() => {
              onChange({
                ...doc,
                zones: doc.zones.filter((x) => x.id !== z.id),
                components: doc.components.map((c) =>
                  c.zoneId === z.id ? { ...c, zoneId: null } : c,
                ),
              });
              onSelect(null);
            }}
          >
            <Trash2 /> Delete boundary (keeps components)
          </Button>
        </fieldset>
      );
    }
  }
  return (
    <PageSummary
      doc={doc}
      onChange={onChange}
      result={result}
      canEdit={canEdit}
      pageTitle={pageTitle}
      combinationId={combinationId}
    />
  );
}

function PageSummary({
  doc,
  onChange,
  result,
  canEdit,
  pageTitle,
  combinationId,
}: {
  doc: CanvasContent;
  onChange: (next: CanvasContent) => void;
  result: CombinationResult;
  canEdit: boolean;
  pageTitle: string;
  combinationId: string | null;
}) {
  const combo =
    doc.combinations.find((c) => c.id === combinationId) ?? doc.combinations[0];
  const [decision, setDecision] = useState("");
  return (
    <fieldset className="sd-insp" disabled={!canEdit}>
      <p className="sd-eyebrow">Page</p>
      <h2 className="sd-title">{pageTitle}</h2>
      <textarea
        className="sd-input sd-area"
        rows={3}
        value={doc.summary}
        maxLength={4000}
        placeholder="What is this design for? Constraints, scope, the decision it supports…"
        onChange={(e) => onChange({ ...doc, summary: e.target.value })}
      />
      {combo ? (
        <>
          <p className="sd-eyebrow mt-5">{combo.name}</p>
          <div className="sd-stats">
            <div>
              <small>Year one</small>
              <b>{money(result.yearOne)}</b>
            </div>
            <div>
              <small>3-year net</small>
              <b>{money(result.threeYear)}</b>
            </div>
            <div>
              <small>Net run-rate</small>
              <b>{signedMoney(result.netAnnual)}</b>
            </div>
            <div>
              <small>Delivery</small>
              <b>~{result.weeks} weeks</b>
            </div>
            <div>
              <small>Ops workforce</small>
              <b>{result.opsFte.toFixed(1)} FTE</b>
            </div>
            <div>
              <small>Custom integrations</small>
              <b>{result.integrations}</b>
            </div>
          </div>
          {result.unestimated.length ? (
            <p className="sd-hint">
              Not yet estimated:{" "}
              {result.unestimated.map((u) => u.name).join(", ")}.
            </p>
          ) : null}
        </>
      ) : null}
      {result.estate.length ? (
        <>
          <p className="sd-eyebrow mt-5">Existing technology</p>
          <ul className="sd-list">
            {result.estate.map((e) => (
              <li key={e.componentId}>
                <span
                  className="sd-chip"
                  data-tone={
                    e.status === "retained"
                      ? "positive"
                      : e.status === "replaced"
                        ? "caution"
                        : "critical"
                  }
                >
                  {e.status[0].toUpperCase() + e.status.slice(1)}
                </span>
                {e.name}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="sd-eyebrow mt-5">Design decisions</p>
      <ul className="sd-list">
        {doc.decisions.map((d) => (
          <li key={d.id}>
            <select
              className="sd-chip-select"
              data-tone={
                d.status === "accepted"
                  ? "positive"
                  : d.status === "rejected"
                    ? "critical"
                    : "caution"
              }
              value={d.status}
              aria-label="Decision status"
              onChange={(e) =>
                onChange({
                  ...doc,
                  decisions: doc.decisions.map((x) =>
                    x.id === d.id
                      ? { ...x, status: e.target.value as typeof d.status }
                      : x,
                  ),
                })
              }
            >
              <option value="proposed">Proposed</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
            </select>
            <span className="flex-1">{d.text}</span>
            <button
              type="button"
              className="sd-icon-btn"
              aria-label="Remove decision"
              onClick={() =>
                onChange({
                  ...doc,
                  decisions: doc.decisions.filter((x) => x.id !== d.id),
                })
              }
            >
              <X />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="sd-add-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!decision.trim()) return;
          onChange({
            ...doc,
            decisions: [
              ...doc.decisions,
              {
                id: newId(),
                status: "proposed",
                text: decision.trim().slice(0, 400),
              },
            ],
          });
          setDecision("");
        }}
      >
        <input
          className="sd-input"
          value={decision}
          placeholder="Record a decision…"
          onChange={(e) => setDecision(e.target.value)}
        />
        <Button type="submit" variant="outline" size="sm">
          Add
        </Button>
      </form>
      <p className="sd-hint mt-5">
        Select a component, flow or boundary to edit it. Drag from a
        component&apos;s edge dot to connect it.
      </p>
    </fieldset>
  );
}

function ComponentEditor({
  c,
  doc,
  onChange,
  onSelect,
  combinationId,
  techs,
  techMap,
  canEdit,
  conflict,
}: {
  c: DesignComponent;
  doc: CanvasContent;
  onChange: (next: CanvasContent) => void;
  onSelect: (s: Selection) => void;
  combinationId: string | null;
  techs: TechRef[];
  techMap: ReadonlyMap<string, TechRef>;
  canEdit: boolean;
  conflict: string | null;
}) {
  const set = (patch: Partial<DesignComponent>) =>
    onChange({
      ...doc,
      components: doc.components.map((x) =>
        x.id === c.id ? { ...x, ...patch } : x,
      ),
    });
  const setOption = (id: string, patch: Partial<DesignOption>) =>
    set({
      options: c.options.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    });
  const combo =
    doc.combinations.find((x) => x.id === combinationId) ?? doc.combinations[0];
  const picked = selectedOption(c, combo);
  const [open, setOpen] = useState<string | null>(null);
  const [req, setReq] = useState("");
  const [reqP, setReqP] = useState<(typeof priorities)[number]>("must");
  const Icon = kindMeta[c.kind].icon;
  const pick = (optionId: string) => {
    if (!combo) return;
    onChange({
      ...doc,
      combinations: doc.combinations.map((x) =>
        x.id === combo.id
          ? { ...x, picks: { ...x.picks, [c.id]: optionId } }
          : x,
      ),
    });
  };
  const others = doc.components.filter(
    (x) => x.id !== c.id && x.options.length,
  );

  return (
    <fieldset className="sd-insp" disabled={!canEdit}>
      <div className="sd-insp-head">
        <span className="sd-node-icon sd-node-icon-lg">
          <Icon aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <select
            className="sd-kind"
            value={c.kind}
            aria-label="Component type"
            onChange={(e) =>
              set({ kind: e.target.value as DesignComponent["kind"] })
            }
          >
            {componentKinds.map((k) => (
              <option key={k} value={k}>
                {kindMeta[k].label}
              </option>
            ))}
          </select>
          <input
            className="sd-title-input"
            value={c.label}
            maxLength={120}
            aria-label="Component name"
            onChange={(e) => set({ label: e.target.value || "Component" })}
          />
        </div>
      </div>
      <Field label="Appears in">
        <select
          className="sd-input"
          value={c.layer}
          onChange={(e) => set({ layer: e.target.value as Layer })}
        >
          {Object.entries(layerLabel).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Field>
      <BadgeField c={c} set={set} />
      <Field label="Colour">
        <span className="sd-swatches">
          <button
            type="button"
            aria-label="No colour"
            title="No colour"
            aria-pressed={!c.color}
            className="sd-swatch-none"
            onClick={() => set({ color: null })}
          />
          {Object.entries(zoneColors).map(([k, v]) => (
            <button
              key={k}
              type="button"
              aria-label={k}
              title={k}
              aria-pressed={c.color === k}
              style={{ background: v }}
              onClick={() => set({ color: k })}
            />
          ))}
        </span>
      </Field>
      <Field label="Width">
        <span className="sd-width-row">
          <input
            type="range"
            min={120}
            max={480}
            step={4}
            value={c.width ?? 184}
            aria-label="Width"
            onChange={(e) => set({ width: Number(e.target.value) })}
          />
          <button
            type="button"
            className="sd-link"
            disabled={c.width == null}
            onClick={() => set({ width: null })}
          >
            Standard
          </button>
        </span>
      </Field>
      <Field label="Purpose">
        <textarea
          className="sd-input sd-area"
          rows={2}
          maxLength={4000}
          value={c.purpose}
          placeholder="What this component does and why it exists"
          onChange={(e) => set({ purpose: e.target.value })}
        />
      </Field>

      <p className="sd-eyebrow mt-4">Requirements</p>
      <ul className="sd-list">
        {c.requirements.map((r) => (
          <li key={r.id}>
            <span className="sd-prio" data-p={r.priority}>
              {r.priority.toUpperCase()}
            </span>
            <span className="flex-1">{r.text}</span>
            <button
              type="button"
              className="sd-icon-btn"
              aria-label="Remove requirement"
              onClick={() =>
                set({
                  requirements: c.requirements.filter((x) => x.id !== r.id),
                })
              }
            >
              <X />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="sd-add-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!req.trim()) return;
          set({
            requirements: [
              ...c.requirements,
              { id: newId(), priority: reqP, text: req.trim().slice(0, 400) },
            ],
          });
          setReq("");
        }}
      >
        <select
          className="sd-input w-[88px]"
          value={reqP}
          aria-label="Priority"
          onChange={(e) => setReqP(e.target.value as typeof reqP)}
        >
          {priorities.map((p) => (
            <option key={p} value={p}>
              {p[0].toUpperCase() + p.slice(1)}
            </option>
          ))}
        </select>
        <input
          className="sd-input"
          value={req}
          placeholder="Add a requirement…"
          onChange={(e) => setReq(e.target.value)}
        />
      </form>

      <p className="sd-eyebrow mt-4">In place today</p>
      {c.current ? (
        <div className="sd-today">
          <div className="sd-grid2">
            <Field label="Product">
              <input
                className="sd-input"
                value={c.current.name}
                onChange={(e) =>
                  set({
                    current: {
                      ...c.current!,
                      name: e.target.value || "Current",
                    },
                  })
                }
              />
            </Field>
            <Field label="Vendor">
              <input
                className="sd-input"
                value={c.current.vendor}
                onChange={(e) =>
                  set({ current: { ...c.current!, vendor: e.target.value } })
                }
              />
            </Field>
            <Field label="Annual cost">
              <NumberInput
                value={c.current.annualCost}
                onChange={(v) =>
                  set({ current: { ...c.current!, annualCost: v } })
                }
              />
            </Field>
            <Field label="Ops FTE">
              <NumberInput
                step={0.1}
                value={c.current.opsFte}
                onChange={(v) => set({ current: { ...c.current!, opsFte: v } })}
              />
            </Field>
          </div>
          <button
            type="button"
            className="sd-link"
            onClick={() => set({ current: null })}
          >
            Nothing in place today
          </button>
        </div>
      ) : (
        <TechPicker
          techs={techs}
          label="Add what runs here today"
          onPick={(t, name) =>
            set({
              current: {
                name: t?.title ?? name,
                vendor: t?.vendor ?? "",
                technologyId: t?.id ?? null,
                annualCost: t?.annualCost ?? null,
                opsFte: t?.opsFte ?? null,
              },
            })
          }
        />
      )}

      <p className="sd-eyebrow mt-4">
        Solution options
        {combo ? (
          <span className="sd-eyebrow-note">Choice for {combo.name}</span>
        ) : null}
      </p>
      {conflict ? <p className="sd-conflict">{conflict}</p> : null}
      {c.options.map((raw) => {
        const o = effectiveOption(raw, techMap);
        const on = picked?.id === raw.id;
        return (
          <div key={raw.id} className="sd-opt" data-on={on || undefined}>
            <div className="sd-opt-r1">
              <button
                type="button"
                className="sd-radio"
                aria-pressed={on}
                aria-label={`Use ${o.name} in ${combo?.name ?? "this combination"}`}
                onClick={() => pick(raw.id)}
              />
              <Avatar name={o.vendor || o.name} size={24} />
              <button
                type="button"
                className="sd-opt-name"
                onClick={() => setOpen(open === raw.id ? null : raw.id)}
                aria-expanded={open === raw.id}
              >
                <b>{o.name}</b>
                <small>
                  {o.keepsCurrent ? "Keep what is in place" : o.vendor || "—"}
                  {o.technology ? ` · ${o.technology.lifecycleLabel}` : ""}
                </small>
              </button>
              {o.technology ? (
                <a
                  className="sd-chip"
                  href={`/technology?search=${encodeURIComponent(o.technology.title)}`}
                  title="Open the Technology record"
                >
                  <Link2 className="size-3" />
                  Technology
                </a>
              ) : o.keepsCurrent ? (
                <span className="sd-chip" data-tone="positive">
                  Retained
                </span>
              ) : (
                <span className="sd-chip" data-tone="caution">
                  New candidate
                </span>
              )}
              <ChevronDown
                className="sd-chev"
                data-open={open === raw.id || undefined}
                aria-hidden="true"
              />
            </div>
            {!o.keepsCurrent ? (
              <div className="sd-opt-r2 tabular">
                <div>
                  Annual<b>{money(o.annualCost)}</b>
                </div>
                <div>
                  One-time
                  <b>
                    {money(
                      (o.oneTimeCost ?? 0) + (o.servicesCost ?? 0) || null,
                    )}
                  </b>
                </div>
                <div>
                  Deploy
                  <b>
                    {o.deployHours != null
                      ? `${o.deployHours.toLocaleString()} h`
                      : o.effortWeeks != null
                        ? `${o.effortWeeks} wks`
                        : "—"}
                  </b>
                </div>
                <div>
                  Run<b>{o.opsFte == null ? "—" : `${o.opsFte} FTE`}</b>
                </div>
              </div>
            ) : null}
            {open === raw.id ? (
              <div className="sd-opt-edit">
                <div className="sd-grid2">
                  <Field label="Product">
                    <input
                      className="sd-input"
                      value={raw.name}
                      onChange={(e) =>
                        setOption(raw.id, { name: e.target.value || "Option" })
                      }
                    />
                  </Field>
                  <Field label="Vendor">
                    <input
                      className="sd-input"
                      value={raw.vendor}
                      onChange={(e) =>
                        setOption(raw.id, { vendor: e.target.value })
                      }
                    />
                  </Field>
                </div>
                <OptionCosts
                  raw={raw}
                  o={o}
                  rate={doc.hourlyRate}
                  set={(patch) => setOption(raw.id, patch)}
                />
                {o.inherited.length ? (
                  <p className="sd-hint">
                    Blank figures use the linked Technology record&apos;s
                    estimates.
                  </p>
                ) : null}
                <Field label="Technology record">
                  <select
                    className="sd-input"
                    value={raw.technologyId ?? ""}
                    onChange={(e) =>
                      setOption(raw.id, {
                        technologyId: e.target.value || null,
                      })
                    }
                  >
                    <option value="">Not in the inventory</option>
                    {techs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                        {t.vendor ? ` — ${t.vendor}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Only works with">
                  <select
                    className="sd-input"
                    value={
                      raw.requires
                        ? `${raw.requires.componentId}|${raw.requires.optionId}`
                        : ""
                    }
                    onChange={(e) => {
                      const [componentId, optionId] = e.target.value.split("|");
                      setOption(raw.id, {
                        requires: componentId
                          ? { componentId, optionId }
                          : null,
                      });
                    }}
                  >
                    <option value="">No dependency</option>
                    {others.flatMap((x) =>
                      x.options.map((y) => (
                        <option
                          key={`${x.id}|${y.id}`}
                          value={`${x.id}|${y.id}`}
                        >
                          {x.label}: {y.name}
                        </option>
                      )),
                    )}
                  </select>
                </Field>
                <label className="sd-check">
                  <input
                    type="checkbox"
                    checked={raw.keepsCurrent}
                    onChange={(e) =>
                      setOption(raw.id, { keepsCurrent: e.target.checked })
                    }
                  />
                  Keeps what is in place today (no new spend)
                </label>
                <Field label="Notes and evaluation">
                  <textarea
                    className="sd-input sd-area"
                    rows={3}
                    maxLength={2000}
                    value={raw.notes}
                    onChange={(e) =>
                      setOption(raw.id, { notes: e.target.value })
                    }
                  />
                </Field>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-critical"
                  onClick={() =>
                    set({ options: c.options.filter((x) => x.id !== raw.id) })
                  }
                >
                  <Trash2 />
                  Remove option
                </Button>
              </div>
            ) : o.notes ? (
              <p className="sd-opt-note">{o.notes}</p>
            ) : null}
          </div>
        );
      })}
      <TechPicker
        techs={techs}
        label="Add option from Technology or a new product"
        onPick={(t, name) => {
          const option = optionSchema.parse({
            id: newId(),
            name: t?.title ?? name,
            vendor: t?.vendor ?? "",
            technologyId: t?.id ?? null,
          });
          set({ options: [...c.options, option] });
          setOpen(option.id);
        }}
      />

      <Field label="Design considerations">
        <textarea
          className="sd-input sd-area mt-1"
          rows={3}
          maxLength={8000}
          value={c.considerations}
          placeholder="Sizing, constraints, risks, open questions…"
          onChange={(e) => set({ considerations: e.target.value })}
        />
      </Field>
      <Button
        variant="ghost"
        size="sm"
        className="mt-2 text-critical"
        onClick={() => {
          onChange({
            ...doc,
            components: doc.components.filter((x) => x.id !== c.id),
            flows: doc.flows.filter((f) => f.from !== c.id && f.to !== c.id),
          });
          onSelect(null);
        }}
      >
        <Trash2 /> Delete component
      </Button>
    </fieldset>
  );
}

function TechPicker({
  techs,
  label,
  onPick,
}: {
  techs: TechRef[];
  label: string;
  onPick: (tech: TechRef | null, name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    return techs
      .filter((t) => !s || `${t.title} ${t.vendor}`.toLowerCase().includes(s))
      .slice(0, 6);
  }, [q, techs]);
  if (!open)
    return (
      <button type="button" className="sd-add" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" aria-hidden="true" />
        {label}
      </button>
    );
  const done = () => {
    setOpen(false);
    setQ("");
  };
  return (
    <div className="sd-lookup">
      <input
        autoFocus
        className="sd-input"
        value={q}
        placeholder="Search Technology or type a new product…"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") done();
          if (e.key === "Enter" && q.trim()) {
            e.preventDefault();
            onPick(
              hits[0] && hits[0].title.toLowerCase() === q.trim().toLowerCase()
                ? hits[0]
                : null,
              q.trim(),
            );
            done();
          }
        }}
      />
      <ul>
        {hits.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => {
                onPick(t, t.title);
                done();
              }}
            >
              <Avatar name={t.vendor || t.title} />
              <span className="truncate">{t.title}</span>
              <small>{t.lifecycleLabel} · in Technology</small>
            </button>
          </li>
        ))}
        {q.trim() ? (
          <li>
            <button
              type="button"
              onClick={() => {
                onPick(null, q.trim());
                done();
              }}
            >
              <Avatar name={q} />
              <span className="truncate">
                Add “{q.trim()}” as a new candidate
              </span>
              <small>not in inventory</small>
            </button>
          </li>
        ) : null}
      </ul>
      <button type="button" className="sd-link" onClick={done}>
        Cancel
      </button>
    </div>
  );
}

const yearly = (h: number) =>
  `${h < 0 ? "Saves" : "Adds"} ${Math.abs(h).toLocaleString()} h`;

/** An option's figures grouped as what you buy, implement and run. */
function OptionCosts({
  raw,
  o,
  rate,
  set,
}: {
  raw: DesignOption;
  o: ReturnType<typeof effectiveOption>;
  rate: number;
  set: (patch: Partial<DesignOption>) => void;
}) {
  const perMonth = raw.hoursPerMonth ?? 0;
  const [dir, setDir] = useState<"save" | "add">(perMonth > 0 ? "add" : "save");
  const setHours = (v: number | null, d = dir) =>
    set({
      hoursPerMonth:
        v == null ? null : d === "save" ? -Math.abs(v) : Math.abs(v),
    });
  const deployValue = (raw.deployHours ?? 0) * rate;
  const run = 36 * perMonth * rate;
  const parts: [string, number, string][] = [
    [
      "Licence & 3 years",
      (o.oneTimeCost ?? 0) + 3 * (o.annualCost ?? 0),
      "var(--sd-buy)",
    ],
    ["Implementation", raw.servicesCost ?? 0, "var(--sd-implement)"],
    ["Team deploy hours", deployValue, "var(--sd-deploy)"],
  ];
  if (run > 0) parts.push(["Added run hours", run, "var(--critical)"]);
  const total = parts.reduce((s, p) => s + p[1], 0);
  return (
    <>
      <section className="sd-cost-grp">
        <h5>
          <i style={{ background: "var(--sd-buy)" }} />
          Buy
          <em>
            {money(o.oneTimeCost ?? 0)} + {money(o.annualCost ?? 0)}/yr
          </em>
        </h5>
        <div className="sd-grid2">
          <Field label="Licence / one-time">
            <NumberInput
              value={raw.oneTimeCost}
              placeholder={
                o.inherited.includes("oneTimeCost") ? money(o.oneTimeCost) : ""
              }
              onChange={(v) => set({ oneTimeCost: v })}
            />
          </Field>
          <Field label="Annual recurring">
            <NumberInput
              value={raw.annualCost}
              placeholder={
                o.inherited.includes("annualCost") ? money(o.annualCost) : ""
              }
              onChange={(v) => set({ annualCost: v })}
            />
          </Field>
        </div>
      </section>
      <section className="sd-cost-grp">
        <h5>
          <i style={{ background: "var(--sd-implement)" }} />
          Implement
          <em>
            {money((raw.servicesCost ?? 0) + deployValue)}
            {raw.deployHours ? ` · ${raw.deployHours.toLocaleString()} h` : ""}
          </em>
        </h5>
        <div className="sd-grid2">
          <Field label="Implementation cost">
            <NumberInput
              value={raw.servicesCost}
              onChange={(v) => set({ servicesCost: v })}
            />
          </Field>
          <Field label="Deployment hours">
            <NumberInput
              value={raw.deployHours}
              onChange={(v) => set({ deployHours: v })}
            />
          </Field>
        </div>
        <p className="sd-hint">
          Implementation cost is partner or professional services.{" "}
          {raw.deployHours
            ? `Deployment hours ≈ ${money(deployValue)} of your team's time at $${rate}/h.`
            : "Deployment hours are your own team's time."}
        </p>
        <div className="sd-grid2">
          <Field label="Delivery time (weeks)">
            <NumberInput
              value={raw.effortWeeks}
              onChange={(v) => set({ effortWeeks: v })}
            />
          </Field>
          <Field label="Custom integrations">
            <NumberInput
              value={raw.integrations}
              onChange={(v) =>
                set({ integrations: v == null ? null : Math.round(v) })
              }
            />
          </Field>
        </div>
      </section>
      <section className="sd-cost-grp">
        <h5>
          <i style={{ background: "var(--positive)" }} />
          Run
          <em>{perMonth ? `${yearly(perMonth * 12)}/yr` : "No change"}</em>
        </h5>
        <span className="sd-field-label">
          Ongoing hours compared with today
        </span>
        <div className="sd-hours-row">
          <span
            className="sd-seg"
            role="group"
            aria-label="Saves or adds hours"
          >
            {(["save", "add"] as const).map((d) => (
              <button
                key={d}
                type="button"
                data-dir={d}
                aria-pressed={dir === d}
                onClick={() => {
                  setDir(d);
                  if (raw.hoursPerMonth != null)
                    setHours(Math.abs(raw.hoursPerMonth), d);
                }}
              >
                {d === "save" ? "Saves" : "Adds"}
              </button>
            ))}
          </span>
          <NumberInput
            value={
              raw.hoursPerMonth == null ? null : Math.abs(raw.hoursPerMonth)
            }
            placeholder="0"
            onChange={(v) => setHours(v)}
          />
          <span className="sd-unit">h / month</span>
        </div>
        <p className="sd-hint">
          {perMonth
            ? `${perMonth < 0 ? "Frees" : "Uses"} ${Math.abs(perMonth * 12).toLocaleString()} h a year ≈ ${money(Math.abs(perMonth * 12 * rate))} · ${(Math.abs(perMonth * 12) / 1800).toFixed(2)} FTE`
            : "Same effort as today."}
        </p>
        <div className="sd-grid2">
          <Field label="Ops FTE to run">
            <NumberInput
              step={0.1}
              value={raw.opsFte}
              placeholder={
                o.inherited.includes("opsFte") ? String(o.opsFte) : ""
              }
              onChange={(v) => set({ opsFte: v })}
            />
          </Field>
        </div>
      </section>
      {total > 0 ? (
        <div className="sd-cost-bar">
          <span>Three-year cost of this option</span>
          <div>
            {parts.map(([label, v, c]) => (
              <i
                key={label}
                style={{ width: `${(v / total) * 100}%`, background: c }}
              />
            ))}
          </div>
          <p>
            {parts
              .filter((p) => p[1] > 0)
              .map(([label, v, c]) => (
                <span key={label} style={{ "--c": c } as React.CSSProperties}>
                  {label} {money(v)}
                </span>
              ))}
            {run < 0 ? (
              <span style={{ "--c": "var(--positive)" } as React.CSSProperties}>
                Hours saved −{money(-run)}
              </span>
            ) : null}
          </p>
        </div>
      ) : null}
    </>
  );
}
