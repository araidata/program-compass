# Design system — Cobalt (Phase 3 checkpoint, 2026-12-03)

Authoritative visual and interaction conventions for the desktop interface. Technical boundaries stay in ARCHITECTURE; behaviour stays in FUNCTIONAL_REQUIREMENTS. Desktop only, 1280 px and above.

## Direction

Quiet, analytical enterprise software. Hierarchy comes from typography, spacing and alignment, not from boxes, colour or decoration. One accent colour marks primary actions, focus, selection and the "current" series. Semantic colours appear only for status, gap, risk, variance and progress, and never without text or a shape. Borders over shadows; the single shadow token is reserved for floating layers (popover, menu, sheet, palette, toast).

## Themes

- **Cobalt light** is the default. **Cobalt dark** is a separately tuned theme, not an inversion.
- Preference: Light · Dark · System, from the top-bar theme menu. Stored in the `pc-theme` cookie (one year). This is a viewer preference, not business data.
- The server renders `data-theme` and `data-theme-preference` on `<html>`, so there is no flash. An inline boot script (`src/lib/theme.ts`) resolves System from `prefers-color-scheme`.
- Tailwind dark variant: `&:where([data-theme="dark"], [data-theme="dark"] *)`.
- Print and PDF always use light tokens.

## Tokens (`src/app/globals.css`)

shadcn token names are kept so existing components resolve: `background`, `card`, `popover`, `muted`, `primary`, `accent`, `border`, `input`, `ring`, `sidebar-*`.

| Token family                                                  | Purpose                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| `primary`, `primary-hover`                                    | The accent: #2952CC light, #3D63DD dark fill                    |
| `foreground`, `muted-foreground`, `subtle-foreground`         | Text: primary, secondary (AA), tertiary                         |
| `hairline`, `border`, `hover`, `selected`                     | Rules, boundaries, row hover, selected row/nav                  |
| `positive` / `caution` / `critical` / `neutral` (+ `-subtle`) | Status only; `status-*` are aliases                             |
| `level-0…5`, `level-ink-0…5`                                  | Single-hue maturity ramp and readable ink on each step          |
| `target`                                                      | Target marker (near-black light, near-white dark)               |
| `chart-1…6`, `chart-investment-1…7`                           | Ordered categorical series; fixed investment mapping            |
| Pillar colours                                                | SecOps violet, SA&E teal, GRC rose; pillar tags and series only |

No component uses hex values, `bg-white` or light-only utilities. Un-migrated pages use the scoped `.legacy-workspace` wrapper (`src/app/styles/legacy-pages.css`), which is also tokenised so it works in both themes.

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
- Shell: 240 px sidebar (60 px collapsed rail), 48 px top bar, content `px-8 pt-6 pb-12`. Overview has a 1600 px soft cap; analytical tables use full width.
- Sections are separated by spacing plus a heading (`Section`); a bordered surface is used only for charts and tables. Cards are never nested.
- Density: 32 px controls, 28 px small controls, 36–40 px table rows.

## Shell and navigation

- Sidebar groups (sentence case): Overview · Assessment · Strategy · Resources · Reporting, with How to use and Settings in the footer. All 14 routes and labels are unchanged.
- Top bar: breadcrumb (group / page), search trigger (Ctrl/⌘K), Scope segmented links, planning-cycle select with "Capture cycle" popover, theme menu.
- Captured cycles show a slim read-only bar below the top bar with "Return to current assessment".
- Command palette (`src/components/shell/command-palette.tsx`): navigation plus records from the read-only `GET /api/search` (capabilities, initiatives, technologies, people, positions, requirements; 8 per type). Selecting a record opens its existing deep link with pillar and cycle preserved.
- Page guidance sits behind the "?" button in the page header.

## Components (`src/components/ui/`)

Button (default, outline, secondary, ghost, destructive, link), Tooltip, Popover, Menu, Badge and StatusDot, Kbd, Skeleton, Segmented, Toast (`notify`), ConfirmDialog, Sheet, Metric / MetricStrip / ProgressBar, Section, EmptyState, ErrorState, InlineNotice, SaveIndicator.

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
- Keyboard: Ctrl/⌘K palette; `/` focuses Capabilities search; in the assessment table 0–5 sets current, Shift+0–5 sets target, ↑/↓ move rows, Backspace clears, Enter opens detail; in the panel J/K step capabilities and Esc closes.
- Clicking the selected maturity level keeps it; clearing is explicit (the "—" cell or Backspace).

## Phase status

Phase 3 covers tokens, themes, shell, navigation, palette/search, Overview and Capabilities. Phases 4–5 (the remaining 11 pages, removal of `.legacy-workspace`, full QA at 1280/1440/1920/2560) are pending owner review.
