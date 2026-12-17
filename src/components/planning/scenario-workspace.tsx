"use client";
import { strategicInvestment } from "@/lib/domain/strategic-investment";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { notify } from "@/components/ui/toast";
import { useUrlFilters } from "@/components/use-url-filters";
import { downloadCsv } from "@/lib/domain/csv";
import { scenarioReport, type FinanceData } from "@/lib/domain/finance";
import type { PlanningData } from "@/lib/domain/planning";
import { planObjectives } from "@/lib/domain/scenario-outcome";
import type { WorkforceData } from "@/lib/domain/workforce";
import { financeFields } from "./finance-fields";
import { useHistorical } from "./historical-provider";
import { useMethods } from "./method-provider";
import { RecordEditor } from "./record-editor";
import { ScenarioCompare } from "./scenario-compare";
import { editorTab, ScenarioEditor } from "./scenario-editor";
import { ScenarioList } from "./scenario-list";
import { useOutcomes } from "./scenario-outcomes";
import { Dialog, type ScenarioAction } from "./scenario-parts";
import { send, useScenarioStore } from "./scenario-store";
import {
  chosenIn,
  chosenObjectives,
  priorityNames,
  readScenario,
  statusOf,
  statusShort,
  yearsText,
  type ScenarioView,
} from "./scenario-view";

type Asking = { kind: "rename" | "delete" | "advanced"; view: ScenarioView };

