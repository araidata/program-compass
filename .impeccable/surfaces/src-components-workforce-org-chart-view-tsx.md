---
version: 1
slug: "src-components-workforce-org-chart-view-tsx"
primary_target: "src/components/workforce/org-chart-view.tsx"
related_targets: ["src/app/styles/org-chart.css"]
---

# Workforce hierarchy audit and Org Chart

Objective: understand the IT organization and review each pillar/team clearly. Planning decision: identify organizational owners and collaborators without changing delivery capacity or scenario assumptions.

## Scope and evidence

Audit both live environments against a freshly parsed source workbook and row identities from the verified import; preserve Security and all planning/leadership links. Initial audit: both already contain all 33 Courts/Justice/Law Enforcement positions under the correct five teams, and all non-security pillars roll up to Information Technology. Correct only actual proven mismatches; never fabricate a correction.

## Direction contract

THESIS: a legible organizational atlas, beginning with executive leadership and distinct pillar branches, then revealing one working area. Avoid a wall of 130 equal boxes.

OWN-WORLD: inherit Meridian's Inter typography, quiet neutral canvas, token-based white/navy surfaces, teal focus accents and fine orthogonal connectors. Entity cards are diagram objects, not a dashboard tile grid.

STORY: see who leads each department, choose a pillar, open a team, review its positions and trace saved reporting relationships. Solid lines represent organizational placement; dashed lines represent saved position reporting.

FIRST VIEWPORT: compact department/executive cards above connected pillar branches, generous separation between the two departments, a small exploration toolbar and canvas navigation. Focused pillar and team views keep the type readable. Zoom, fit and keyboard/drag pan remain visible.

FORM: code-led, deterministic HTML/SVG chart projection inside the existing Workforce tab surface; local extension, no concept seed required. Reuse existing data and editor. The optional opening-view preference defaults to the compact overview until answered.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance. For this extension, existing DESIGN_SYSTEM.md and tokens remain visual authority; no replacement visual world or shipping raster is introduced.

## Implementation and validation

- [ ] Fresh source audit and backup receipts; correct only established non-security placement errors, Development before Production.
- [ ] Test immutable chart projection, unique position placement, multiple departments, leadership, focus/collapse, reporting and missing placements. Implement deterministic layout without dependencies or persistence.
- [ ] Add Org Chart tab with expandable groups, pillar/team focus, selected-position context, zoom/fit/drag and keyboard navigation; preserve the other views and captured read-only data.
- [ ] Run targeted units, credential-free verify and affected/broad desktop checks. Inspect actual overview, Courts focus and team screenshots in both themes at 1280+; one bounded correction pass. Run Impeccable detector and independent finish review.
- [ ] Record reconciliation and verification, release the matching verified UI, check live views and update concise handoff/status.
