# Capability assessment revision — 2026-12-03

The owner-approved revision supports the strategic objective of identifying cybersecurity deficiencies and choosing capability, resource and technology investments. Coverage, current exposure, planning priority and planning decision are independent judgments. No risk matrix, component maturity, compliance testing, automatic staffing request or financial commitment is introduced.

## Model and editing

The standard database catalogue contains 44 capabilities: Govern 9, Identify 7, Protect 19, Detect 5 and Respond & Recover 4. Codes are internal Program Compass identifiers. Names, descriptions, display function and ownership are editable. The supplied scopes initialize optional components; Privileged Access, Enterprise Architecture and AI Agent Security use the owner's expanded examples. AI governance, runtime usage, model development and agent security remain separate capabilities.

Current and target maturity use the exact owner-approved six definitions in `src/lib/domain/maturity.ts`. Zero means Nonexistent. Null means Not Assessed and contributes neither zero nor a denominator to maturity averages. Gap is target minus current, with positive, zero and negative results reported separately. Targets are not preassigned. Coverage is optional, qualitative and independent of maturity; risk and priority retain their different meaning. Business rationale and intended action are separate from maturity observations.

Existing accountable-person and organizational-function references remain intact. Functional owner, optional primary function for shared ownership, supporting functions and operational team describe accountability/execution without manufacturing organizational records. Component records have stable IDs, name, optional description, status and optional notes. Their array order persists in PostgreSQL JSONB on Capability; API/import validation rejects duplicate IDs or extra component assessment fields. They participate in the capability save transaction, capture and relational export. Users may add, edit, remove or reorder components without scoring every component.

The assessment, cards, gaps, analysis and detail views no longer contain KPI assessment controls. KPI rows, APIs, observations and history remain. Management reporting includes the preserved legacy SOC KPIs, and the Overview KPI link leads to that report. The revised detail view links real framework mappings and existing planning/context relationships. No additional top-level planning module was added.

At supported desktop widths, all nine main columns fit using retained current-rating buttons, a compact target selector and compact qualitative labels with full definitions in tooltips/accessible option names. The detail view retains full maturity selectors and full assessment labels. Current and target both support explicit unassessed selection and genuine zero.

## Explicit migration map

The left column refers to the original 30-capability catalogue. Every mapped row retains its original database ID and all relationships. Code moves occur through a temporary namespace to avoid collisions. Original snapshots and captured datasets are never rewritten. Existing descriptions, rationale, person/function ownership and customized names remain; canonical names replace matching original default names only. Every original row has a `catalogue.revised` event containing its full prior assessment.

| Original code | Revised code    | Disposition                                                                        |
| ------------- | --------------- | ---------------------------------------------------------------------------------- |
| GV.01         | GV.01           | Governance; assessment retained with original scale provenance                     |
| GV.02         | GV.02           | Data governance; assessment retained                                               |
| GV.03         | GV.03           | Policy and standards; reassess changed scope                                       |
| GV.04         | GV.04           | Resource and financial planning; assessment retained                               |
| ID.01         | ID.01           | Asset inventory and visibility; assessment retained                                |
| ID.02         | ID.02           | Risk assessments; reassess the former combined scope                               |
| ID.03         | ID.05           | Threat intelligence; assessment retained                                           |
| ID.04         | GV.07           | Third-party/supply-chain risk; assessment retained                                 |
| PR.01         | PR.02           | Endpoint; reassess the former endpoint/mobile scope                                |
| PR.02         | PR.04           | Network; assessment retained                                                       |
| PR.03         | ID.07           | Vulnerability management; assessment retained                                      |
| PR.04         | PR.07           | Hardening; assessment retained                                                     |
| PR.05         | PR.08           | Encryption; assessment retained                                                    |
| PR.06         | PR.03           | Mobile; assessment retained                                                        |
| PR.07         | PR.11           | Physical/environmental; assessment retained                                        |
| PR.08         | PR.05           | IAM; reassess after privileged-access separation                                   |
| PR.09         | PR.09           | Data security/loss prevention; assessment retained                                 |
| PR.10         | PR.10           | Awareness/training; assessment retained                                            |
| PR.11         | ID.06           | External exposure; reassess expanded brand-protection scope                        |
| PR.12         | PR.12           | Application Security/DevSecOps; reassess expanded scope                            |
| PR.13         | PR.13           | Cloud; assessment retained                                                         |
| PR.14         | PR.15           | IoT; assessment retained                                                           |
| PR.15         | PR.14           | SaaS; assessment retained                                                          |
| PR.16         | PR.16           | OT/ICS/SCADA; assessment retained                                                  |
| PR.17         | PR.17           | AI usage/runtime; reassess former broad AI scope                                   |
| DE.01         | DE.01           | Telemetry/logging; assessment retained                                             |
| DE.02         | DE.02           | Detection/monitoring; assessment retained                                          |
| RR.01         | legacy-30:RR.01 | SOC archived, excluded from current assessment totals; links/KPIs/history retained |
| RR.02         | RR.01           | Incident response; assessment retained                                             |
| RR.03         | RR.03           | Continuity/disaster recovery; assessment retained                                  |

