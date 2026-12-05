# Excel planning imports

Open **Data export & restore → Excel templates and upload** in the Reporting navigation section. Links from Capabilities, Deficiencies, Roadmap and Technology open the same workspace. Imports cover the Enterprise workspace across all pillars.

## Choose a workbook

- **Capability Planning**: Deficiencies, Improvements, Capability Links, Record Links and Labor. Add as many records as needed, one per row. An improvement can address multiple deficiencies and support multiple capabilities.
- **Technology**: Technologies, Product Options and Record Links. Includes lifecycle/deployment, ownership, coverage/utilization, dates, estimates, alternatives, dependencies, capability/responsibility/improvement links and selected products.

Choose **Blank template** to add records or **Export existing data for editing** to update existing records. Each workbook includes instructions, a field dictionary, examples and reference IDs. Examples are separate from the editable tables and are never imported. Teams, positions, objectives and responsibilities must already exist; budgets, separate financial cost lines and funding-scenario membership are outside these imports.

When using both workbooks, import Technology first and download its updated workbook to obtain the saved Technology IDs. Use those IDs in Capability Planning's Record Links. New-record keys resolve within their own workbook; they do not identify new records in a different file.

## Fill the template

1. Start data immediately below the headers on row 6. Keep headers, metadata, existing IDs and revisions unchanged. Dropdowns cover the first 1,000 data rows; additional rows are accepted.
2. For a new parent record, enter a unique **Record key**, such as `DEF-001`, `IMP-001` or `TECH-001`, and a title. Leave **Record ID** and **Revision** blank. Keys may contain up to 100 letters, numbers, dots, hyphens and underscores. Use the same key on link/detail tabs, even when the referenced parent appears later in the workbook.
3. For existing records, keep their ID and revision from the export. Use canonical capability codes and exact existing IDs from References; labels do not identify records. Position IDs distinguish identical titles.
4. On link/detail tabs, choose **Add/Update** or **Remove**. Include the existing source record's revision unless its parent row already includes it. Reciprocal links to existing deficiencies, improvements or technologies may also need **Target revision**, supplied in exports and References.
5. Blank cells preserve existing values. On a new record, blanks use the defaults documented in Instructions. Enter the exact marker `[[CLEAR]]` to clear an optional scalar value. Required fields cannot be cleared. Omitted rows or tabs preserve records and relationships; they never delete records.
6. Use Excel numbers, dates formatted as `YYYY-MM-DD` (or Excel dates), TRUE/FALSE, and uppercase three-letter currencies. Desired period is one desired completion quarter or year, such as `Q2 2027` or `FY2028`; put date ranges in start/completion dates and the description. Unknown amounts stay blank; zero is an explicit known amount. No formulas, formula results, hyperlinks, errors or rich-text cells are accepted in import tables. Workbook comments/notes are ignored and do not supply import instructions or records.

For example, add `DEF-001` and `DEF-002`, then `IMP-001`, `IMP-002` and `IMP-003`. Add Capability Links for the same capability code. Add two Record Links from `IMP-001`, relationship **deficiency**, to both deficiency keys. Its labor and costs are entered once, even though the improvement is shared.

Labor has one contribution per position or whole team per improvement. Positions must belong to the selected team and cannot be eliminated. Blank contribution dates inherit the improvement's dates. Breakdown hours replace summary hours; removing the final labor line clears synchronized summary demand. Product options have unique names, a maximum of 20 per technology, and one selected name matching an option exactly. Only the selected option replaces the technology estimate in incremental costs; alternatives are not summed as purchases.

## Preview and apply

Save as `.xlsx`, select it, and choose **Upload and preview spreadsheet**. The limits are 10 MiB and 20,000 populated import rows. The preview validates the complete resulting graph and rehearses persistence inside a rolled-back transaction. No business records change during preview.

Errors identify the worksheet, row and column. Correct the workbook, save it, select the corrected file and preview again. Every error blocks the whole batch. A valid preview shows creates, updates, and before/after values including removed links and detail rows. Review these before choosing **Apply reviewed spreadsheet**.

Apply commits all reviewed records together, including change history. A changed workspace, stale revision, expired preview (15 minutes), changed payload or already-applied preview is rejected. Refresh the export after a revision conflict. After success, download the updated workbook with saved IDs and revisions for future edits.

New-record keys are namespaced to the downloaded workbook. Reuploading unchanged new records does not create duplicates; editing an already-imported key requires a fresh editing export. Use a different key for a different new record. Authentication enforcement remains governed by the standing owner instruction; this feature uses the existing administrative permission boundary.

Technology also accepts Record type (unspecified/need/product), Procurement status (unknown/considering/evaluating/selected/purchased), Owning department ID, Paying department ID and Maintenance hours per month. Department IDs use existing team IDs from References. Maintenance is a nonnegative monthly planning estimate and does not automatically add capacity demand. Blank preserves existing data; explicit clear removes optional departments/hours. Purchase, deployment and portfolio baseline remain independent.
