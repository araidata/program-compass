"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/ui/toast";
import type {
  CanvasContent,
  DocContent,
  TechRef,
} from "@/lib/domain/solution-design";
import type { DesignPageView, DesignTree } from "@/lib/server/solution-design";
import {
  bookSections,
  defaultPick,
  pickEverywhere,
  startingPicks,
  versionNames,
  type BookPage,
  type BookPicks,
  type BookSection,
} from "./book-versions";
import { printBook, type BookPaper } from "./design-book";
import { Shell } from "./design-compare";
import { markings, PAPER_LABEL, type Marking } from "./design-export";
import { call } from "./model";
import { useExportOptions } from "./preferences";

type Props = {
  onOpenChange: (open: boolean) => void;
  notebook: DesignTree[number];
  techs: ReadonlyMap<string, TechRef>;
};

/** Chooses pages and diagram versions, then prints the notebook as one book. */
export function BookDialog({ open, ...props }: Props & { open: boolean }) {
  return (
    <Shell
      open={open}
      onOpenChange={props.onOpenChange}
      title="Print notebook as a book"
      description={`${props.notebook.title}: cover, contents and numbered pages. Choose "Save as PDF" in the print window for a file.`}
    >
      {open ? <BookForm key={props.notebook.id} {...props} /> : null}
    </Shell>
  );
}

function BookForm({ onOpenChange, notebook, techs }: Props) {
  const [sections, setSections] = useState<BookSection[] | null>(null);
  const [picks, setPicks] = useState<BookPicks>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const { paper: saved, setPaper, marking, setMarking } = useExportOptions();
  const paper: BookPaper = saved === "letter" ? "letter" : "tabloid";
  const job = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const contents = new Map<string, CanvasContent | DocContent>();
        const ids = notebook.sections.flatMap((s) => s.pages.map((p) => p.id));
        const next = ids.values();
        // A few at a time, so a long notebook does not flood the server.
        await Promise.all(
          Array.from({ length: 4 }, async () => {
            for (const id of next)
              contents.set(
                id,
                (await call<DesignPageView>(`/api/designs/pages/${id}`))
                  .content,
              );
          }),
        );
        if (!live) return;
        const loaded = bookSections(notebook, contents);
        setSections(loaded);
        setPicks(startingPicks(loaded));
      } catch (e) {
        if (live) setFailed((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, [notebook]);
  // Closing the dialog stops a book that is still being prepared.
  useEffect(() => () => job.current?.abort(), []);

  const names = useMemo(() => versionNames(sections ?? []), [sections]);
  if (failed)
    return (
      <p role="alert" className="text-body text-critical">
        Could not read the notebook: {failed}
      </p>
    );
  if (!sections)
    return (
      <p role="status" className="text-body text-muted-foreground">
        Reading the notebook…
      </p>
    );

  const pages = sections.flatMap((s) => s.pages);
  const count = (kind: BookPage["kind"]) =>
    pages
      .filter((p) => p.kind === kind)
      .reduce((n, p) => n + (picks[p.id]?.length ?? 0), 0);
  const diagrams = count("canvas");
  const texts = count("doc");
  const set = (list: BookPage[], on: boolean) =>
    setPicks((now) => ({
      ...now,
      ...Object.fromEntries(
        list.map((p) => [
          p.id,
          on ? (now[p.id]?.length ? now[p.id] : defaultPick(p)) : [],
        ]),
      ),
    }));
  const print = async () => {
    const control = new AbortController();
    job.current = control;
    setProgress([0, diagrams + texts]);
    try {
      await printBook(
        { title: notebook.title, marking, paper, sections, picks, techs },
        (done, total) => setProgress([done, total]),
        control.signal,
      );
    } catch (e) {
      if (!control.signal.aborted)
        notify({
          type: "error",
          title: "Could not print the book",
          description: (e as Error).message,
        });
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="sd-book">
      <fieldset disabled={!!progress}>
        {names.length ? (
          <label className="sd-book-all">
            Version for every diagram
            <select
              className="sd-input"
              value=""
              onChange={(e) => {
                const v = e.target.value;
                setPicks(
                  pickEverywhere(
                    sections,
                    picks,
                    v === "shown" || v === "all"
                      ? v
                      : { label: v.slice("name:".length) },
                  ),
                );
              }}
            >
              <option value="" disabled>
                Choose…
              </option>
              <option value="shown">As each page opens</option>
              <option value="all">All versions</option>
              <optgroup label="One version">
                {names.map((n) => (
                  <option key={n} value={`name:${n}`}>
                    {n}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        ) : null}
        <div className="sd-book-list">
          {sections.map((s) => {
            const usable = s.pages.filter((p) => defaultPick(p).length);
            const on = usable.filter((p) => picks[p.id]?.length).length;
            return (
              <section key={s.id} aria-label={s.title}>
                <Tick
                  className="sd-book-section"
                  label={s.title}
                  checked={on > 0 && on === usable.length}
                  mixed={on > 0 && on < usable.length}
                  disabled={!usable.length}
                  onChange={(v) => set(usable, v)}
                />
                {s.pages.map((p) => (
                  <div key={p.id} className="sd-book-page">
                    <Tick
                      label={p.title}
                      note={
                        p.kind === "doc"
                          ? "Document"
                          : p.versions.length
                            ? "Diagram"
                            : "Empty diagram"
                      }
                      checked={!!picks[p.id]?.length}
                      disabled={!defaultPick(p).length}
                      onChange={(v) => set([p], v)}
                    />
                    {p.versions.length > 1 && picks[p.id]?.length ? (
                      <div
                        className="sd-book-versions"
                        role="group"
                        aria-label={`Versions of ${p.title}`}
                      >
                        {p.versions.map((v) => (
                          <Tick
                            key={v.key}
                            label={v.label}
                            checked={picks[p.id].includes(v.key)}
                            onChange={(yes) =>
                              setPicks({
                                ...picks,
                                [p.id]: yes
                                  ? [...picks[p.id], v.key]
                                  : picks[p.id].filter((k) => k !== v.key),
                              })
                            }
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
        <div className="sd-book-options">
          <label>
            Paper
            <select
              className="sd-input"
              value={paper}
              onChange={(e) => setPaper(e.target.value as BookPaper)}
            >
              {(["tabloid", "letter"] as const).map((p) => (
                <option key={p} value={p}>
                  {PAPER_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Footer marking
            <select
              className="sd-input"
              value={marking}
              onChange={(e) => setMarking(e.target.value as Marking)}
            >
              {markings.map((m) => (
                <option key={m || "none"} value={m}>
                  {m || "None"}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>
      <div className="sd-book-foot">
        <span role="status">
          {progress
            ? progress[0] < progress[1]
              ? `Preparing ${progress[0] + 1} of ${progress[1]}…`
              : "Opening the print window…"
            : `${diagrams} diagram${diagrams === 1 ? "" : "s"}, ${texts} document${texts === 1 ? "" : "s"}`}
        </span>
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          disabled={!!progress || !(diagrams + texts)}
          onClick={() => void print()}
        >
          <Printer />
          Print book
        </Button>
      </div>
    </div>
  );
}

function Tick({
  label,
  note,
  checked,
  mixed = false,
  disabled,
  className = "",
  onChange,
}: {
  label: string;
  note?: string;
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  className?: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className={`sd-book-tick ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        ref={(box) => {
          if (box) box.indeterminate = mixed;
        }}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
      {note ? <small>{note}</small> : null}
    </label>
  );
}