Fifteen new, unassessed capabilities: GV.05, GV.06, GV.08, GV.09, ID.03, ID.04, PR.01, PR.06, PR.18, PR.19, DE.03, DE.04, DE.05, RR.02 and RR.04. Newly separated capabilities do not inherit broad ratings. Existing broad links remain on their surviving ID; organization review must determine additional applicable relationships. The retired SOC can be opened from Preserved legacy records. It does not contribute an extra standard assessment.

Seven migrated assessments reset to Not Assessed: GV.03, ID.02, PR.02, PR.05, ID.06, PR.12 and PR.17. Their current/target/review observation is preserved in history; the live rating is cleared and review state returns to draft. Together with the fifteen additions, **22 capabilities initially require manual reassessment**. A subsequent explicit current-maturity assessment clears the flag; changing confidence or review status alone does not. Retained ratings disclose their original scale version and are not claimed to have been assessed against the new definitions.

## Database operations and compatibility

Four additive migrations: `202612030003_capability_revision` adds planning/ownership/component/archive fields, preserves assessments and moves/creates catalogue records; `202612030004_capability_scale` appends the approved method version and expands maturity bounds; `202612030005_preserve_local_capabilities` retains nonstandard user codes even when the original default catalogue label was used; `202612030006_fresh_catalogue_bootstrap` leaves schema-only replay empty for exact restore, with the foundation seed establishing the revised catalogue on fresh installations. The last migration only removes pristine generated placeholders when no organization has been initialized; it leaves initialized workspaces untouched. Capability, requirement-maturity and annual-target bounds allow 0–5; skills and unrelated priority/likelihood/impact scales retain their existing meaning.

Migration history runs once through Prisma. Seeds are repeatable, retain edits and do not reattach old catalogue KPIs to reused display codes. A custom record occupying a required standard code stops migration rather than being overwritten; an operator must resolve that explicit conflict, retaining any already-applied additive history. Nonconflicting local records remain additional local records, not additions to the 44 standard entries. Historic methods/captures remain immutable. New captures include the new fields and preserved legacy records. Relational exchange requires the matching migrated schema and validates native text-array ownership fields; older captures remain readable without fabricating absent fields. Management component reporting lists assessed or annotated components, with omitted entries explicitly disclosed as Not Assessed; relational export retains every component.

Development migration verification compared every unaffected business table before/after and found byte-equivalent contents, including all 60 KPIs, three preexisting captures, staffing and funding. All original capability IDs, notes and ownership references remained. Production migrations and deployment are excluded from this request. See PROJECT_STATUS for the final verification ledger and any outstanding acceptance limits.

Aaron subsequently requested push to main, superseding that initial deployment boundary. Application `56ad60a` was published through the existing native workflow; Vercel reports success and fresh read-only production acceptance passes the 44-entry catalogue, preserved original IDs/owners/target dates, intended rating resets, KPI/capture/resource continuity and all 14 desktop routes. PROJECT_STATUS records the exact release and evidence boundaries.