export function ScenarioWorkspace({
  initial,
  planning,
  workforce,
  canEdit,
}: {
  initial: FinanceData;
  planning: PlanningData;
  workforce: WorkforceData;
  canEdit: boolean;
}) {
  const historical = useHistorical();
  const editable = canEdit && !historical;
  const { store, data, saving, error, conflict } = useScenarioStore(
    initial,
    editable,
  );
  const methods = useMethods();
  const router = useRouter();
  const { params, setFilters } = useUrlFilters();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Asking | null>(null);

  const views = useMemo(
    () =>
      data.rows
        .filter((r) => r.kind === "scenario")
        .map((r) => readScenario(data, r))
        .sort((a, b) => b.row.revision.localeCompare(a.row.revision)),
    [data],
  );
  const comparing = params.get("view") === "compare";
  const compared = (params.get("compare") ?? "")
    .split(",")
    .map((id) => views.find((v) => v.id === id))
    .filter((v) => v !== undefined);
  const open = comparing
    ? undefined
    : views.find((v) => v.id === params.get("scenario"));
  const { fiscalStartMonth } = methods.values;
  const objectives = useMemo(
    () => planObjectives(planning, fiscalStartMonth),
    [planning, fiscalStartMonth],
  );
  const outcomes = useOutcomes(
    data,
    planning,
    workforce,
    (open
      ? [open]
      : comparing
        ? compared
        : views.filter((v) => showArchived || !v.archived)
    ).map((v) => v.id),
    historical ? historical.dataset : undefined,
  );
  const comparable = views.filter((v) => !v.archived && v.ids.size);

  const openScenario = (id: string) =>
    setFilters({ scenario: id, view: "", compare: "", step: "" });
  const home = () =>
    setFilters({ scenario: "", view: "", compare: "", step: "" });
  const compare = (ids: string[]) =>
    setFilters({
      scenario: "",
      view: "compare",
      compare: ids.join(","),
      step: "",
    });
  const unpick = (id: string) =>
    setPicked((p) => new Set([...p].filter((x) => x !== id)));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      notify({
        type: "error",
        title: e instanceof Error ? e.message : "The change could not be saved",
      });
    } finally {
      setBusy(false);
    }
  }
  /** Read after pending edits are saved, so its revision is the newest. */
  const current = (id: string) =>
    store.get().data.rows.find((r) => r.kind === "scenario" && r.id === id)!;
  const create = (body: Record<string, unknown>) =>
    store.run(() => send("/api/finance/scenarios", "POST", body));
  const change = (id: string, values: Record<string, boolean>) =>
    store.run(() =>
      send(`/api/finance/${id}`, "PATCH", {
        kind: "scenario",
        revision: current(id).revision,
        values: { ...current(id).values, ...values },
      }),
    );
  function createNew() {
    const names = new Set(views.map((v) => v.title));
    let n = views.length + 1;
    while (names.has(`Scenario ${n}`)) n++;
    void run(async () => {
      const made = await create({
        title: `Scenario ${n}`,
        startingPoint: "Custom Selection",
        startYear: methods.values.planStartYear,
        horizonYears: 3,
        sourceId: null,
        planningBoundary: { kind: "enterprise" },
      });
      openScenario(made.id);
    });
  }
  function act(action: ScenarioAction, view: ScenarioView) {
    switch (action) {
      case "rename":
      case "delete":
        return setAsking({ kind: action, view });
      case "export":
        return exportScenario(view);
      case "advanced":
        return void run(async () => {
          await store.run(async () => undefined);
          setAsking({
            kind: "advanced",
            view: readScenario(store.get().data, current(view.id)),
          });
        });
      case "duplicate":
        return void run(async () => {
          const made = await create({
            title: `${view.title.slice(0, 145)} copy`,
            startingPoint: "Duplicate Existing Scenario",
            startYear: view.year,
            sourceId: view.id,
          });
          openScenario(made.id);
          notify({
            type: "success",
            title: "Copied. You're editing the copy.",
          });
        });
      case "default":
        return void run(async () => {
          await change(view.id, { isDefault: true });
          notify({
            type: "success",
            title: `${view.title} is now the default`,
          });
        });
      case "archive":
        return void run(async () => {
          await change(
            view.id,
            view.archived
              ? { active: true }
              : { active: false, isDefault: false },
          );
          unpick(view.id);
          if (!view.archived) home();
          notify({
            type: "success",
            title: view.archived ? "Restored" : "Archived",
          });
        });
      case "snapshot":
        return void run(async () => {
          const day = new Date().toISOString().slice(0, 10);
          const made = await store.run(() =>
            send("/api/cycles", "POST", {
              name: `${view.title} · ${day}`.slice(0, 150),
              notes: `Scenario ${view.id}; frozen financial and planned outcome results.`,
            }),
          );
          const url = new URL(window.location.href);
          url.searchParams.set("cycle", made.id);
          router.push(url.pathname + url.search);
        });
    }
  }
  function remove(view: ScenarioView) {
    setAsking(null);
    void run(async () => {
      await store.run(() =>
        send(`/api/finance/${view.id}`, "DELETE", {
          kind: "scenario",
          revision: current(view.id).revision,
        }),
      );
      unpick(view.id);
      home();
    });
  }
  function exportScenario(view: ScenarioView) {
    const { outcome } = outcomes.get(view.id);
    let annual: (string | number | null)[][] = [];
    try {
      const report = historical
        ? historical.dataset?.scenarioResults?.[view.id]
        : scenarioReport(data, planning, workforce, [], view.row);
      if (report) {
        const investment = strategicInvestment(report, planning);
        annual = investment.annual.map((a) => [
          a.year,
          a.oneTime,
          a.recurring,
          a.total,
        ]);
        annual.push(
          [
            "Total three-year investment",
            investment.oneTimeTotal,
            investment.recurringTotal,
            investment.threeYearTotal,
          ],
          [
            "Annual recurring commitment at plan completion (year three)",
            null,
            investment.annualRecurringCommitment,
            null,
          ],
        );
      }
    } catch {
      // The objectives still export when costs cannot be reconciled.
    }
    downloadCsv(`scenario-${view.id}.csv`, [
      ["Scenario", view.title, yearsText(view.years), view.currency],
      [],
      ["Objective", "Priority", "Due", "Result", "Initiatives", "Hours"],
      ...chosenObjectives(view, objectives).map((o) => {
        const status = statusOf(view, o, outcome);
        const work = chosenIn(view, o);
        return [
          o.title,
          priorityNames[o.priority] ?? "",
          o.period ?? "",
          status ? statusShort(status, o) : "",
          work.length,
          work.reduce((n, i) => n + i.hours, 0),
        ];
      }),
      [],
      [
        "Fiscal year",
        "One-time investment",
        "Recurring investment",
        "Strategic Investment",
      ],
      ...annual,
    ]);
  }

  return (
    <div className={`scn ${historical ? "frozen" : ""}`}>
      {open ? (
        <ScenarioEditor
          key={open.id}
          view={open}
          objectives={objectives}
          data={data}
          planning={planning}
          workforce={workforce}
          outcomes={outcomes}
          editable={editable && !busy}
          edit={(edit) => store.edit(open.id, edit)}
          tab={editorTab(params.get("view"))}
          planStartYear={methods.values.planStartYear}
          saveState={{ saving: saving || busy, error, conflict }}
          canCompare={comparable.length > 1}
          onTab={(view) => setFilters({ view })}
          onBack={home}
          onCompare={() => compare(comparable.map((v) => v.id))}
          onAction={(action) => act(action, open)}
          onRetry={() => void store.flush()}
        />
      ) : comparing && compared.length > 1 ? (
        <ScenarioCompare
          views={compared}
          objectives={objectives}
          outcomes={outcomes}
          workforce={workforce}
          onOpen={openScenario}
          onBack={home}
        />
      ) : (
        <ScenarioList
          views={views}
          objectives={objectives}
          outcomes={outcomes}
          editable={editable}
          busy={busy}
          error={error}
          picked={picked}
          showArchived={showArchived}
          onPick={(id, on) => {
            const next = new Set(picked);
            if (on) next.add(id);
            else next.delete(id);
            setPicked(next);
          }}
          onShowArchived={setShowArchived}
          onNew={createNew}
          onOpen={openScenario}
          onCompare={() => compare([...picked])}
          onAction={act}
        />
      )}
      {asking?.kind === "rename" && (
        <RenameDialog
          title={asking.view.title}
          onClose={() => setAsking(null)}
          onRename={(title) => {
            store.edit(asking.view.id, { values: { title } });
            setAsking(null);
          }}
        />
      )}
      {asking?.kind === "delete" && (
        <Dialog
          title={`Delete ${asking.view.title}?`}
          onClose={() => setAsking(null)}
        >
          <p>
            This can&apos;t be undone. Your objectives and initiatives
            aren&apos;t affected.
          </p>
          <div className="end">
            <button
              type="button"
              className="btn"
              onClick={() => setAsking(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn p"
              onClick={() => remove(asking.view)}
            >
              Delete
            </button>
          </div>
        </Dialog>
      )}
      {asking?.kind === "advanced" && (
        <RecordEditor
          draft={{
            kind: "scenario",
            id: asking.view.id,
            revision: asking.view.row.revision,
            values: asking.view.row.values,
          }}
          fields={financeFields("scenario", data, planning, workforce)}
          title="Advanced scenario settings"
          endpoint="/api/finance"
          deletable={false}
          onClose={() => setAsking(null)}
          onSaved={() => {
            setAsking(null);
            void run(() => store.reload());
          }}
        />
      )}
    </div>
  );
}

function RenameDialog({
  title,
  onClose,
  onRename,
}: {
  title: string;
  onClose: () => void;
  onRename: (title: string) => void;
}) {
  const [name, setName] = useState(title);
  return (
    <Dialog title="Rename scenario" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onRename(name.trim());
        }}
      >
        <input
          className="f mb-4 w-full"
          aria-label="Name"
          maxLength={150}
          value={name}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="end">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn p" disabled={!name.trim()}>
            Rename
          </button>
        </div>
      </form>
    </Dialog>
  );
}
