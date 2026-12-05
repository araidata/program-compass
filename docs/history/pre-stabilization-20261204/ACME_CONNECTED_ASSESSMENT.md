# Acme connected assessment correction — 2026-12-03

The owner rejected the earlier source-model-only implementation. This review supersedes its claim that an imported JSON model alone completed the assessment. The unchanged Markdown specification governs; the JSON provides structured inputs. Acme now uses the existing program assessment and planning modules.

## Where information belongs

| Planning decision                                        | Existing destination              | Persisted content                                                                                                                         |
| -------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| What the organization needs to protect and prioritize    | Business Context                  | Profile, six objectives, four planning threats and capability links; likelihood/impact remain unknown                                     |
| Which people and reporting arrangements to propose       | Workforce                         | 11 reconstructed slots, six proposals and seven conditional slots, position reporting, salary/benefits, individual investment cases       |
| What work is retained or shared                          | Responsibilities & issues         | Four original SOF responsibilities and six proposed contributions linked to positions/capabilities                                        |
| What demand/capacity evidence is missing                 | Workload & capacity               | Six demand collection entries with unknown quantities; proposed coverage decisions and linked position cases; no invented actual capacity |
| Which technologies already contribute or need evaluation | Technology                        | 28 reported/planned/discussed technology/service records with proposed capability/responsibility links; prices and deployments unverified |
| What to fund and when                                    | Roadmap; Five-year plan & funding | Six initiatives and five independently editable funding alternatives; first three years detailed, years four/five directional             |
| What was assessed at a point in time                     | Global Planning cycle             | Current name Acme, immutable global Acme capture, and full pre-import workspace preservation capture                                      |
| What assumptions came from the supplied files            | Secondary source disclosure       | Original source text, structured assumptions and separate sensitivity calculations; not the primary program assessment                    |

## Individual staffing cases

Each proposed position has a separate strategic need, current coverage and boundaries, contribution, alternatives/deferral, missing evidence and expected decision outcome. These are planning cases, not proof of a measured requirement.

| Proposal                                | Decision context and evidence gate                                                                                                                                                                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deputy CISO                             | Tactical management/continuity and SAE oversight while CISO retains enterprise strategy, executive duties, incident authority and AI Risk Officer accountability. Validate management span, delegated work and leadership capacity.                            |
| Principal Enterprise Security Architect | Protect current/target-state architecture, patterns and roadmaps from reactive review demand. Validate strategic deliverables, project demand and the retained architect's allocation.                                                                         |
| Application Security Engineer           | Establish secure SDLC, application/API/pipeline assurance and developer enablement while development retains remediation. Inventory applications, developers, testing and backlog; the source's illustrative 3,000 hours does not validate one FTE's coverage. |
| AI Governance & Risk Lead               | AI inventory/policy/assessment and oversight support while preserving regulatory GRC services and CISO risk accountability. Validate adoption, complexity and shared committee/provider effort.                                                                |
| Combined Cloud & Data Security Engineer | Assess overlapping cloud identity/workload/posture and discovery/classification/DLP work before splitting Cloud and Data roles. Validate inventories, integrations, current-tool use, skills and distinct backlog.                                             |
| AI Security Engineer                    | Implement/test model, agent, runtime and data-leakage controls; timing changes with adoption/exposure. Validate technical control scope, governance boundary and managed-service alternatives before commitment.                                               |

Conditional 18–20 and 21–24 alternatives carry trigger-based roles separately. They contain no automatic hiring dates or included conditional position costs. Additional proposed/conditional position saves require a justification. No fourth pillar or separate GRC product is introduced.

## Cost and evidence boundaries

Reported annual security budget is $7,956,274. Source scenarios use this aggregate once instead of adding existing salary/tool/service lines again. New salary costs derive from editable annual salary × FTE × (1 + incremental benefit rate), and scenario timing/escalation derive from editable financial methods. The initial first-year incremental salary/benefit estimate is $695,500; the source's full six-role annualized estimate is $1,319,500 before later timing/escalation changes. These figures exclude independently unestimated initiative overhead and unselected technology procurement. Zero placeholder overhead estimates do not establish zero implementation cost.

Unresolved inputs: HR reconciliation of the reported 11-versus-12 description; authorized positions/incumbents; actual service volumes/hours, skills and available capacity; verified provider contribution and shared allocations; deployment/utilization/license costs; product identity for Nomic IPS; actual fiscal boundaries; salary/benefit/escalation validity; tool options and overlaps; funding/leadership approval. The source supplies no new capability maturity observations. Existing observations retain their provenance and are not relabeled as source measurements. Preferred 17 remains a planning scenario subject to this evidence.

## Preservation and verification

Additive migrations preserve existing rows. The transactional importer records provenance, captures the previous workspace, and never overwrites subsequent user edits on rerun. Existing source-model functionality remains available; changing its sensitivity inputs does not silently update the main assessment. Self-reporting relations and default-scenario uniqueness participate in relational restore validation.

Verified application f28baf1 in Production (deployment dpl_F2cQ6KJAtgXdGcwj4tM6FX7rSmSX): named current Acme and global Acme capture, all connected records, first-year budget reconciliation, unchanged prior people/capability ownership, 14 desktop routes, zero page errors/API writes. Credential-free required checks and 59 units pass; focused desktop acceptance passes across 15 cases and corrective reruns; isolated migration replay/exact relational restore passes. Screenshots inspected. PROJECT_STATUS records precise boundaries. Organizational measurements, approvals and price verification remain outstanding; they are not fabricated to obtain acceptance.
