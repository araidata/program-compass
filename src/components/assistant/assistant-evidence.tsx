"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FileText, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, RowHeader, Td, Th, Tr } from "@/components/ui/table";
import {
  EmptyState,
  InlineNotice,
  SaveIndicator,
} from "@/components/ui/states";
import {
  asObject,
  assistantRequest,
  errorMessage,
  externalUrl,
  jsonRequest,
  type AssistantCheckpoint,
  type AssistantReference,
  type AssistantRun,
} from "./assistant-client";
import { fieldLabel, ValueSummary } from "./proposal-fields";
import { combinedUsage } from "@/lib/domain/assistant-usage";

const emptyTitles = new Map<string, string>();
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) =>
  typeof value === "string" ? value : undefined;

export function RunDetails({
  run,
  configuredModel,
  label = "Run details",
}: {
  run: AssistantRun;
  configuredModel?: string;
  label?: string;
}) {
  const checkpoints = run.checkpoints ?? [];
  const models = [
    ...new Set(
      checkpoints
        .filter((checkpoint) => checkpoint.kind === "model-step")
        .map((checkpoint) => text(asObject(checkpoint.payload).model))
        .filter(Boolean),
    ),
  ];
  const research = checkpoints.filter(
    (checkpoint) => checkpoint.kind === "research-usage",
  );
  const usage = asObject(run.usage);
  const allCalls = asObject(
    usage.allCalls ??
      combinedUsage(
        [usage, ...research.map((c) => asObject(asObject(c.payload).usage))],
        [
          ...list(usage.gatewayCostEvidence).map(asObject),
          ...research.map((c) => asObject(c.payload)),
        ],
      ),
  );
  const submission = asObject(usage.submission);
  const evidence = list(usage.gatewayCostEvidence).map(asObject);
  const chargedCost = reportedCharge(usage.chargedCost);
  const generationIds = [
    ...new Set(
      [
        usage.gatewayGenerationId,
        ...list(usage.gatewayGenerationIds),
        ...evidence.map((generation) => generation.gatewayGenerationId),
        ...checkpoints
          .filter((checkpoint) => checkpoint.kind === "model-step")
          .map(
            (checkpoint) => asObject(checkpoint.payload).gatewayGenerationId,
          ),
      ].flatMap((id) => (typeof id === "string" && id ? [id] : [])),
    ),
  ];
  return (
    <details className="pc-disclosure text-dense">
      <summary>{label}</summary>
      <div className="space-y-3 px-3 pb-3">
        <dl className="space-y-1">
          {typeof submission.inputTokens === "number" && (
            <RunFact
              label="Submission input tokens including continuations"
              value={formatNumber(submission.inputTokens)}
            />
          )}
          <RunFact
            label="All recorded calls this run"
            value={String(allCalls.modelCalls ?? "Not reported")}
          />
          <RunFact
            label="Main and research cost"
            value={
              reportedCharge(allCalls.chargedCost) ??
              `${reportedCharge(allCalls.knownCost) ?? "Not reported"} (incomplete)`
            }
          />
          <RunFact
            label="Configured model"
            value={run.model ?? configuredModel ?? "Not reported"}
          />
          <RunFact
            label="Actual model"
            value={models.length ? models.join(", ") : "Not reported"}
          />
          <RunFact
            label="Main request cost"
            value={chargedCost ?? "Not reported"}
          />
          {generationIds.length > 0 && (
            <RunFact
              label="Gateway generation"
              value={generationIds.join(", ")}
            />
          )}
        </dl>
        {!chargedCost &&
          evidence.some((generation) =>
            reportedCharge(generation.chargedCost),
          ) && (
            <div>
              <h3 className="font-medium">Reported generation charges</h3>
              <dl>
                {evidence.map((generation) => {
                  const id = text(generation.gatewayGenerationId);
                  const cost = reportedCharge(generation.chargedCost);
                  return id && cost ? (
                    <RunFact key={id} label={id} value={cost} />
                  ) : null;
                })}
              </dl>
            </div>
          )}
        <div>
          <h3 className="font-medium">Main and research usage</h3>
          <TokenDetails usage={allCalls} />
        </div>
        <div>
          <h3 className="font-medium">Main request usage</h3>
          <TokenDetails usage={run.usage} />
        </div>
        {research.length > 0 && (
          <div>
            <h3 className="font-medium">
              Research usage ({research.length}{" "}
              {research.length === 1 ? "search" : "searches"})
            </h3>
            <ul className="mt-1 space-y-2">
              {research.map((checkpoint, index) => {
                const search = asObject(checkpoint.payload);
                return (
                  <li key={index}>
                    <p className="wrap-anywhere">
                      {text(search.query) ?? `Search ${index + 1}`}
                    </p>
                    <dl>
                      <RunFact
                        label="Sources returned"
                        value={
                          typeof search.sourceCount === "number"
                            ? formatNumber(search.sourceCount)
                            : "Not reported"
                        }
                      />
                      <RunFact
                        label="Cost charged"
                        value={
                          reportedCharge(search.chargedCost) ?? "Not reported"
                        }
                      />
                      {text(search.gatewayGenerationId) && (
                        <RunFact
                          label="Gateway generation"
                          value={text(search.gatewayGenerationId)!}
                        />
                      )}
                    </dl>
                    <TokenDetails usage={search.usage} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

function reportedCharge(value: unknown) {
  const charge = asObject(value);
  return typeof charge.amount === "number" &&
    Number.isFinite(charge.amount) &&
    typeof charge.currency === "string" &&
    /^[A-Z]{3}$/.test(charge.currency)
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: charge.currency,
        maximumFractionDigits: 6,
      }).format(charge.amount)
    : undefined;
}

function RunFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[minmax(7rem,2fr)_minmax(0,3fr)] gap-2 text-meta wrap-anywhere">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}

function TokenDetails({ usage }: { usage: unknown }) {
  const counts = asObject(usage);
  const output = asObject(counts.outputTokenDetails);
  const input = asObject(counts.inputTokenDetails);
  return (
    <dl className="space-y-0.5">
      <RunFact
        label="Cache read tokens"
        value={
          typeof input.cacheReadTokens === "number"
            ? formatNumber(input.cacheReadTokens)
            : "Not reported"
        }
      />
      <RunFact
        label="Cache write tokens"
        value={
          typeof input.cacheWriteTokens === "number"
            ? formatNumber(input.cacheWriteTokens)
            : "Not reported"
        }
      />
      <RunFact
        label={
          counts.tokenUsageComplete === false
            ? "Recorded input tokens (incomplete)"
            : "Input tokens"
        }
        value={
          typeof counts.inputTokens === "number"
            ? formatNumber(counts.inputTokens)
            : "Not reported"
        }
      />
      <RunFact
        label="Output tokens"
        value={
          typeof counts.outputTokens === "number"
            ? formatNumber(counts.outputTokens)
            : "Not reported"
        }
      />
      <RunFact
        label="Reasoning tokens"
        value={
          typeof (output.reasoningTokens ?? counts.reasoningTokens) === "number"
            ? formatNumber(output.reasoningTokens ?? counts.reasoningTokens)
            : "Not reported"
        }
      />
    </dl>
  );
}

function date(value: unknown) {
  if (typeof value !== "string") return;
  const timestamp = Date.parse(value);
  if (Number.isFinite(timestamp))
    return new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(timestamp);
}

export function sourcesFrom(checkpoints: AssistantCheckpoint[]) {
  return checkpoints.flatMap((checkpoint) => {
    const payload = asObject(checkpoint.payload);
    if (checkpoint.kind === "source")
      return [asObject(payload.source ?? payload)] as AssistantReference[];
    if (checkpoint.kind === "tool-result" || checkpoint.kind === "tool") {
      const result = asObject(payload.result ?? payload.output ?? payload);
      return list(result.sources ?? result.citations) as AssistantReference[];
    }
    return [];
  });
}

export function SourceList({
  references,
}: {
  references: AssistantReference[];
}) {
  const unique = new Map(
    references.flatMap((reference) => {
      const url = externalUrl(reference.url);
      return url ? [[url, reference] as const] : [];
    }),
  );
  if (!unique.size)
    return (
      <EmptyState
        title="No research sources"
        description="Sources used during a research request appear here."
      />
    );
  return (
    <section className="p-4" aria-label="Research sources">
      <h2 className="text-section">Research sources</h2>
      <ul className="mt-2 divide-y">
        {[...unique].map(([url, reference]) => (
          <li key={url} className="space-y-1 py-3">
            <a
              className="inline-flex items-start gap-1.5 text-dense font-medium text-link underline-offset-4 hover:underline"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              <span className="wrap-anywhere">
                {reference.title || new URL(url).hostname}
              </span>
              <ArrowUpRight
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
            </a>
            <p className="text-meta text-muted-foreground">
              {new URL(url).hostname}
              {date(reference.retrievedAt) &&
                ` · Retrieved ${date(reference.retrievedAt)}`}
            </p>
            {reference.excerpt && (
              <p className="text-dense text-muted-foreground wrap-anywhere">
                {reference.excerpt}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatMoney(value: unknown, currency: string | undefined) {
  const amount = Number(value);
  if (value == null || value === "" || !Number.isFinite(amount))
    return "Unknown";
  return /^[A-Z]{3}$/.test(currency ?? "")
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(amount)
    : amount.toLocaleString("en-US");
}

function noteText(value: unknown) {
  const object = asObject(value);
  return text(value) ?? text(object.message) ?? text(object.title) ?? "";
}

export function CalculationResults({
  evaluation,
  savedEvaluation,
  checkpoints,
}: {
  evaluation: unknown;
  savedEvaluation?: unknown;
  checkpoints: AssistantCheckpoint[];
}) {
  const [showSaved, setShowSaved] = useState(false);
  const accepted = Boolean(savedEvaluation) && (!evaluation || showSaved);
  const active = accepted ? savedEvaluation : evaluation;
  const result = asObject(active);
  const summaries = list(
    result.scenarios ?? result.evaluations ?? result.results,
  );
  const comparison = list(result.comparison ?? result.comparisons);
  const warnings = list(result.unknowns ?? result.warnings);
  const error = text(result.error);
  const calculationCoverage = asObject(result.coverage);
  const aggregate = new Map<string, Record<string, unknown>>();
  const pages: string[] = [];
  for (const checkpoint of checkpoints) {
    const block = asObject(checkpoint.payload);
    if (checkpoint.kind === "coverage") {
      const coverage = asObject(block.coverage ?? block);
      const key = text(coverage.key) ?? text(coverage.kind) ?? "Records";
      aggregate.set(key, coverage);
    }
    if (checkpoint.kind === "model-step") {
      pages.push(
        ...list(block.retrievedPages).filter(
          (page): page is string => typeof page === "string",
        ),
      );
      for (const message of list(block.messages).map(asObject)) {
        if (message.role !== "tool") continue;
        for (const tool of list(message.content).map(asObject)) {
          if (tool.toolName !== "read_records") continue;
          const output = asObject(asObject(tool.output).value);
          if (typeof output.coverage === "string") pages.push(output.coverage);
        }
      }
    }
  }
  const reviews = [...aggregate.values()];
  const version = result.version ?? result.proposalVersion;
  const evaluatedCount = list(result.operationIds).length;
  if (!active && !reviews.length && !pages.length)
    return (
      <EmptyState
        title="No calculation results"
        description="Evaluate a plan to see fiscal costs, staffing needs and delivery constraints."
      />
    );
  return (
    <div className="space-y-5 p-4">
      {Boolean(active) && calculationCoverage.complete === false && (
        <InlineNotice>
          Scenario evaluation is incomplete:{" "}
          {list(calculationCoverage.uncoveredImprovementIds).length} affected
          improvements are outside the evaluated scenarios. Record validation
          does not establish portfolio feasibility. Current scenarios cover{" "}
          {list(calculationCoverage.evaluatedImprovementIds).length} of{" "}
          {String(calculationCoverage.portfolioImprovements ?? "unknown")}{" "}
          portfolio improvements.
        </InlineNotice>
      )}
      {active ? (
        <section className="space-y-3" aria-label="Calculation results">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-section">Calculation results</h2>
              {typeof version === "number" && (
                <p className="mt-0.5 text-meta text-muted-foreground">
                  {accepted ? "After acceptance" : `Draft version ${version}`}
                  {evaluatedCount > 0 &&
                    ` · ${evaluatedCount} ${evaluatedCount === 1 ? "record" : "records"} evaluated`}
                  {date(result.calculatedAt) &&
                    ` · Calculated ${date(result.calculatedAt)}`}
                </p>
              )}
            </div>
            {Boolean(savedEvaluation && evaluation) && (
              <Button
                size="xs"
                variant="outline"
                onClick={() => setShowSaved(!showSaved)}
              >
                {accepted ? "View draft calculation" : "View saved calculation"}
              </Button>
            )}
          </div>
          {error && <InlineNotice tone="caution">{error}</InlineNotice>}
          {warnings.length > 0 && (
            <InlineNotice tone="caution">
              <ul className="space-y-1">
                {warnings.map((warning, index) => (
                  <li key={index}>
                    <ValueSummary value={warning} titles={emptyTitles} />
                  </li>
                ))}
              </ul>
            </InlineNotice>
          )}
          {comparison.length > 1 && (
            <ComparisonTable rows={comparison.map(asObject)} />
          )}
          {summaries.map((summary, index) => (
            <ScenarioResults key={index} value={summary} />
          ))}
          {summaries.length === 0 && warnings.length === 0 && !error && (
            <p className="text-dense text-muted-foreground">
              The draft contains no evaluated scenarios.
            </p>
          )}
        </section>
      ) : null}
      {(reviews.length > 0 || pages.length > 0) && (
        <section className="space-y-2" aria-label="Review coverage">
          <h2 className="text-section">Review coverage</h2>
          <p className="text-meta text-muted-foreground">
            Counts show records retrieved for analysis.
          </p>
          {reviews
            .slice(-8)
            .reverse()
            .map((review, index) => {
              const remaining = list(review.remainingIds ?? review.remaining);
              return (
                <details
                  className="pc-disclosure text-dense"
                  key={index}
                  open={index === 0}
                >
                  <summary>
                    {typeof review.kind === "string" &&
                      `${fieldLabel(review.kind)} · `}
                    {review.complete === true
                      ? "Retrieval complete"
                      : "Partial retrieval"}
                    {typeof review.reviewed === "number" &&
                      ` · ${review.reviewed} retrieved`}
                    {typeof review.total === "number" && ` of ${review.total}`}
                  </summary>
                  <div className="space-y-2 px-3 pb-3">
                    {text(review.query) && <p>Filter: {text(review.query)}</p>}
                    {typeof review.enterpriseTotal === "number" && (
                      <p className="text-meta text-muted-foreground">
                        {String(review.matchedTotal ?? review.total)} matching
                        records of {review.enterpriseTotal} enterprise records.
                      </p>
                    )}
                    {remaining.length > 0 && (
                      <p className="text-meta text-muted-foreground wrap-anywhere">
                        Remaining ({remaining.length}): {remaining.join(", ")}
                      </p>
                    )}
                  </div>
                </details>
              );
            })}
          {pages.length > 0 && (
            <details
              className="pc-disclosure text-dense"
              open={!reviews.length}
            >
              <summary>Retrieved pages ({pages.length})</summary>
              <ul className="space-y-1 px-3 pb-3 text-muted-foreground">
                {pages.slice(-40).map((page, index) => (
                  <li key={index}>{page}</li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
    </div>
  );
}

function formatNumber(value: unknown) {
  return typeof value === "number"
    ? value.toLocaleString("en-US", { maximumFractionDigits: 2 })
    : "—";
}

function ComparisonTable({ rows }: { rows: Record<string, unknown>[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-dense font-semibold">Compare alternatives</h3>
      <DataTable caption="Scenario comparison over each recorded planning period">
        <thead>
          <Tr>
            <Th>Scenario</Th>
            <Th align="right">Known cost</Th>
            <Th align="right">New positions</Th>
            <Th align="right">Peak FTE need</Th>
          </Tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <Tr key={text(row.id) ?? index}>
              <RowHeader className="wrap-anywhere">
                {text(row.title) ?? "Scenario"}
                {typeof row.startYear === "number" &&
                  typeof row.horizonYears === "number" && (
                    <p className="text-meta text-muted-foreground">
                      FY{row.startYear}–{row.startYear + row.horizonYears - 1} ·{" "}
                      {row.horizonYears} years
                      {typeof row.planningBoundaryName === "string"
                        ? ` · ${row.planningBoundaryName}`
                        : ""}
                    </p>
                  )}
                {row.complete === false && (
                  <p className="text-meta text-muted-foreground">
                    Incomplete costs
                  </p>
                )}
              </RowHeader>
              <Td align="right">
                {formatMoney(row.knownCumulativeCost, text(row.currency))}
              </Td>
              <Td align="right">{formatNumber(row.proposedPositions)}</Td>
              <Td align="right">{formatNumber(row.peakAdditionalFte)}</Td>
            </Tr>
          ))}
        </tbody>
      </DataTable>
    </section>
  );
}

function ScenarioResults({ value }: { value: unknown }) {
  const item = asObject(value);
  const report = asObject(item.report ?? item);
  const scenario = asObject(report.scenario ?? item.scenario);
  const annual = list(report.annual ?? item.annual ?? item.years).map(asObject);
  const need = list(item.staffingNeed ?? item.staffing ?? item.need).map(
    asObject,
  );
  const constraints = [
    ...new Set(
      [
        ...list(report.constraints ?? item.constraints),
        ...list(item.unknowns),
        ...list(item.fundingNotices),
      ]
        .map(noteText)
        .filter(Boolean),
    ),
  ];
  const remaining = list(annual.at(-1)?.gaps ?? report.remainingDeficiencies)
    .map(asObject)
    .filter(
      (gap) =>
        typeof gap.target === "number" &&
        (typeof gap.projected !== "number" || gap.projected < gap.target),
    );
  const objectives = list(item.objectives).map(asObject);
  const schedule = asObject(item.schedule);
  const improvements = list(schedule.improvements ?? item.improvements).map(
    asObject,
  );
  const currency = text(item.currency ?? scenario.currency);
  const title = text(item.title ?? scenario.title) ?? "Planning scenario";
  const method = asObject(report.methods ?? item.method);
  const methodName = text(method.name ?? method.title ?? item.method);
  const methodId = text(item.methodVersionId);
  const totals =
    item.knownCumulativeCost ??
    item.cumulative ??
    report.cumulative ??
    item.total;
  const fiscalStart = item.fiscalStartMonth ?? scenario.fiscalStartMonth;
  const horizonYears =
    typeof item.horizonYears === "number"
      ? item.horizonYears
      : annual.length || 5;
  const boundary = asObject(item.planningBoundary);
  return (
    <section className="space-y-2 border-t pt-3 text-dense">
      <h3 className="font-semibold wrap-anywhere">{title}</h3>
      <p className="text-meta text-muted-foreground">
        {totals != null
          ? `${formatMoney(totals, currency)} known cost over ${horizonYears} years`
          : `${horizonYears}-year plan`}
        {typeof boundary.kind === "string" &&
          ` · Workforce boundary: ${text(item.planningBoundaryName) ?? boundary.kind}`}
        {methodName && ` · ${methodName}`}
        {typeof fiscalStart === "number" &&
          ` · Fiscal year starts in ${new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, fiscalStart - 1)))}`}
      </p>
      {annual.length > 0 && (
        <DataTable caption={`Fiscal funding and staffing for ${title}`}>
          <thead>
            <Tr>
              <Th>Fiscal year</Th>
              <Th align="right">Known cost</Th>
              <Th align="right">Additional funding</Th>
              <Th align="right">Internal FTE needed</Th>
            </Tr>
          </thead>
          <tbody>
            {annual.map((row, index) => {
              const funding = asObject(row.coverage);
              const year = row.year;
              const fte =
                asObject(row.staffingNeed).fte ??
                row.fte ??
                need.find((entry) => entry.year === year)?.fte;
              return (
                <Tr key={index}>
                  <RowHeader>
                    FY{String(year ?? "—")}
                    {Number(asObject(row.staffingNeed).unvalidatedHours) >
                      0 && (
                      <p className="text-meta text-muted-foreground">
                        {Number(
                          asObject(row.staffingNeed).unvalidatedHours,
                        ).toLocaleString()}{" "}
                        h awaiting validation, excluded from FTE
                      </p>
                    )}
                    {row.detail === "Directional" && (
                      <p className="text-meta text-muted-foreground">
                        Directional
                      </p>
                    )}
                  </RowHeader>
                  <Td align="right">
                    {formatMoney(row.total ?? row.knownCost, currency)}
                  </Td>
                  <Td align="right">
                    {formatMoney(
                      Object.hasOwn(row, "additionalFundingRequired")
                        ? row.additionalFundingRequired
                        : (funding.notRequested ?? row.additionalFunding),
                      currency,
                    )}
                  </Td>
                  <Td align="right">{formatNumber(fte)}</Td>
                </Tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
      {annual.length > 0 && (
        <details className="pc-disclosure">
          <summary>Funding coverage by fiscal year</summary>
          <DataTable
            className="mx-2 mb-2"
            caption={`Funding coverage for ${title}`}
          >
            <thead>
              <Tr>
                <Th>Year</Th>
                <Th align="right">Approved</Th>
                <Th align="right">Submitted</Th>
                <Th align="right">Draft</Th>
              </Tr>
            </thead>
            <tbody>
              {annual.map((row, index) => {
                const coverage = asObject(row.coverage);
                return (
                  <Tr key={index}>
                    <RowHeader>FY{String(row.year ?? "—")}</RowHeader>
                    <Td align="right">
                      {formatMoney(coverage.approved, currency)}
                    </Td>
                    <Td align="right">
                      {formatMoney(coverage.submitted, currency)}
                    </Td>
                    <Td align="right">
                      {formatMoney(coverage.draft, currency)}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </DataTable>
        </details>
      )}
      {constraints.length > 0 && (
        <details className="pc-disclosure">
          <summary>Constraints and unknowns ({constraints.length})</summary>
          <ul className="list-disc space-y-1 px-8 pb-3 text-muted-foreground">
            {constraints.map((constraint, index) => (
              <li key={index}>{constraint}</li>
            ))}
          </ul>
        </details>
      )}
      {improvements.length > 0 && (
        <details className="pc-disclosure">
          <summary>Delivery schedule ({improvements.length})</summary>
          <ul className="divide-y px-3 pb-2">
            {improvements.map((improvement, index) => (
              <li key={index} className="py-2">
                <p className="font-medium">
                  {text(improvement.title) ?? "Improvement"}
                </p>
                <p className="text-meta text-muted-foreground">
                  {improvement.committed ? "Committed" : "Intended"}{" "}
                  {date(improvement.intendedFinish ?? improvement.targetEnd) ??
                    "—"}{" "}
                  · Calculated finish{" "}
                  {date(
                    improvement.end ??
                      improvement.finishDate ??
                      improvement.calculatedEnd ??
                      improvement.finish,
                  ) ?? "—"}
                </p>
                {list(improvement.constraints).length > 0 && (
                  <ul className="mt-1 text-meta text-muted-foreground">
                    {list(improvement.constraints).map((constraint, index) => (
                      <li key={index}>{noteText(constraint)}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {remaining.length > 0 && (
        <details className="pc-disclosure">
          <summary>Remaining maturity gaps ({remaining.length})</summary>
          <ul className="divide-y px-3 pb-2">
            {remaining.map((row, index) => {
              return (
                <li key={index} className="py-2">
                  <p className="font-medium">
                    {text(row.name) ?? "Capability"}
                  </p>
                  <p className="text-meta text-muted-foreground">
                    Projected {String(row.projected ?? "Not Assessed")} · Target{" "}
                    {String(row.target ?? "—")}
                  </p>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {objectives.length > 0 && (
        <details className="pc-disclosure">
          <summary>Objective delivery ({objectives.length})</summary>
          <ul className="divide-y px-3 pb-2">
            {objectives.map((objective, index) => (
              <li key={index} className="space-y-1 py-2">
                <p className="font-medium">
                  {text(objective.title) ?? "Objective"}
                </p>
                <p className="text-meta text-muted-foreground">
                  {formatNumber(objective.completed)} of{" "}
                  {formatNumber(objective.total)} linked improvements scheduled
                </p>
                {list(objective.outstanding).length > 0 && (
                  <p className="text-meta text-muted-foreground">
                    Outstanding: {list(objective.outstanding).join(", ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {!methodName && methodId && (
        <p className="text-meta text-muted-foreground wrap-anywhere">
          Planning method version {methodId}
        </p>
      )}
    </section>
  );
}

export function KnowledgePanel({ canWrite }: { canWrite: boolean }) {
  const [references, setReferences] = useState<AssistantReference[] | null>(
    null,
  );
  const [form, setForm] = useState<"note" | "document" | null>(null);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [maxUploadBytes, setMaxUploadBytes] = useState(4 * 1024 * 1024);
  useEffect(() => {
    const controller = new AbortController();
    assistantRequest<{
      references: AssistantReference[];
      maxUploadBytes?: number;
    }>("/knowledge", {
      signal: controller.signal,
    })
      .then((data) => {
        setReferences(data.references);
        if (data.maxUploadBytes) setMaxUploadBytes(data.maxUploadBytes);
      })
      .catch((cause) => {
        if (!controller.signal.aborted)
          setError(
            errorMessage(cause, "Reference knowledge could not be loaded."),
          );
      });
    return () => controller.abort();
  }, [retry]);

  async function saveReference(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || save === "saving") return;
    const body = new FormData(event.currentTarget);
    setSave("saving");
    setError("");
    try {
      const file = body.get("file");
      if (
        form === "document" &&
        file instanceof File &&
        file.size > maxUploadBytes
      )
        throw new Error(
          `Choose a document up to ${maxUploadBytes / 1024 / 1024} MiB.`,
        );
      const response = await assistantRequest<
        { reference?: AssistantReference } & AssistantReference
      >(
        "/knowledge",
        form === "note"
          ? jsonRequest("POST", {
              kind: "note",
              title: body.get("title"),
              content: body.get("content"),
            })
          : { method: "POST", body },
      );
      const reference = response.reference ?? response;
      setReferences((previous) => [reference, ...(previous ?? [])]);
      setForm(null);
      setSave("saved");
    } catch (cause) {
      setSave("error");
      setError(errorMessage(cause, "The reference could not be saved."));
    }
  }

  return (
    <section className="space-y-4 p-4" aria-label="Reference knowledge">
      <div>
        <h2 className="text-section">Reference knowledge</h2>
        <p className="mt-0.5 text-dense text-muted-foreground">
          Add context the assistant can cite in later requests.
        </p>
      </div>
      <div className="flex items-center justify-between gap-2 border-y py-2">
        <span className="text-dense font-medium">Organization profile</span>
        <Link
          href="/settings?tab=general#organization-profile"
          className="text-dense text-link underline-offset-4 hover:underline"
        >
          Edit in Settings{" "}
          <ArrowUpRight className="inline size-3.5" aria-hidden="true" />
        </Link>
      </div>
      {!canWrite ? null : !form ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setForm("note");
              setSave("idle");
            }}
          >
            <Plus /> Add note
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setForm("document");
              setSave("idle");
            }}
          >
            <Upload /> Upload reference
          </Button>
        </div>
      ) : (
        <form
          className="space-y-3 border-b pb-3 text-dense"
          onSubmit={(event) => void saveReference(event)}
        >
          <label className="block">
            Title
            <input
              name="title"
              className="form-input mt-1 w-full"
              maxLength={250}
              required
              autoComplete="off"
            />
          </label>
          {form === "note" ? (
            <label className="block">
              Note
              <textarea
                name="content"
                className="form-input mt-1 min-h-24 w-full resize-y py-2"
                required
                maxLength={20000}
              />
            </label>
          ) : (
            <label className="block">
              File{" "}
              <span className="text-meta text-muted-foreground">
                (PDF, DOCX or text; up to {maxUploadBytes / 1024 / 1024} MiB)
              </span>
              <input
                name="file"
                className="form-input mt-1 h-auto w-full py-2"
                required
                type="file"
                accept=".pdf,.docx,.txt,.md"
              />
            </label>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={save === "saving"}>
              {save === "saving" ? "Saving…" : "Save reference"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={save === "saving"}
              onClick={() => {
                setForm(null);
                setSave("idle");
                setError("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      {save !== "idle" && (
        <SaveIndicator state={save} message={error || "Reference saved"} />
      )}
      {error && save !== "error" && (
        <div role="alert" className="space-y-2 text-dense">
          <p>{error}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setError("");
              setRetry((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {!references && !error && (
        <p role="status" className="text-dense text-muted-foreground">
          Loading references…
        </p>
      )}
      {references?.length === 0 && (
        <EmptyState
          title="No saved references"
          description="Add a note or attach a source document."
          className="py-5"
        />
      )}
      {references && references.length > 0 && (
        <ul className="divide-y">
          {references.map((reference, index) => (
            <li key={reference.id ?? index} className="space-y-1 py-3">
              <div className="flex items-start gap-2">
                <FileText
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <p className="min-w-0 flex-1 text-dense font-medium wrap-anywhere">
                  {reference.title ?? "Reference"}
                </p>
                <Badge
                  tone={
                    reference.status === "unreadable" ||
                    reference.status === "partial"
                      ? "caution"
                      : undefined
                  }
                >
                  {reference.status === "unreadable"
                    ? "Unreadable"
                    : reference.status === "partial"
                      ? "Partial text"
                      : "Saved"}
                </Badge>
              </div>
              {reference.status === "unreadable" && (
                <p className="ml-6 text-meta text-muted-foreground">
                  No text could be extracted. Add a text version as a note.
                </p>
              )}
              {reference.status === "partial" && (
                <p className="ml-6 text-meta text-muted-foreground">
                  Some pages contain no extractable text. Read extraction
                  coverage below; supply text or OCR for a complete review.
                </p>
              )}
              {reference.sourceName && (
                <p className="ml-6 text-meta text-muted-foreground wrap-anywhere">
                  {reference.sourceName}
                </p>
              )}
              {list(reference.sections).length > 0 && (
                <details className="ml-6 text-dense">
                  <summary className="w-fit cursor-pointer text-link">
                    Read reference
                  </summary>
                  {list(reference.sections).map((section, sectionIndex) => {
                    const data = asObject(section);
                    return (
                      <div key={sectionIndex} className="mt-2 border-t pt-2">
                        <p className="text-meta font-medium">
                          {text(data.label) ??
                            fieldLabel(`Section ${sectionIndex + 1}`)}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                          {text(data.text)}
                        </p>
                      </div>
                    );
                  })}
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
