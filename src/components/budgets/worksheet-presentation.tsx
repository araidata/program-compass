"use client";
import { useBudgetFormat } from "./worksheet-inputs";
// Adapted from FinSec Ops 969497d budget-workspace.tsx: authoritative worksheet presentation.
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Copy, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "./worksheet-inputs";
import { Textarea } from "./worksheet-inputs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import {
  calculateAccountRollups,
  calculateBudgetTotals,
  dollarChange,
  percentageChange,
  formatPercent,
} from "@/lib/domain/budget-calculations";
import type {
  BudgetAccount,
  BudgetAnnualFinancial,
  BudgetItem,
  BudgetWorkspaceData,
  BudgetWorksheetType,
  SoftwareBudgetDetail,
  TrainingBudgetDetail,
  HardwareBudgetDetail,
  ConferenceBudgetDetail,
  TravelBudgetDetail,
  MembershipBudgetDetail,
  ProfessionalServicesBudgetDetail,
} from "@/types/budget";
type PendingBudgetDelete = { line: BudgetAnnualFinancial; item: BudgetItem };
import { toCents } from "@/lib/domain/budgets";
export function SummaryWorksheet({
  totals,
  priorTotals,
  comparisonRows,
  rollups,
}: {
  totals: ReturnType<typeof calculateBudgetTotals>;
  priorTotals: ReturnType<typeof calculateBudgetTotals>;
  comparisonRows: Array<{
    worksheet: BudgetWorksheetType;
    currentTotal: number;
    priorTotal: number;
    change: number;
    percentChange: number | null;
    lineCount: number;
  }>;
  rollups: ReturnType<typeof calculateAccountRollups>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <FinancialSummaryStrip
        currentBudget={totals.totalProposedCents}
        priorYear={priorTotals.totalProposedCents}
        lineItems={comparisonRows.reduce(
          (total, row) => total + row.lineCount,
          0,
        )}
      />

      <div className="overflow-hidden rounded-lg border border-border/80 bg-card/95">
        <div className="border-b border-border/80 px-4 py-3">
          <h2 className="font-semibold text-foreground">Category Summary</h2>
        </div>
        <div className="overflow-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Category</th>
                <th className="px-3 py-2 text-right">Budget</th>
                <th className="px-3 py-2 text-right">Prior Year</th>
                <th className="px-3 py-2 text-right">Dollar Change</th>
                <th className="px-3 py-2 text-right">Percent Change</th>
                <th className="px-3 py-2 text-right">Line Items</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.worksheet} className="border-b border-border/60">
                  <td className="px-3 py-2 font-medium text-foreground">
                    {worksheetHeading(row.worksheet)}
                  </td>
                  <CurrencyCell value={row.currentTotal} />
                  <CurrencyCell value={row.priorTotal} />
                  <CurrencyCell value={row.change} />
                  <td className="px-3 py-2 text-right tabular text-foreground">
                    {formatPercent(row.percentChange)}
                  </td>
                  <td className="px-3 py-2 text-right tabular text-foreground">
                    {row.lineCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border/80 bg-card/95">
        <div className="border-b border-border/80 px-4 py-3">
          <h2 className="font-semibold text-foreground">Account Rollup</h2>
        </div>
        <div className="overflow-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Account</th>
                <th className="px-3 py-2">Description</th>
                <th className="px-3 py-2 text-right">Budget Amount</th>
              </tr>
            </thead>
            <tbody>
              {rollups.map((rollup) => (
                <tr
                  key={rollup.accountId}
                  className="border-b border-border/60"
                >
                  <td className="px-3 py-2 tabular text-primary">
                    {rollup.accountCode}
                  </td>
                  <td className="px-3 py-2 text-foreground">
                    {rollup.accountName}
                  </td>
                  <CurrencyCell value={rollup.proposedCents} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function FinancialSummaryStrip({
  currentBudget,
  priorYear,
  lineItems,
}: {
  currentBudget: number;
  priorYear: number;
  lineItems: number;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  const change = dollarChange(priorYear, currentBudget);
  return (
    <div className="grid divide-x divide-hairline rounded-lg border bg-card sm:grid-cols-2 xl:grid-cols-5">
      <StripValue
        label="Current Budget"
        value={formatCurrencyFromCents(currentBudget)}
      />
      <StripValue
        label="Prior Year"
        value={formatCurrencyFromCents(priorYear)}
      />
      <StripValue
        label="Dollar Change"
        value={`${change > 0 ? "+" : ""}${formatCurrencyFromCents(change)}`}
        tone={
          change > 0 ? "text-caution" : change < 0 ? "text-positive" : undefined
        }
      />
      <StripValue
        label="Percent Change"
        value={formatPercent(percentageChange(priorYear, currentBudget))}
      />
      <StripValue label="Line Items" value={String(lineItems)} />
    </div>
  );
}

function StripValue({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="min-w-0 px-5 py-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 truncate text-xl font-semibold tracking-tight tabular",
          tone ?? "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function EntryWorksheetGrid({
  canEdit,
  worksheet,
  lines,
  listState,
  items,
  editingLineId,
  softwareDetailsByLine,
  resellerOptions,
  trainingDetailsByLine,
  hardwareDetailsByLine,
  conferenceDetailsByLine,
  travelDetailsByLine,
  membershipDetailsByLine,
  professionalDetailsByLine,
  onEditToggle,
  onItemChange,
  onSoftwareDetailChange,
  onTrainingDetailChange,
  onHardwareDetailChange,
  onConferenceDetailChange,
  onTravelDetailChange,
  onMembershipDetailChange,
  onProfessionalDetailChange,
  onAnnualAmountChange,
  onLineNotesChange,
  onOpenDetail,
  onDuplicate,
  onDelete,
}: {
  canEdit: boolean;
  worksheet: BudgetWorksheetType;
  lines: BudgetAnnualFinancial[];
  listState?: BudgetWorkspaceData["listState"];
  items: BudgetItem[];
  editingLineId: string | null;
  softwareDetailsByLine: Map<string, SoftwareBudgetDetail>;
  resellerOptions: string[];
  trainingDetailsByLine: Map<string, TrainingBudgetDetail>;
  hardwareDetailsByLine: Map<string, HardwareBudgetDetail>;
  conferenceDetailsByLine: Map<string, ConferenceBudgetDetail>;
  travelDetailsByLine: Map<string, TravelBudgetDetail>;
  membershipDetailsByLine: Map<string, MembershipBudgetDetail>;
  professionalDetailsByLine: Map<string, ProfessionalServicesBudgetDetail>;
  onEditToggle: (lineId: string) => void;
  onItemChange: (
    itemId: string,
    field: "name" | "owner",
    value: string,
  ) => void;
  onSoftwareDetailChange: (
    lineId: string,
    field: keyof SoftwareBudgetDetail,
    value: string,
  ) => void;
  onTrainingDetailChange: (
    lineId: string,
    field: keyof TrainingBudgetDetail,
    value: string,
  ) => void;
  onHardwareDetailChange: (
    lineId: string,
    field: keyof HardwareBudgetDetail,
    value: string,
  ) => void;
  onConferenceDetailChange: (
    lineId: string,
    field: keyof ConferenceBudgetDetail,
    value: string,
  ) => void;
  onTravelDetailChange: (
    lineId: string,
    field: keyof TravelBudgetDetail,
    value: string,
  ) => void;
  onMembershipDetailChange: (
    lineId: string,
    field: keyof MembershipBudgetDetail,
    value: string,
  ) => void;
  onProfessionalDetailChange: (
    lineId: string,
    field: keyof ProfessionalServicesBudgetDetail,
    value: string,
  ) => void;
  onAnnualAmountChange: (lineId: string, amountCents: number) => void;
  onLineNotesChange: (lineId: string, value: string) => void;
  onOpenDetail: (lineId: string) => void;
  onDuplicate: (line: BudgetAnnualFinancial) => void;
  onDelete: (lineId: string) => void;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  const rows = lines.map((original) => ({ original }));
  const totals = calculateBudgetTotals(lines);

  return (
    <div className="overflow-hidden rounded-lg border border-border/80 bg-card/95">
      <div className="border-b border-border/80 px-4 py-3">
        <h2 className="font-semibold text-foreground">
          {worksheetHeading(worksheet)}
        </h2>
      </div>
      <div className="overflow-auto">
        <table
          className={cn(
            "w-full text-left text-sm",
            worksheet === "Travel" ? "min-w-[1180px]" : "min-w-[900px]",
          )}
        >
          <thead className="sticky top-0 z-10 bg-muted text-xs text-muted-foreground">
            <WorksheetHeader worksheet={worksheet} />
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columnCountForWorksheet(worksheet)}
                  className="px-3 py-8 text-center text-sm text-muted-foreground"
                >
                  No budget lines match this view.
                </td>
              </tr>
            ) : null}
            {rows.map((row) => {
              const line = row.original;
              const item = findItem(line, items);
              const isEditing = editingLineId === line.id;

              return (
                <tr
                  key={line.id}
                  className="border-b border-border/60 align-top hover:bg-secondary/30"
                >
                  <WorksheetRowCells
                    canEdit={canEdit}
                    worksheet={worksheet}
                    line={line}
                    item={item}
                    isEditing={isEditing}
                    softwareDetail={softwareDetailsByLine.get(line.id)}
                    resellerOptions={resellerOptions}
                    trainingDetail={trainingDetailsByLine.get(line.id)}
                    hardwareDetail={hardwareDetailsByLine.get(line.id)}
                    conferenceDetail={conferenceDetailsByLine.get(line.id)}
                    travelDetail={travelDetailsByLine.get(line.id)}
                    membershipDetail={membershipDetailsByLine.get(line.id)}
                    professionalDetail={professionalDetailsByLine.get(line.id)}
                    onEditToggle={onEditToggle}
                    onItemChange={onItemChange}
                    onSoftwareDetailChange={onSoftwareDetailChange}
                    onTrainingDetailChange={onTrainingDetailChange}
                    onHardwareDetailChange={onHardwareDetailChange}
                    onConferenceDetailChange={onConferenceDetailChange}
                    onTravelDetailChange={onTravelDetailChange}
                    onMembershipDetailChange={onMembershipDetailChange}
                    onProfessionalDetailChange={onProfessionalDetailChange}
                    onAnnualAmountChange={onAnnualAmountChange}
                    onLineNotesChange={onLineNotesChange}
                    onOpenDetail={onOpenDetail}
                    onDuplicate={onDuplicate}
                    onDelete={onDelete}
                  />
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-selected text-sm font-semibold text-foreground">
            <tr>
              <td
                className="px-3 py-2"
                colSpan={Math.max(1, columnCountForWorksheet(worksheet) - 3)}
              >
                {listState ? "Page total" : "Total"} ({lines.length})
              </td>
              <td
                data-testid="worksheet-total"
                className="px-3 py-2 text-right tabular"
              >
                {formatCurrencyFromCents(totals.totalProposedCents)}
              </td>
              <td className="px-3 py-2" colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function WorksheetHeader({ worksheet }: { worksheet: BudgetWorksheetType }) {
  if (worksheet === "Software and SaaS") {
    return (
      <tr>
        <th className="px-3 py-2">Item</th>
        <th className="px-3 py-2">Vendor / Reseller</th>
        <th className="px-3 py-2">Replacement?</th>
        <th className="px-3 py-2">Replacing</th>
        <th className="px-3 py-2 text-right">Budget Amount</th>
        <th className="px-3 py-2">Notes</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    );
  }

  if (worksheet === "Training") {
    return (
      <tr>
        <th className="px-3 py-2">Training</th>
        <th className="px-3 py-2 text-right">Quantity</th>
        <th className="px-3 py-2 text-right">Unit Cost</th>
        <th className="px-3 py-2 text-right">Budget Amount</th>
        <th className="px-3 py-2">Notes</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    );
  }

  if (worksheet === "Hardware") {
    return (
      <tr>
        <th className="px-3 py-2">Hardware</th>
        <th className="px-3 py-2 text-right">Quantity</th>
        <th className="px-3 py-2 text-right">Unit Cost</th>
        <th className="px-3 py-2 text-right">Budget Amount</th>
        <th className="px-3 py-2">Notes</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    );
  }

  if (worksheet === "Conferences") {
    return (
      <tr>
        <th className="px-3 py-2">Conference</th>
        <th className="px-3 py-2 text-right">Attendees</th>
        <th className="px-3 py-2 text-right">Registration Fee</th>
        <th className="px-3 py-2 text-right">Budget Amount</th>
        <th className="px-3 py-2">Notes</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    );
  }

  if (worksheet === "Travel") {
    return (
      <tr>
        <th className="px-3 py-2">Trip</th>
        <th className="px-3 py-2 text-right">Attendees</th>
        <th className="px-3 py-2 text-right">Air</th>
        <th className="px-3 py-2 text-right">Hotel</th>
        <th className="px-3 py-2 text-right">Per Diem</th>
        <th className="px-3 py-2 text-right">Luggage</th>
        <th className="px-3 py-2 text-right">Parking</th>
        <th className="px-3 py-2 text-right">Taxi / Uber</th>
        <th className="px-3 py-2 text-right">Budget Amount</th>
        <th className="px-3 py-2">Notes</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    );
  }

  if (worksheet === "Organizational Dues") {
    return (
      <tr>
        <th className="px-3 py-2">Employee (optional)</th>
        <th className="px-3 py-2">Organization</th>
        <th className="px-3 py-2">Certification</th>
        <th className="px-3 py-2 text-right">People</th>
        <th className="px-3 py-2 text-right">Annual Fee / Person</th>
        <th className="px-3 py-2 text-right">Budget</th>
        <th className="px-3 py-2">Notes</th>
        <th className="px-3 py-2 text-right">Actions</th>
      </tr>
    );
  }

  return (
    <tr>
      <th className="px-3 py-2">Vendor</th>
      <th className="px-3 py-2">Product / Employee</th>
      <th className="px-3 py-2 text-right">Amount</th>
      <th className="px-3 py-2 text-right">Rate</th>
      <th className="px-3 py-2 text-right">Budget Amount</th>
      <th className="px-3 py-2">Notes</th>
      <th className="px-3 py-2 text-right">Actions</th>
    </tr>
  );
}

function WorksheetRowCells({
  canEdit,
  worksheet,
  line,
  item,
  isEditing,
  softwareDetail,
  resellerOptions,
  trainingDetail,
  hardwareDetail,
  conferenceDetail,
  travelDetail,
  membershipDetail,
  professionalDetail,
  onEditToggle,
  onItemChange,
  onSoftwareDetailChange,
  onTrainingDetailChange,
  onHardwareDetailChange,
  onConferenceDetailChange,
  onTravelDetailChange,
  onMembershipDetailChange,
  onProfessionalDetailChange,
  onAnnualAmountChange,
  onLineNotesChange,
  onOpenDetail,
  onDuplicate,
  onDelete,
}: {
  canEdit: boolean;
  worksheet: BudgetWorksheetType;
  line: BudgetAnnualFinancial;
  item: BudgetItem;
  isEditing: boolean;
  softwareDetail?: SoftwareBudgetDetail;
  resellerOptions: string[];
  trainingDetail?: TrainingBudgetDetail;
  hardwareDetail?: HardwareBudgetDetail;
  conferenceDetail?: ConferenceBudgetDetail;
  travelDetail?: TravelBudgetDetail;
  membershipDetail?: MembershipBudgetDetail;
  professionalDetail?: ProfessionalServicesBudgetDetail;
  onEditToggle: (lineId: string) => void;
  onItemChange: (
    itemId: string,
    field: "name" | "owner",
    value: string,
  ) => void;
  onSoftwareDetailChange: (
    lineId: string,
    field: keyof SoftwareBudgetDetail,
    value: string,
  ) => void;
  onTrainingDetailChange: (
    lineId: string,
    field: keyof TrainingBudgetDetail,
    value: string,
  ) => void;
  onHardwareDetailChange: (
    lineId: string,
    field: keyof HardwareBudgetDetail,
    value: string,
  ) => void;
  onConferenceDetailChange: (
    lineId: string,
    field: keyof ConferenceBudgetDetail,
    value: string,
  ) => void;
  onTravelDetailChange: (
    lineId: string,
    field: keyof TravelBudgetDetail,
    value: string,
  ) => void;
  onMembershipDetailChange: (
    lineId: string,
    field: keyof MembershipBudgetDetail,
    value: string,
  ) => void;
  onProfessionalDetailChange: (
    lineId: string,
    field: keyof ProfessionalServicesBudgetDetail,
    value: string,
  ) => void;
  onAnnualAmountChange: (lineId: string, amountCents: number) => void;
  onLineNotesChange: (lineId: string, value: string) => void;
  onOpenDetail: (lineId: string) => void;
  onDuplicate: (line: BudgetAnnualFinancial) => void;
  onDelete: (lineId: string) => void;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  if (worksheet === "Software and SaaS" && softwareDetail) {
    return (
      <>
        <TextCell>
          <EditableItemName
            item={item}
            lineId={line.id}
            isEditing={isEditing}
            onItemChange={onItemChange}
            onEditToggle={onEditToggle}
          />
        </TextCell>
        <TextCell>
          {isEditing ? (
            <select
              aria-label={`Reseller for ${item.name}`}
              value={softwareDetail.reseller ?? "Direct"}
              className="h-8 w-full rounded-lg border border-border/80 bg-secondary/45 px-3 text-sm text-foreground outline-none"
              onChange={(event) =>
                onSoftwareDetailChange(line.id, "reseller", event.target.value)
              }
            >
              {resellerOptions.map((reseller) => (
                <option key={reseller} value={reseller}>
                  {reseller}
                </option>
              ))}
            </select>
          ) : (
            <div>
              <p className="text-foreground">{displayVendor(item)}</p>
              <p className="text-xs text-muted-foreground">
                {softwareDetail.reseller || "Direct"}
              </p>
            </div>
          )}
        </TextCell>
        <TextCell>
          {isEditing ? (
            <select
              aria-label={`Replacement status for ${item.name}`}
              value={softwareDetail.requestType ?? "New"}
              className="h-8 w-full rounded-lg border border-border/80 bg-secondary/45 px-3 text-sm text-foreground outline-none"
              onChange={(event) =>
                onSoftwareDetailChange(
                  line.id,
                  "requestType",
                  event.target.value,
                )
              }
            >
              <option value="New">No</option>
              <option value="Replacement">Yes</option>
            </select>
          ) : (
            <span className="text-foreground">
              {softwareDetail.requestType === "Replacement" ? "Yes" : "No"}
            </span>
          )}
        </TextCell>
        <TextCell>
          {softwareDetail.requestType === "Replacement" ? (
            isEditing ? (
              <Input
                aria-label={`Replacing for ${item.name}`}
                value={softwareDetail.replaces ?? ""}
                className="h-8 border-border/80 bg-secondary/45 text-sm"
                onChange={(event) =>
                  onSoftwareDetailChange(
                    line.id,
                    "replaces",
                    event.target.value,
                  )
                }
              />
            ) : (
              <span className="text-foreground">{softwareDetail.replaces}</span>
            )
          ) : null}
        </TextCell>
        <BudgetAmountCell
          line={line}
          item={item}
          isEditing={isEditing}
          onAnnualAmountChange={onAnnualAmountChange}
        />
        <NotesCell
          line={line}
          item={item}
          value={softwareDetail.notes}
          isEditing={isEditing}
          onChange={(value) => onSoftwareDetailChange(line.id, "notes", value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  if (worksheet === "Training" && trainingDetail) {
    return (
      <>
        <TextCell>
          {isEditing ? (
            <Input
              aria-label="Training"
              value={trainingDetail.training}
              className="h-8 border-border/80 bg-secondary/45 text-sm"
              onChange={(event) =>
                onTrainingDetailChange(line.id, "training", event.target.value)
              }
            />
          ) : (
            <span className="text-foreground">{trainingDetail.training}</span>
          )}
        </TextCell>
        <NumberCell>
          {isEditing ? (
            <SmallNumberInput
              ariaLabel="Count amount"
              value={trainingDetail.quantity}
              onChange={(value) =>
                onTrainingDetailChange(line.id, "quantity", value)
              }
            />
          ) : (
            trainingDetail.quantity
          )}
        </NumberCell>
        <NumberCell>
          {isEditing ? (
            <MoneyInput
              ariaLabel="Training cost"
              value={trainingDetail.costCents}
              onChange={(value) =>
                onTrainingDetailChange(line.id, "costCents", value)
              }
            />
          ) : (
            formatCurrencyFromCents(trainingDetail.costCents)
          )}
        </NumberCell>
        <CurrencyCell value={line.proposedAmountCents} />
        <NotesCell
          line={line}
          item={item}
          value={line.comments}
          isEditing={isEditing}
          onChange={(value) => onLineNotesChange(line.id, value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  if (worksheet === "Hardware" && hardwareDetail) {
    return (
      <>
        <TextCell>
          {isEditing ? (
            <Input
              aria-label="Hardware"
              value={hardwareDetail.equipment}
              className="h-8 border-border/80 bg-secondary/45 text-sm"
              onChange={(event) =>
                onHardwareDetailChange(line.id, "equipment", event.target.value)
              }
            />
          ) : (
            <span className="text-foreground">{hardwareDetail.equipment}</span>
          )}
        </TextCell>
        <NumberCell>
          {isEditing ? (
            <SmallNumberInput
              ariaLabel="Count amount"
              value={hardwareDetail.quantity}
              onChange={(value) =>
                onHardwareDetailChange(line.id, "quantity", value)
              }
            />
          ) : (
            hardwareDetail.quantity
          )}
        </NumberCell>
        <NumberCell>
          {isEditing ? (
            <MoneyInput
              ariaLabel="Hardware cost"
              value={hardwareDetail.unitCostCents}
              onChange={(value) =>
                onHardwareDetailChange(line.id, "unitCostCents", value)
              }
            />
          ) : (
            formatCurrencyFromCents(hardwareDetail.unitCostCents)
          )}
        </NumberCell>
        <CurrencyCell value={line.proposedAmountCents} />
        <NotesCell
          line={line}
          item={item}
          value={line.comments}
          isEditing={isEditing}
          onChange={(value) => onLineNotesChange(line.id, value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  if (worksheet === "Conferences" && conferenceDetail) {
    return (
      <>
        <TextCell>
          {isEditing ? (
            <Input
              aria-label="Conference"
              value={conferenceDetail.conference}
              className="h-8 border-border/80 bg-secondary/45 text-sm"
              onChange={(event) =>
                onConferenceDetailChange(
                  line.id,
                  "conference",
                  event.target.value,
                )
              }
            />
          ) : (
            <span className="text-foreground">
              {conferenceDetail.conference}
            </span>
          )}
        </TextCell>
        <NumberCell>
          {isEditing ? (
            <SmallNumberInput
              ariaLabel={`Attendees for ${conferenceDetail.conference}`}
              value={conferenceDetail.attendees}
              onChange={(value) =>
                onConferenceDetailChange(line.id, "attendees", value)
              }
            />
          ) : (
            conferenceDetail.attendees
          )}
        </NumberCell>
        <NumberCell>
          {isEditing ? (
            <MoneyInput
              ariaLabel={`Registration fee for ${conferenceDetail.conference}`}
              value={conferenceDetail.registrationFeeCents}
              onChange={(value) =>
                onConferenceDetailChange(line.id, "registrationFeeCents", value)
              }
            />
          ) : (
            formatCurrencyFromCents(conferenceDetail.registrationFeeCents)
          )}
        </NumberCell>
        <CurrencyCell value={line.proposedAmountCents} />
        <NotesCell
          line={line}
          item={item}
          value={line.comments}
          isEditing={isEditing}
          onChange={(value) => onLineNotesChange(line.id, value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  if (worksheet === "Travel" && travelDetail) {
    return (
      <>
        <TextCell>
          {isEditing ? (
            <Input
              aria-label="Trip"
              value={travelDetail.conferenceOrTrip}
              className="h-8 border-border/80 bg-secondary/45 text-sm"
              onChange={(event) =>
                onTravelDetailChange(
                  line.id,
                  "conferenceOrTrip",
                  event.target.value,
                )
              }
            />
          ) : (
            <span className="text-foreground">
              {travelDetail.conferenceOrTrip}
            </span>
          )}
        </TextCell>
        <EditableNumberCell
          value={travelDetail.attendees}
          ariaLabel={`Attendees for ${travelDetail.conferenceOrTrip}`}
          isEditing={isEditing}
          onChange={(value) =>
            onTravelDetailChange(line.id, "attendees", value)
          }
        />
        {(
          [
            ["airfareCents", travelDetail.airfareCents, "Air"],
            ["hotelCents", travelDetail.hotelCents, "Hotel"],
            ["perDiemCents", travelDetail.perDiemCents, "Per diem"],
            ["luggageCents", travelDetail.luggageCents, "Luggage"],
            ["parkingCents", travelDetail.parkingCents, "Parking"],
            ["taxiUberCents", travelDetail.taxiUberCents, "Taxi / Uber"],
          ] as const
        ).map(([field, value, label]) => (
          <EditableMoneyCell
            key={field}
            value={value}
            ariaLabel={`${label} for ${travelDetail.conferenceOrTrip}`}
            isEditing={isEditing}
            onChange={(nextValue) =>
              onTravelDetailChange(line.id, field, nextValue)
            }
          />
        ))}
        <CurrencyCell value={line.proposedAmountCents} />
        <NotesCell
          line={line}
          item={item}
          value={line.comments}
          isEditing={isEditing}
          onChange={(value) => onLineNotesChange(line.id, value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  if (worksheet === "Organizational Dues" && membershipDetail) {
    return (
      <>
        <EditableTextCell
          aria-label="Employee (optional)"
          value={membershipDetail.employee}
          isEditing={isEditing}
          onChange={(value) =>
            onMembershipDetailChange(line.id, "employee", value)
          }
        />
        <EditableTextCell
          aria-label="Organization"
          value={membershipDetail.organization}
          isEditing={isEditing}
          onChange={(value) =>
            onMembershipDetailChange(line.id, "organization", value)
          }
        />
        <EditableTextCell
          aria-label="Certification"
          value={membershipDetail.certification}
          isEditing={isEditing}
          onChange={(value) =>
            onMembershipDetailChange(line.id, "certification", value)
          }
        />
        <EditableNumberCell
          value={membershipDetail.peopleCount ?? 1}
          ariaLabel={`People for ${membershipDetail.organization}`}
          isEditing={isEditing}
          onChange={(value) =>
            onMembershipDetailChange(line.id, "peopleCount", value)
          }
        />
        <EditableMoneyCell
          value={membershipDetail.annualFeeCents}
          ariaLabel={`Annual fee for ${membershipDetail.organization}`}
          isEditing={isEditing}
          onChange={(value) =>
            onMembershipDetailChange(line.id, "annualFeeCents", value)
          }
        />
        <CurrencyCell value={line.proposedAmountCents} />
        <NotesCell
          line={line}
          item={item}
          value={line.comments}
          isEditing={isEditing}
          onChange={(value) => onLineNotesChange(line.id, value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  if (worksheet === "Professional Services" && professionalDetail) {
    return (
      <>
        <EditableTextCell
          aria-label="Vendor"
          value={professionalDetail.vendor}
          isEditing={isEditing}
          onChange={(value) =>
            onProfessionalDetailChange(line.id, "vendor", value)
          }
        />
        <EditableTextCell
          aria-label="Product / Employee"
          value={professionalDetail.productOrEmployee}
          isEditing={isEditing}
          onChange={(value) =>
            onProfessionalDetailChange(line.id, "productOrEmployee", value)
          }
        />
        <EditableNumberCell
          value={professionalDetail.amount}
          ariaLabel={`Amount for ${professionalDetail.productOrEmployee}`}
          isEditing={isEditing}
          onChange={(value) =>
            onProfessionalDetailChange(line.id, "amount", value)
          }
        />
        <EditableMoneyCell
          value={professionalDetail.rateCents}
          ariaLabel={`Rate for ${professionalDetail.productOrEmployee}`}
          isEditing={isEditing}
          onChange={(value) =>
            onProfessionalDetailChange(line.id, "rateCents", value)
          }
        />
        <CurrencyCell value={line.proposedAmountCents} />
        <NotesCell
          line={line}
          item={item}
          value={line.comments}
          isEditing={isEditing}
          onChange={(value) => onLineNotesChange(line.id, value)}
        />
        <ActionsCell
          canEdit={canEdit}
          line={line}
          item={item}
          isEditing={isEditing}
          onEditToggle={onEditToggle}
          onOpenDetail={onOpenDetail}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </>
    );
  }

  return null;
}

function EditableItemName({
  item,
  lineId,
  isEditing,
  onItemChange,
  onEditToggle,
}: {
  item: BudgetItem;
  lineId: string;
  isEditing: boolean;
  onItemChange: (
    itemId: string,
    field: "name" | "owner",
    value: string,
  ) => void;
  onEditToggle: (lineId: string) => void;
}) {
  return isEditing ? (
    <Input
      aria-label={`Item for ${lineId}`}
      value={item.name}
      className="h-8 border-border/80 bg-secondary/45 text-sm"
      onChange={(event) => onItemChange(item.id, "name", event.target.value)}
    />
  ) : (
    <div className="grid gap-0.5">
      <button
        className="text-left font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => onEditToggle(lineId)}
      >
        {item.name}
      </button>
      <span className="text-[0.68rem] text-muted-foreground">
        {item.departmentName ?? "Unassigned"}
      </span>
    </div>
  );
}

function EditableTextCell({
  value,
  isEditing,
  onChange,
}: {
  value: string;
  isEditing: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <TextCell>
      {isEditing ? (
        <Input
          value={value}
          className="h-8 border-border/80 bg-secondary/45 text-sm"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <span className="text-foreground">{value}</span>
      )}
    </TextCell>
  );
}

function EditableNumberCell({
  value,
  isEditing,
  ariaLabel,
  onChange,
}: {
  value: number;
  isEditing: boolean;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  return (
    <NumberCell>
      {isEditing ? (
        <SmallNumberInput
          ariaLabel={ariaLabel}
          value={value}
          onChange={onChange}
        />
      ) : (
        value
      )}
    </NumberCell>
  );
}

function EditableMoneyCell({
  value,
  isEditing,
  ariaLabel,
  onChange,
}: {
  value: number;
  isEditing: boolean;
  ariaLabel: string;
  onChange: (value: string) => void;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  return (
    <NumberCell>
      {isEditing ? (
        <MoneyInput ariaLabel={ariaLabel} value={value} onChange={onChange} />
      ) : (
        formatCurrencyFromCents(value)
      )}
    </NumberCell>
  );
}

function BudgetAmountCell({
  line,
  item,
  isEditing,
  onAnnualAmountChange,
}: {
  line: BudgetAnnualFinancial;
  item: BudgetItem;
  isEditing: boolean;
  onAnnualAmountChange: (lineId: string, amountCents: number) => void;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  return (
    <td className="px-3 py-2 text-right">
      {isEditing ? (
        <MoneyInput
          ariaLabel={`Budget amount for ${item.name}`}
          value={line.proposedAmountCents}
          onChange={(value) =>
            onAnnualAmountChange(line.id, parseDollarsToCents(value))
          }
        />
      ) : (
        <span className="tabular text-foreground">
          {formatCurrencyFromCents(line.proposedAmountCents)}
        </span>
      )}
    </td>
  );
}

function NotesCell({
  item,
  value,
  isEditing,
  onChange,
}: {
  line: BudgetAnnualFinancial;
  item: BudgetItem;
  value: string;
  isEditing: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <td className="px-3 py-2">
      {isEditing ? (
        <Input
          aria-label={`Notes for ${item.name}`}
          value={value}
          className="h-8 border-border/80 bg-secondary/45 text-sm"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <span className="line-clamp-2 text-muted-foreground">{value}</span>
      )}
    </td>
  );
}

function ActionsCell({
  canEdit,
  line,
  item,
  isEditing,
  onEditToggle,
  onOpenDetail,
  onDuplicate,
  onDelete,
}: {
  canEdit: boolean;
  line: BudgetAnnualFinancial;
  item: BudgetItem;
  isEditing: boolean;
  onEditToggle: (lineId: string) => void;
  onOpenDetail: (lineId: string) => void;
  onDuplicate: (line: BudgetAnnualFinancial) => void;
  onDelete: (lineId: string) => void;
}) {
  return (
    <td className="px-3 py-2">
      <div className="flex justify-end gap-1">
        <Button
          variant="ghost"
          size={isEditing ? "xs" : "icon-xs"}
          disabled={!canEdit}
          title={isEditing ? "Done" : "Edit"}
          aria-label={`${isEditing ? "Done editing" : "Edit"} ${item.name}`}
          onClick={() => onEditToggle(line.id)}
        >
          {isEditing ? "Done" : <Pencil />}
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          title="Details"
          aria-label={`Open details for ${item.name}`}
          onClick={() => onOpenDetail(line.id)}
        >
          <ExternalLink />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!canEdit}
          title="Duplicate"
          aria-label={`Duplicate ${item.name}`}
          onClick={() => onDuplicate(line)}
        >
          <Copy />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          disabled={!canEdit}
          title="Delete"
          aria-label={`Delete ${item.name}`}
          className="text-critical"
          onClick={() => onDelete(line.id)}
        >
          <Trash2 />
        </Button>
      </div>
    </td>
  );
}

function TextCell({ children }: { children: ReactNode }) {
  return <td className="px-3 py-2">{children}</td>;
}

function NumberCell({ children }: { children: ReactNode }) {
  return <td className="px-3 py-2 text-right tabular">{children}</td>;
}

export function DeleteBudgetRowSheet({
  target,
  onOpenChange,
  onConfirm,
}: {
  target: PendingBudgetDelete | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  return (
    <Sheet open={Boolean(target)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full border-border bg-popover/98 sm:max-w-md">
        <SheetHeader className="border-b border-border/80">
          <SheetTitle>Delete Budget Row</SheetTitle>
          <SheetDescription>
            Remove this row from the current budget plan.
          </SheetDescription>
        </SheetHeader>
        {target ? (
          <div className="flex flex-col gap-4 overflow-auto px-4 pb-6">
            <div className="rounded-lg border border-critical/25 bg-critical-subtle p-3">
              <p className="text-sm font-medium text-foreground">
                {target.item.name}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {target.line.fiscalYear} /{" "}
                {worksheetLabel(target.line.worksheet)}
              </p>
              <p className="mt-3 tabular text-sm text-critical">
                {formatCurrencyFromCents(target.line.proposedAmountCents)}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                aria-label={`Confirm delete ${target.item.name}`}
                onClick={onConfirm}
              >
                Delete Row
              </Button>
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export function BudgetRowDetail({
  financialDepartmentName,
  legacyTeamName,
  readOnly,
  line,
  item,
  defaultAccount,
  accounts,
  onOpenChange,
  onOverrideChange,
  onTextChange,
}: {
  financialDepartmentName?: string;
  legacyTeamName?: string;
  readOnly: boolean;
  line: BudgetAnnualFinancial | null;
  item: BudgetItem | null;
  defaultAccount: BudgetAccount | null;
  accounts: BudgetAccount[];
  onOpenChange: (open: boolean) => void;
  onOverrideChange: (lineId: string, accountId: string) => void;
  onTextChange: (
    lineId: string,
    field: "businessJustification" | "riskIfNotFunded" | "comments",
    value: string,
  ) => void;
}) {
  return (
    <Sheet open={Boolean(line)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full border-border bg-popover/98 sm:max-w-xl">
        <SheetHeader className="border-b border-border/80">
          <SheetTitle>{item?.name ?? "Budget row"}</SheetTitle>
          <SheetDescription>
            Maintain Finance-facing notes and account exceptions for this row.
          </SheetDescription>
        </SheetHeader>
        {line ? (
          <fieldset
            disabled={readOnly}
            className="flex flex-col gap-4 overflow-auto px-4 pb-6"
          >
            <div className="rounded-lg border border-border/70 bg-secondary/35 p-3">
              <p className="text-xs text-muted-foreground">Default account</p>
              <p className="mt-1 tabular text-primary">
                {defaultAccount ? accountLabel(defaultAccount) : "Unassigned"}
              </p>
            </div>
            <div className="text-meta">
              <p>
                Financial department:{" "}
                {financialDepartmentName ?? "Not recorded"}
              </p>
              {legacyTeamName && (
                <p>Historical operating team: {legacyTeamName}</p>
              )}
            </div>
            <AccountSelect
              line={line}
              accounts={accounts}
              onChange={onOverrideChange}
              label="Row-level account override"
            />
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Business justification
              <Textarea
                className="min-h-24 border-border/80 bg-secondary/45 text-sm text-foreground"
                value={line.businessJustification}
                onChange={(event) =>
                  onTextChange(
                    line.id,
                    "businessJustification",
                    event.target.value,
                  )
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Risk if not funded
              <Textarea
                className="min-h-20 border-border/80 bg-secondary/45 text-sm text-foreground"
                value={line.riskIfNotFunded}
                onChange={(event) =>
                  onTextChange(line.id, "riskIfNotFunded", event.target.value)
                }
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Notes
              <Textarea
                className="min-h-20 border-border/80 bg-secondary/45 text-sm text-foreground"
                value={line.comments}
                onChange={(event) =>
                  onTextChange(line.id, "comments", event.target.value)
                }
              />
            </label>
          </fieldset>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function AccountSelect({
  line,
  accounts,
  onChange,
  label,
}: {
  line: BudgetAnnualFinancial;
  accounts: BudgetAccount[];
  onChange: (lineId: string, accountId: string) => void;
  label?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {label ? <span>{label}</span> : null}
      <select
        aria-label={label ?? `Account for ${line.id}`}
        value={line.accountOverrideId ?? "default"}
        className="h-8 rounded-lg border border-border/80 bg-secondary/45 px-3 text-sm text-foreground outline-none"
        onChange={(event) => onChange(line.id, event.target.value)}
      >
        <option value="default">
          Default:{" "}
          {accountLabel(
            accounts.find((account) => account.id === line.accountId) ??
              defaultAccountForWorksheet(line.worksheet, accounts),
          )}
        </option>
        {accounts
          .filter((account) => account.active)
          .map((account) => (
            <option key={account.id} value={account.id}>
              {accountLabel(account)}
            </option>
          ))}
      </select>
    </label>
  );
}

function MoneyInput({
  value,
  onChange,
  ariaLabel,
  testId,
}: {
  value: number;
  onChange: (value: string) => void;
  ariaLabel: string;
  testId?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current)
      ref.current.value = Number.isFinite(value) ? String(value / 100) : "";
  }, [value]);
  return (
    <Input
      ref={ref}
      data-testid={testId}
      aria-label={ariaLabel}
      defaultValue={Number.isFinite(value) ? String(value / 100) : ""}
      inputMode="decimal"
      className="ml-auto h-8 w-28 border-border/80 bg-secondary/45 text-right tabular text-sm"
      onChange={(event) => {
        const raw = event.target.value.replace(/[$,]/g, "");
        const valid = /^\d*(\.\d{0,2})?$/.test(raw);
        event.target.setCustomValidity(
          valid
            ? ""
            : "Enter a nonnegative amount with at most two decimal places",
        );
        if (valid && raw !== ".") onChange(raw);
      }}
    />
  );
}

function SmallNumberInput({
  value,
  onChange,
  ariaLabel,
}: {
  value: number;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <Input
      aria-label={ariaLabel}
      value={String(value)}
      inputMode="numeric"
      className="h-8 border-border/80 bg-secondary/45 text-right tabular text-sm"
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function CurrencyCell({
  value,
  warn = false,
}: {
  value: number;
  warn?: boolean;
}) {
  const formatCurrencyFromCents = useBudgetFormat();

  return (
    <td
      className={cn(
        "px-3 py-2 text-right tabular text-foreground",
        warn && "text-critical",
      )}
    >
      {formatCurrencyFromCents(value)}
    </td>
  );
}

function columnCountForWorksheet(worksheet: BudgetWorksheetType): number {
  switch (worksheet) {
    case "Software and SaaS":
    case "Professional Services":
      return 7;
    case "Travel":
      return 11;
    case "Organizational Dues":
      return 8;
    case "Training":
    case "Hardware":
    case "Conferences":
      return 6;
    default:
      return 1;
  }
}

function accountLabel(account: BudgetAccount): string {
  if (account.code || account.name) {
    return `${account.code} - ${account.name}`;
  }
  return `${account.code} — ${account.name}`;
}

function displayVendor(item: BudgetItem): string {
  return item.vendorId
    ? item.vendorId
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "Unassigned";
}

function parseDollarsToCents(value: string): number {
  if (!value.trim()) return NaN;
  const numeric = Number(value.replace(/[$,]/g, ""));
  return Number.isFinite(numeric) ? toCents(String(numeric)) : 0;
}

function worksheetTabLabel(w: BudgetWorksheetType) {
  return w === "Software and SaaS" ? "Software" : w;
}
function worksheetHeading(w: BudgetWorksheetType) {
  return worksheetTabLabel(w);
}
function findItem(line: BudgetAnnualFinancial, items: readonly BudgetItem[]) {
  return items.find((i) => i.id === line.budgetItemId)!;
}

function worksheetLabel(w: BudgetWorksheetType) {
  return worksheetTabLabel(w);
}
function defaultAccountForWorksheet(
  w: BudgetWorksheetType,
  accounts: BudgetAccount[],
) {
  return accounts.find((a) => a.defaultWorksheet === w) ?? accounts[0];
}

export function BudgetListControls({
  state,
  onNavigate,
  disabled,
}: {
  state: NonNullable<BudgetWorkspaceData["listState"]>;
  onNavigate: (changes: Record<string, string | undefined>) => void;
  disabled: boolean;
}) {
  const [search, setSearch] = useState(state.search);
  function navigate(changes: Record<string, string | undefined>) {
    onNavigate(changes);
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({ q: search.trim() || undefined, page: undefined });
  }

  return (
    <div className="flex flex-wrap items-end justify-between gap-2 rounded-lg border border-border/80 bg-card/95 p-2">
      <form className="flex items-end gap-2" onSubmit={submitSearch}>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Search worksheet
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-8 w-64"
            placeholder="Product, vendor, owner, or notes"
          />
        </label>
        <Button type="submit" size="sm" variant="outline">
          Search
        </Button>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Sort
          <select
            value={state.sort}
            onChange={(event) =>
              navigate({ sort: event.target.value, page: undefined })
            }
            className="h-8 rounded-md border border-border/80 bg-secondary/50 px-2 text-sm text-foreground"
          >
            <option value="order">Worksheet order</option>
            <option value="name">Name</option>
            <option value="amount">Amount</option>
          </select>
        </label>
      </form>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>
          {state.totalItems
            ? `${(state.page - 1) * state.pageSize + 1}–${Math.min(
                state.page * state.pageSize,
                state.totalItems,
              )} of ${state.totalItems}`
            : "No rows"}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || state.page <= 1}
          onClick={() => navigate({ page: String(state.page - 1) })}
        >
          Previous
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || state.page >= state.totalPages}
          onClick={() => navigate({ page: String(state.page + 1) })}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
