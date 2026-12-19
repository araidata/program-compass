"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  applyProposal,
  proposalSize,
  type CanvasContent,
  type DesignProposal,
} from "@/lib/domain/solution-design";
import { call } from "./model";

type Finding = { severity: "high" | "medium" | "low"; text: string };
type Answer = {
  reply: string;
  findings: Finding[];
  proposal: DesignProposal | null;
};
type Turn =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      answer: Answer;
      state: "pending" | "applied" | "discarded" | "none";
    };

const starters = [
  "Review this design for gaps against its requirements",
  "Challenge the assumptions behind the most expensive combination",
  "What integration and deployment risks do you see?",
  "Propose a lower-cost alternative combination",
];

function Reply({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter(Boolean);
        return lines.every((l) => /^\s*[-•*] /.test(l)) ? (
          <ul key={i}>
            {lines.map((l, j) => (
              <li key={j}>{l.replace(/^\s*[-•*] /, "")}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b}</p>
        );
      })}
    </>
  );
}

export function DesignCopilot({
  pageId,
  doc,
  combinationId,
  selectedId,
  aiError,
  canEdit,
  onPreview,
  onApply,
}: {
  pageId: string;
  doc: CanvasContent;
  combinationId: string | null;
  selectedId: string | null;
  aiError: string | null;
  canEdit: boolean;
  onPreview: (next: CanvasContent | null) => void;
  onApply: (next: CanvasContent) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [turns, busy]);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setError(null);
    setBusy(true);
    const history = turns.map((t) =>
      t.role === "user"
        ? { role: "user" as const, text: t.text }
        : { role: "assistant" as const, text: t.answer.reply },
    );
    setTurns((ts) => [
      ...ts.map((t) =>
        t.role === "assistant" && t.state === "pending"
          ? { ...t, state: "discarded" as const }
          : t,
      ),
      { role: "user", text: question },
    ]);
    onPreview(null);
    setQ("");
    try {
      const answer = await call<Answer>(
        `/api/designs/pages/${pageId}/copilot`,
        {
          method: "POST",
          json: {
            question,
            history: history.slice(-12),
            combinationId,
            selectedComponentId: selectedId,
          },
        },
      );
      const has = answer.proposal && proposalSize(answer.proposal) > 0;
      setTurns((ts) => [
        ...ts,
        { role: "assistant", answer, state: has ? "pending" : "none" },
      ]);
      if (has) {
        try {
          onPreview(applyProposal(doc, answer.proposal!));
        } catch {
          setError("The suggested changes could not be previewed.");
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const resolve = (index: number, apply: boolean) => {
    const t = turns[index];
    if (t.role !== "assistant" || !t.answer.proposal) return;
    if (apply) {
      try {
        onApply(applyProposal(doc, t.answer.proposal));
      } catch {
        setError("These changes no longer fit the design. Ask again.");
        return;
      }
    }
    onPreview(null);
    setTurns((ts) =>
      ts.map((x, i) =>
        i === index && x.role === "assistant"
          ? { ...x, state: apply ? "applied" : "discarded" }
          : x,
      ),
    );
  };

  return (
    <div className="sd-copilot">
      <div className="sd-chat" aria-live="polite">
        {turns.length === 0 ? (
          <div className="sd-msg-ai">
            <p className="sd-who">
              <Sparkles aria-hidden="true" />
              Design copilot
            </p>
            <p>
              I read the whole canvas: components, requirements, every option
              and its Technology record, the combinations and their costs, and
              this section&apos;s notes. I only change the canvas when you apply
              a proposal.
            </p>
            {aiError ? <p className="sd-conflict">{aiError}</p> : null}
            <div className="sd-starters">
              {starters.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={!!aiError || !canEdit}
                  onClick={() => void ask(s)}
                >
                  <Sparkles aria-hidden="true" />
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {turns.map((t, i) =>
          t.role === "user" ? (
            <p key={i} className="sd-msg-me">
              {t.text}
            </p>
          ) : (
            <div key={i} className="sd-msg-ai">
              <p className="sd-who">
                <Sparkles aria-hidden="true" />
                Design copilot
              </p>
              <Reply text={t.answer.reply} />
              {t.answer.findings.length ? (
                <ul className="sd-findings">
                  {t.answer.findings.map((f, j) => (
                    <li key={j}>
                      <span className="sd-sev" data-s={f.severity}>
                        {f.severity}
                      </span>
                      {f.text}
                    </li>
                  ))}
                </ul>
              ) : null}
              {t.answer.proposal && t.state !== "none" ? (
                <div className="sd-proposal" data-state={t.state}>
                  <p className="sd-who">
                    <Sparkles aria-hidden="true" />
                    Proposed changes
                  </p>
                  {t.answer.proposal.summary ? (
                    <p>{t.answer.proposal.summary}</p>
                  ) : null}
                  <ul>
                    {t.answer.proposal.addComponents.map((c) => (
                      <li key={c.id}>
                        <b>+</b> Component · {c.label}
                      </li>
                    ))}
                    {t.answer.proposal.addFlows.map((f, j) => (
                      <li key={`f${j}`}>
                        <b>+</b> Flow · {f.label || `${f.from} → ${f.to}`}
                      </li>
                    ))}
                    {t.answer.proposal.addOptions.map((o, j) => (
                      <li key={`o${j}`}>
                        <b>+</b> Option · {o.name}
                      </li>
                    ))}
                    {t.answer.proposal.addRequirements.map((r, j) => (
                      <li key={`r${j}`}>
                        <b>+</b> Requirement · {r.text}
                      </li>
                    ))}
                    {t.answer.proposal.newCombination ? (
                      <li>
                        <b>+</b> Combination ·{" "}
                        {t.answer.proposal.newCombination.name}
                      </li>
                    ) : null}
                  </ul>
                  {t.state === "pending" ? (
                    <div className="sd-row-actions">
                      <Button
                        size="sm"
                        onClick={() => resolve(i, true)}
                        disabled={!canEdit}
                      >
                        Apply to canvas
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => resolve(i, false)}
                      >
                        Discard
                      </Button>
                    </div>
                  ) : (
                    <p className="sd-hint">
                      {t.state === "applied"
                        ? "Applied. Undo with Ctrl+Z."
                        : "Discarded."}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ),
        )}
        {busy ? (
          <p className="sd-thinking" role="status">
            <span />
            <span />
            <span />
            Reviewing the design…
          </p>
        ) : null}
        {error ? <p className="sd-conflict">{error}</p> : null}
        <div ref={end} />
      </div>
      <form
        className="sd-compose"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <textarea
          value={q}
          rows={2}
          maxLength={2000}
          disabled={!!aiError || !canEdit}
          placeholder="Ask about this design…"
          aria-label="Ask the design copilot"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask(q);
            }
          }}
        />
        <Button
          type="submit"
          size="icon-sm"
          aria-label="Send"
          disabled={busy || !q.trim()}
        >
          <ArrowUp />
        </Button>
      </form>
    </div>
  );
}
