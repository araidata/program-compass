# Design system — Meridian (2026-12-05; supersedes Cobalt)

Authoritative visual and interaction conventions for the desktop interface. Technical boundaries stay in ARCHITECTURE; behaviour stays in FUNCTIONAL_REQUIREMENTS. Desktop only, 1280 px and above.

## Direction

Quiet, analytical enterprise software. Hierarchy comes from typography, spacing and alignment, not from boxes, colour or decoration. One accent colour marks primary actions, focus, selection and the "current" series. Semantic colours appear only for status, gap, risk, variance and progress, and never without text or a shape. Borders over shadows; the single shadow token is reserved for floating layers (popover, menu, sheet, palette, toast).

## Themes

- **Meridian light** (cool grey canvas #e8ecf2, white surfaces, teal accent #0a7c8c) is the default. **Meridian dark** (navy #060a12 / #0b1220, cyan accent #22c7d9, after FinSec Ops) is tuned separately, not inverted. The workspace rail follows the theme: white with a hairline border, slate icons and a teal active state in light; ink navy (#050911) in dark.
- Preference: Light · Dark · System, from the top-bar theme menu. Stored in the `pc-theme` cookie (one year). This is a viewer preference, not business data.
- The server renders `data-theme` and `data-theme-preference` on `<html>`, so there is no flash. An inline boot script (`src/lib/theme.ts`) resolves System from `prefers-color-scheme`.
- Tailwind dark variant: `&:where([data-theme="dark"], [data-theme="dark"] *)`.
- Print and PDF always use light tokens.

## Tokens (`src/app/globals.css`)

shadcn token names are kept so existing components resolve: `background`, `card`, `popover`, `muted`, `primary`, `accent`, `border`, `input`, `ring`, `sidebar-*`.

| Token family                                                           | Purpose                                                                                    |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `primary`, `primary-hover`                                             | The accent: #0A7C8C light, #22C7D9 dark fill                                               |
| `foreground`, `muted-foreground`, `subtle-foreground`                  | Text: primary, secondary (AA), tertiary                                                    |
| `hairline`, `border`, `hover`, `selected`                              | Rules, boundaries, row hover, selected row/nav                                             |
| `positive` / `caution` / `critical` / `neutral` (+ `-subtle`)          | Status only; `status-*` are aliases                                                        |
| `level-0…6`, `level-ink-0…6`                                           | Single-hue teal maturity ramp and readable ink on each step                                |
| `target`                                                               | Target marker (near-black light, near-white dark)                                          |
| `chart-1…6`, `chart-investment-1…7`                                    | Ordered categorical series; fixed investment mapping                                       |
| `work-*` (8)                                                           | Strategy pages: who does the work; always beside a team name or column heading             |
| Pillar colours                                                         | SecOps violet, SA&E teal, GRC rose; pillar tags and series only                            |
| `roadmap-progress`, `roadmap-track`, `roadmap-done`, `roadmap-overrun` | Roadmap summary-line progress (pink), solid track, completed work and amber target overrun |

No component uses hex values, `bg-white` or light-only utilities. Every route is on the component system; the former `.legacy-workspace` wrapper is retired. `src/app/styles/pages.css` keeps only tokenised page-specific styles that have no shared component: page guidance, record-editor footers and the print-first leadership report pages (`.board-*`, `.report-*`).

## Typography

Inter Variable, bundled locally through `next/font/local`. Tabular numerals in tables, metrics and charts (`tabular` utility; default in tables).

| Token          | Size/line      | Use                                             |
| -------------- | -------------- | ----------------------------------------------- |
| `text-title`   | 20/28 semibold | Page title (h1)                                 |
| `text-section` | 15/22 semibold | Section heading (h2)                            |
| `text-body`    | 14/20          | Body                                            |
| `text-dense`   | 13/18          | Tables, controls                                |
| `text-meta`    | 12/16          | Labels, metadata, table headers (sentence case) |
| `text-metric`  | 24/28 semibold | Metric values                                   |
| `text-display` | 32/36          | Overview hero metric only                       |

## Layout

- 4 px grid. Radius: 4 sm, 6 md (controls), 8 lg (surfaces), 10 xl.
- Shell: fixed 72 px workspace rail, 52 px top bar, content `px-6 pt-5 pb-12`. Command has a 1600 px soft cap; analytical tables use full width.
- Sections are separated by spacing plus a heading (`Section`); a bordered surface is used only for charts and tables. Cards are never nested.
- Density: 32 px controls, 28 px small controls, 36–40 px table rows.

## Shell and navigation

- Workspace rail (`workspaces` in src/lib/navigation.ts): Command · Strategy · Domains · Plan · Resources · Finance, with Reports and Settings in the footer. A workspace with several pages shows them as underline tabs in the top bar (`Section navigation`); no route changed. The current page is `aria-current` in the rail, or in the tabs when present.
- Top bar: workspace title and section tabs, search trigger (Ctrl/⌘K), Scope segmented links, planning-cycle select with "Capture cycle" popover, theme menu.
- Captured cycles show a slim read-only bar below the top bar with "Return to current assessment".
- Command palette (`src/components/shell/command-palette.tsx`): navigation plus records from the read-only `GET /api/search` (capabilities, initiatives, technologies, people, positions, requirements; 8 per type). Selecting a record opens its existing deep link with pillar and cycle preserved.
- Page guidance sits behind the "?" button in the page header.

## Components (`src/components/ui/`)

Button (default, outline, secondary, ghost, destructive, link), Tooltip, Popover, Menu, Badge and StatusDot, Kbd, Skeleton, Segmented, Toast (`notify`), ConfirmDialog, Sheet, Metric / MetricStrip / ProgressBar, Section, EmptyState, ErrorState, InlineNotice, SaveIndicator.

Workspace primitives:

- `ui/table.tsx`: `DataTable` (bordered, horizontally scrollable wrapper with optional `caption`, `minWidth`, `tableClassName`), `Th`, `Td`, `Tr`, `RowHeader`, `EmptyRow`. Plain tables that cannot use the components (report tables, the skills matrix) use the `.pc-table` class, which carries the same rules: hairline rows, 12 px sentence-case muted headers, row hover, tabular numerals.
- `ui/toolbar.tsx`: `Toolbar` (controls left, actions right), `ViewTabs`, `SearchField`, `FilterSelect`, `Count`. `ViewTabs` defaults to `mode="tabs"` (tablist, arrow keys). Use `mode="toggle"` (a group of `aria-pressed` buttons, every one tabbable) where a view switch must stay a set of buttons, for example where accessible names or tests depend on button roles.
- `.pc-disclosure`: bordered `<details>` for secondary detail (sources, method notes, saved records).
- `src/lib/presentation/labels.ts`: `humanize()` turns stored values into sentence-case labels ("in-progress" → "In progress", empty → "—"). `stateTone()` maps record states to Badge tones: positive (completed, active, approved, funded, filled…), accent (in progress), caution (open, pending, conditional, vacant, at risk, blocked, unfunded), muted (cancelled, retired, deferred…), neutral otherwise (planned and proposed are neutral, not warnings).

Rules:

- Every autosaving surface uses `SaveIndicator` ("Saving…", "All changes saved", error text). Failed saves revert to the last confirmed value and raise an error toast.
- Metrics are typography in a hairline-divided strip. With `href` or `onSelect` they act as filters (`aria-pressed`).
- Empty states say what is missing and the one action that fills it. Unknowns render as "Not assessed" or "—", never 0.

## Visualisation (`src/components/analytics/visuals.tsx`)

Native SVG with tokens and an accessible text label or values table:

- `MaturityBar`: dot = current, vertical tick = target, hatched band = gap to close, dashed track = not assessed. `MaturityLegend` explains shapes.
- `StackedColumns`: 0-based axis, direct total labels, optional dashed marker (budget).
- `TrendLine`: solid observed, dashed projections, direct labels.
- `ValuesTable`: exact values in a disclosure.

## Interaction

- Motion 100–160 ms ease-out; removed under `prefers-reduced-motion`.
- Visible 2 px focus ring on every interactive element.
- Keyboard: Ctrl/⌘K palette; `/` focuses Domains search; in the assessment table 0–5 sets current, Shift+0–5 sets target, ↑/↓ move rows, Backspace clears, Enter opens detail; in the panel J/K step domains and Esc closes.
- Clicking the selected maturity level keeps it; clearing is explicit (the "—" cell or Backspace).

## Workforce Org Chart

The Org Chart extends Meridian inside Workforce: a compact department/leadership overview opens into focused pillar and team branches. Breadcrumbs, Explore and search provide direct navigation; disclosure buttons reveal or collapse children. Position selection opens organizational context and highlights saved reporting lines between visible nodes. Solid orthogonal connectors mean organizational placement; dashed accent connectors mean saved reporting. The existing position editor remains the edit destination when permitted.

Use existing Inter typography and theme tokens for canvas, surfaces, borders, text, selection and focus in both themes. Diagram objects use restrained borders, with accent reserved for leadership, department outlines, selection and reporting; the search popover uses the existing floating-layer shadow. No separate chart palette or theme is introduced.

Canvas navigation supports background drag, arrow-key pan, Ctrl/⌘ + scroll and +/− zoom, plus visible zoom/Fit controls. Home and Fit fit both dimensions; focused branches initially fit width to retain readable type and allow vertical scrolling. Zoom is bounded to 20–150%; Fit never enlarges above 100%. Tab reaches labelled controls and position buttons; disclosures expose expanded state, selections expose pressed state and all controls retain visible focus rings. Search Escape clears the query. State colour also has text; colour transitions run only when reduced motion is not requested. Desktop widths remain 1280 px and above.

## Solution Design diagrams

Architecture diagrams are built in the native Design canvas (`src/components/design/`): swim lanes as columns, zones as trust or hosting boundaries, typed components, toned and labelled lines. They are never standalone dashboards or prototypes.

Readability is a release requirement for every diagram page, new or changed (owner, 2026-12-18):

- Every line can be followed from end to end. It never runs under a box, note, box badge ("New", "Partial today") or zone/lane heading. Two lines never share a stretch unless they leave or enter the same box (a bus).
- Direction is unambiguous: each arrowhead is visible, not covered by a label, badge or other box, and enters its box on a side that has room for it.
- Each label sits on its own line, in open space, and covers no box, note, badge, heading, other label or arrowhead. Labels are short (about 30 characters); longer explanations go in a note or the doc pages.
- Lane rows leave enough space between boxes for a line and its label (at least about 60 px where a labelled line runs between them). Space the lane out rather than squeeze a label in.
- Motion is used sparingly, for the main path a reader should follow: numbered (step) lines carry a moving dash when the canvas play/pause switch is on, and stay solid when it is off. Number only the path a reader should follow, not every line.
- Check before delivery: open each page in the app at 1280 px or wider, in light and dark, and look at a screenshot. The checker and optimiser used for the 2026-12-18 fix (`output/solution-design/readability/`, git-ignored) measure the rendered page and report labels on boxes, hidden arrowheads, lines under boxes or badges and overlapping lines.

## Page patterns

- Workspace pages open with the page header (title, scope, description, related links as header actions), a `MetricStrip` of the decision figures, then one `Toolbar` with the view switch, filters and actions, then the content.
- Roadmap shows a true timeline (bars across five years, directional years shaded) alongside the list and gap-coverage views. Technology adds an alternatives comparison and an existing coverage/overlap matrix.
- Roadmap (2026-12-08): a six-metric summary strip; objective summary lines (solid track, pink delivered share, target flag, amber hatched overrun) that expand into one named 12 px bar per improvement; pillar colour carries ownership, fill carries state (solid planned, darker track with elapsed share in progress, stripes awaiting schedule, grey complete). Light pillars are violet #7c5cf0, cyan-blue #1ea5c4, pink #e0559a; dark pillars are #a08bf0 / #4cc4bc / #e07aae. Pink is limited to objective progress and GRC; no green status text on Roadmap.
- Leadership reports restyle screen chrome only. The print layout (`.board-page`, executive board brief) is unchanged; report table cells break long tokens (source hashes) so no section scrolls horizontally at 1280 px.

## Phase status

Phases 3 and 4 are complete: tokens, themes, shell, navigation, palette/search, and all current routes on the component system, with `.legacy-workspace` retired. Phase 5 (systematic QA at 1920/2560, axe scan, print/PDF re-inspection) remains.

Maintenance & Renewals (2026-12-10) follows the approved demo, superseding the FinSec Ops register: a year total with stage bar and month chart, then one in-place editable list (Track) or all twelve fields as columns (Spreadsheet). Styles are scoped to `.rn` in app/styles/renewals.css. Stage colours always appear beside the status name.

Planning & Funding follows the approved demo in outputs/scenario-demo: a scenario list, a three-tab editor that saves on its own, and Compare. Its styles are scoped to `.scn` in src/app/styles/scenarios.css.

The initiative panel reads and edits in one wide sheet. Reading order is facts, outcome, planning considerations, dependencies, with delivery teams alongside. Editing keeps every field visible in named sections with a section list, per-section Edited markers and a discard confirmation.
