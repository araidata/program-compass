# Program Compass — Acme County cybersecurity workforce and operating model

## Codex implementation instructions
Use this specification and the accompanying JSON as seed data for the existing Program Compass application. Inspect the repository, existing schema, UI conventions, authentication, migrations and persistence before changing anything. Extend the existing organization structure, workforce, capability, resource and three-/five-year planning features; do not recreate the application or introduce a separate compliance application. Reuse existing components and tables where practical. Persist records in the existing database; do not hard-code the display. Preserve existing data and avoid destructive migrations. Use Acme County exclusively. No external data sharing. Do not treat any proposed role, salary, benchmark or workload as approved or verified. Keep current, proposed, forecast and actual records distinguishable. If the existing schema conflicts with the supplied model, adapt it minimally and document the mapping. All calculations must derive from editable inputs. Provide tests for totals, scenario isolation, validation, persistence and migration safety. Do not fabricate actual workload or source citations.

## Organization profile
Acme County is a large local government with decentralized elected and departmental authority, centralized cybersecurity governance, and distributed technical execution. Planning profile: eighth-largest county by population (reported, unverified), approximately 2.6 million residents, 7,000–7,500 technology users, 9,000 endpoints, 800 servers, 40+ departments/elected offices, approximately 130 IT personnel (unverified), approximately $1.5 billion annual tax revenue protected. Critical services operate 24/7/365. Scope includes Sheriff, jail/detention, courts, district attorney, public defender, constables, juvenile justice, medical examiner/forensics, elections, emergency management, tax and finance, public health, HR, procurement and administration. Sensitive criminal justice, healthcare, payment, educational and victim/vulnerable population data are in scope. Regulatory drivers include CJIS, HIPAA, PCI DSS, FERPA, Texas statutory and contractual obligations; NIST SP 800-53 is a control alignment framework, not itself a universal legal requirement. AI governance and security are emerging enterprise obligations. Hybrid on-premises, AWS Commercial/GovCloud, Azure, OCI and SaaS; AD and Entra ID.

## Governance and operating model
CISO reports to Chief Privacy Officer and also serves as AI Risk Officer. Security & Compliance Committee is enterprise risk acceptance authority as applicable; voting membership County Administrator, Assistant County Administrator, CPO, CIO, CISO; non-voting SCM, Legal, Risk, HR; quarterly meetings with minutes. Preserve existing governance delegations; do not infer Deputy risk acceptance authority. Three pillars: Security Operations (SecOps), Security Architecture & Engineering (SAE), Governance Risk & Compliance (GRC). Architecture and Engineering are separate disciplines within SAE. SecOps identifies and prioritizes operational risk; Architecture designs; Engineering implements and validates; GRC governs and provides assurance; CISO owns strategy and accountability. IT Operations administers general infrastructure, firewalls, IAM and patch deployment; Cybersecurity sets security requirements, oversees and audits, owns dedicated security platforms and response direction. Application teams own code and remediation; business/control owners supply evidence and execute assigned actions. External MDR provides continuous monitoring/initial investigation; external IR provides surge capacity; internal team retains authority and context. This is not an internally staffed 24/7 SOC. Do not conflate firewall policy design/oversight with operational firewall administration.

## Staffing baseline and scenarios
Baseline 11 FTEs is a reconstructed planning model, not verified authorized or filled headcount. A separate prior description cited 12; reconcile with HR roster. Do not mark roles filled or vacant without evidence. The preferred target is 17 FTEs, not a validated requirement. Minimum expansion is 14 (Deputy CISO, Principal Enterprise Security Architect, Application Security Engineer). Add AI Governance & Risk Lead, Senior Security Engineer — Cloud & Data Security, and AI Security Engineer to reach 17. Preserve three pillars and no new management silos. The earlier 24-person model is superseded as the default; 18–20 and 21–24 are conditional scenarios only. Do not automatically hire or schedule conditional roles.

| Function | Baseline | Immediate | Target |
|---|---:|---:|---:|
| Leadership | 1 | 2 | 2 |
| SecOps | 4 | 4 | 4 |
| SAE | 3 | 5 | 7 |
| GRC | 3 | 3 | 4 |
| Total | 11 | 14 | 17 |

Illustrative phased plan (timing is proposed, not approved): FY2027 +3 =14; FY2028 +2 (AI Governance Lead and Senior Cloud/Data Engineer) =16; FY2029 +1 (AI Security Engineer) =17; FY2030–31 hold 17 as a placeholder and reassess annually. Accelerate or defer AI hires based on adoption and exposure. No automatic growth beyond 17.

## Role rationale and scope
- CISO / AI Risk Officer (1): strategy, executive relationships, risk governance, funding, incident command, accountability, AI risk leadership.
- Deputy CISO (1 new): cross-functional execution, roadmap delivery, tactical allocation, service performance, personnel/vendor oversight, continuity, delegated representation and deputy incident command. SecOps and GRC managers generally report to Deputy; Deputy initially oversees SAE directly, Principal Architect is technical lead. CISO retains accountability and direct access; no automatic risk acceptance delegation.
- SecOps (4 unchanged): Manager (1) readiness, response, MDR oversight, escalation, metrics and priorities; Senior Analysts (2) advanced investigations, hunting, detection and response redundancy; Analyst (1) triage, phishing, routine investigations and reporting. Share detection/automation with existing staff and MDR; do not assume automation eliminates labor.
- SAE (7 target): Principal Enterprise Security Architect (1 new) protected capacity for current/target state, reference architectures, standards, three-/five-year roadmaps, lifecycle, Zero Trust, architectural debt and emerging technology. Security Architect (1 existing) project reviews, vendor design, threat models, requirements and implementation guidance. Security Engineers (2 existing) implementation, upkeep, vulnerability scanning, remediation validation and integrations. Senior Security Engineer — Cloud & Data Security (1 new) shared cloud posture, workload protection, cloud identity, DLP, discovery, classification, access monitoring, data posture and integrations.
- Application Security Engineer (1 new within SAE): secure SDLC, SAST/DAST/SCA, API security, SBOM/dependency integrity, CI/CD, secrets, testing, developer enablement, WAF assurance, vulnerabilities, AI-generated code and third-party application assurance. Development teams remediate code. Architecture supports design reviews; prioritize coverage by risk; use automation and external testing where justified.
- AI Security Engineer (1 new within SAE): runtime guardrails, prompt injection/data leakage defenses, adversarial testing, model supply chain, telemetry, incident readiness and technical tooling. Share AI design, threat models, agents, RAG, model/vector security, agent identity and MCP integration requirements with Architecture, AppSec and SecOps; avoid double-counting.
- GRC (4 target): Security Compliance Manager (1 existing) governance, policy, regulatory oversight, audit, risk and reporting; Senior Compliance Analyst (1 existing) complex assessments, assurance, vendor/audit support; Compliance Analyst (1 existing) evidence, registers, exceptions and reporting. AI Governance & Risk Lead (1 new) program, risk methodology, policies, complex assessments, committee support, regulatory monitoring, AI/agent inventories, lifecycle monitoring, evidence, vendor reviews, shadow AI and risk reporting. Share administrative work with GRC and OneTrust; distinguish privacy/impact assessment from technical testing; no automatic approval authority. Preserve existing CJIS/HIPAA/PCI/FERPA workload.

## Conditional hiring triggers (not part of 17-FTE target)
| Role | Trigger |
|---|---|
| Security Architecture & Engineering Manager | Deputy technical oversight displaces enterprise program leadership |
| Second Application Security Engineer | Application testing and developer support exceed available capacity |
| AI Security Architect | AI design and threat modeling exceed shared architecture capacity |
| AI Risk & Compliance Analyst | AI assessments and lifecycle monitoring exceed governance capacity |
| Data Security Engineer | Data security workload exceeds shared engineering capacity |
| Detection & Automation Engineer | Detection and automation backlog exceeds internal and MDR capacity |
| Third-Party Risk Analyst | Vendor assessment demand exceeds GRC capacity after automation |

Require measured/forecast demand, allocated capacity, service impact, alternatives, funding and approval before adding any role. No invented threshold or automatic approval; user defines sustained backlog, SLA and capacity thresholds. Shared responsibilities must have named owners and realistic allocations. Evaluate 18–20 and 21–24 only by selecting justified conditional roles; 24 is an illustrative ceiling, not a recommended target.

## Technology and workload context
Rapid7 InsightIDR/MDR/IR and InsightVM; SentinelOne Singularity Complete, Identity, Watchtower IR; Mimecast; KnowBe4 and PhishER; Absolute; BitLocker; Delinea; Cisco ISE and Secure Client; Palo Alto NGFW/Panorama; FireMon; Nomic IPS; Zayo DDoS; Microsoft Purview; Tanium; OneTrust Tech Risk & Compliance, TPRM and AI Governance; Varonis planned; SentinelOne Prompt Security and Cortex AIRS discussed as AI controls, verify deployment; cloud security platform under reevaluation. Do not represent planned tools as operational. Reported quarterly volumes: 30+ billion events, 12,000 alerts, 500 investigations; annualized 48,000 alerts and 2,000 investigations, not all internal workload. Track provider contribution and avoid counting raw events as manual labor.

## Capacity and justification model
Use editable annual productive hours: gross 2080 less holidays 96, vacation 120, sick/unplanned 64, training 80, admin/meetings 220 = 1500. This is illustrative, not measured. Per role and capability: annual demand = volume × hours per activity + fixed annual hours; net internal demand = demand minus verified external service hours (never below zero); required FTE = net demand / productive hours. Track measured/forecast/illustrative status, period, source, confidence, owner, shared allocations and dependencies. Avoid double counting project reviews, threat models, vendor/AI assessments and overlapping provider work. Round staffing needs only after aggregating compatible work, and separately account for coverage, leadership, redundancy, surge and skill constraints. Baseline total capacity 16,500 hours including CISO; 15,000 across pillars. 12 added non-deputy positions provide 18,000 theoretical hours; Deputy adds leadership capacity, not 1,500 transactional service hours. Record actual/forecast backlog, SLA, throughput, risk exposure and strategic roadmap delivery. Proposed 17 is a capability-based planning scenario, not a measured requirement; 24 is conditional only.

Workload drivers to collect: project and vendor reviews, architecture reactive/strategic split, applications/developers/APIs/pipelines, cloud accounts/subscriptions/workloads, AI use cases/vendors/models/agents and assessment hours, sensitive repositories, vendor assessments, engineering backlog/age, platform maintenance, audit evidence, roadmap delivery, detection/hunting and IR hours. Architecture example 3,000 annual hours: project reviews 80×12, vendor 60×6, threat models 20×16, reference architectures 12×40, planning 4×120, debt 200, research 200. AppSec example 3,000: assessments 60×16, threat models 20×16, CI/CD 15×24, vulnerability analysis 400×1.5, tooling 320, developer enablement 240, pentest coordination 10×20. AI governance example 3,000: use cases 100×12, vendors 50×8, high-risk impacts 20×24, inventory 240, policy 200, committee 240, assurance 240. All illustrative demand sensitivity examples, not measured data. The 3,000-hour AppSec and AI governance examples would exceed one dedicated FTE at 1,500 hours; do not treat them as default demand or assume shared personnel can cover the shortfall. Validate scope, forecast volumes, provider contributions and shared capacity before adding staff.

Deputy justification: measure CISO tactical hours, strategic hours, decisions bottlenecked, delayed strategic initiatives, stakeholder demands, vendor/management hours, AI leadership hours, roadmap completion, delegation and absence coverage. Illustrative CISO target time: strategy 25%, executive engagement 20%, risk/governance 20%, AI risk 15%, finance 10%, organizational leadership 10%. Deputy owns delivery and coordination; CISO retains strategy, executive risk, funding, governance, AI leadership and major incident command. Leadership continuity and succession are separate from workload ratios.

## Financial model and benchmark caveats
Reported planning inputs FY2027: IT $97,460,316; security $7,956,274; salary line $2,076,956; residual $5,879,318. Validate against source budget; prior figures were not independently verified. Current security/IT 8.16%, salary/security 26.1%. Calculate additional salary and loaded cost from JSON role data, using editable 30% benefits/overhead. Earlier narrative contained arithmetic errors; use computed values rather than prior totals. Distinguish fixed IT denominator vs expanded denominator, salary-only vs total compensation, existing benefits treatment, and recurring personnel vs incremental tooling/training. Calculate users/FTE, endpoints/FTE, servers/FTE, departments/FTE, FTE/1000 users, security/IT headcount, spending/user and endpoint. Default users 7500. External benchmark claims from earlier conversation are UNVERIFIED: IANS/Artico 2026 $1–10B commercial revenue cohort 8–34 FTE interquartile, mean 33; Deloitte–NASCIO 2024 state government bins 1–5:4%, 6–15:31%, 16–25:20%, 26–50:29%, 51+:16%; IANS 2025 security/IT 10.9%, staff compensation 39%, software 29%, outsourcing 12%. Do not present as verified or rely on them for automatic staffing recommendations. Commercial revenue is not tax revenue; state government is not county government; scope and cost definitions differ. Source leads: https://www.ians.com/blog/how-security-organizations-are-evolving-5-key-findings-for-cisos and https://www.deloitte.com/us/en/insights/industry/government-public-sector-services/2024-deloitte-nascio-cybersecurity-study.html . No verified comparable county benchmark available. Require source validation before publication.

### Revised financial and capacity scenarios
Illustrative salaries: Deputy $185,000; Principal Architect $185,000; Application Security Engineer $165,000; AI Governance Lead $160,000; AI Security Engineer $165,000; Senior Cloud/Data Engineer $155,000. At 30% incremental benefits, 14 FTEs adds $535,000 salary / $695,500 loaded; 17 adds $1,015,000 salary / $1,319,500 loaded. Target security budget $9,275,774; 9.52% of fixed baseline IT budget, or approximately 9.39% if IT budget increases by the same increment. Baseline/14/17 annual capacity ceilings 16,500/21,000/25,500 hours; leadership and management allocations reduce delivery capacity. FY2028 cumulative loaded cost $1,105,000; FY2029 $1,319,500. Costs are annualized, not partial-year actuals. Conditional costs must be calculated from selected roles; never included in default projections. Earlier 24-person cost figures may differ from the revised conditional model because combined cloud/data scope and role titles changed; compute from seed records, not narrative. No benchmark proves 17 or 24. Validate salary classifications, benefit treatment and actual workload before formal budget submission.

## Application requirements / acceptance criteria
Within existing Program Compass views, support organization profile, reporting hierarchy, role catalog, current vs proposed FTE, scenario comparison, hiring phases, capability mapping, workload and cost assumptions, risks/gaps, benchmark references and evidence status. Show current versus proposed distinctly, with role-level justification, editable salary and FTE, and phase. Support actual/forecast/illustrative workload records and calculated capacity, cost and gaps; never label an illustrative shortfall as measured. Store sources and verification status. Provide an editable 3-/5-year plan; years beyond known plan are placeholders. Show role vacancies only when explicitly supplied. Preserve existing SOF accountabilities verbatim below; map new roles/capabilities to them as proposed extensions. Verify 11 baseline, 14 immediate, 17 preferred target and 24 conditional ceiling; phase totals 14/16/17/17/17; ensure conditional positions are excluded from default target and costs, and no duplicated architect or manager. Retire obsolete scenario defaults without deleting user-created records; preserve historical scenarios as archived where appropriate. Preserve existing app navigation and visual design. No automated approval, compliance scoring or scope expansion beyond workforce/capability planning. Review migration and tests before deployment; do not deploy automatically unless explicitly requested.

## Source SOF accountabilities (verbatim)

### Security Operations

Purpose
Protect the organization by continuously detecting, prioritizing, and responding to security threats while maintaining operational stability and measurable risk reduction.

Summary:
SecOps is the sensing and prioritization engine. It continuously monitors, investigates, and researches security and IT operational risks. When SecOps finds a risk, it turns that into a clearly defined backlog item with evidence, exposure, and business impact, then ranks it against everything else. SecOps also drives urgency by re-ranking as conditions change, and it owns the operational metrics and visibility.

SecOps continuously monitors the environment, investigates incidents, and researches IT operational risks. When risk is identified, SecOps validates it with evidence, assesses exposure and business impact, and converts it into prioritized backlog items and recommends response options in collaboration with Security Engineering. SecOps owns risk discovery, investigation, and operational prioritization, ensuring effort is always focused on the most credible and impactful threats.

SecOps owns urgency, operational visibility, and the risk-driven effort backlog.


Core Accountabilities
Threat Detection & Monitoring
	• Operate continuous security monitoring across endpoints, network, cloud, identity, and SaaS
	• Tune detections to improve fidelity and reduce noise
	• Ensure alerts are timely, actionable, and risk-aligned
	
Incident Response & Containment
	• Own triage, investigation, containment, and coordination of security incidents
	• Execute documented incident response playbooks
	• Lead incident communications and escalation
	• Conduct post-incident reviews and lessons learned
	
Security Event & Exposure Analysis
	• Identify active threats, exploit attempts, and real-world exposure based on telemetry and incidents
	• Correlate security events with known vulnerabilities to assess exploit risk
	• Provide threat-informed input to remediation prioritization
	
Security Backlog & Risk Prioritization
	• Own and manage the security backlog
	• Prioritize work based on active threats, incidents, and business impact
	• Translate operational findings into clear, risk-based priorities for Engineering and IT
	• Align operational work to quarterly security objectives
	
Tool Operations & Reliability
	• Operate and maintain security operations tooling (SIEM, EDR, SOAR, NDR, email security, etc.)
	• Ensure telemetry quality, integrations, and alert reliability
	• Identify tooling gaps and operational inefficiencies
	
Metrics, Reporting & Visibility
	• Track and report operational metrics (MTTD, MTTR, incident volume, alert quality)
	• Provide leadership visibility into threat activity and operational effectiveness
	• Demonstrate measurable risk reduction over time
	
Process & Playbook Management
	• Maintain SOC processes, workflows, and response playbooks
	• Standardize investigations and response actions
	• Reduce rework through repeatable, documented procedures
	
Collaboration & Risk Escalation
	• Partner with Security Engineering on vulnerability context and exploitability
	• Provide threat intelligence and incident-driven insights to influence remediation priority
	• Escalate systemic risks, control gaps, and repeat failure patterns
	
Readiness & Continuous Improvement
	• Maintain operational readiness for incidents and crisis events
	• Identify automation opportunities to improve speed and consistency
	• Continuously improve detection coverage and response maturity


### Security Architecture

Purpose:

Security Architecture exists to ensure security is intentionally designed, consistently applied, and sustainably maintained across the organization’s technology environment. It provides the architectural direction, standards, and guardrails that embed security into infrastructure, systems, applications, cloud services, and new vendor solutions from design through operation, ensuring alignment with organizational risk priorities, regulatory requirements, and long-term enterprise architecture.


Summary:

Security Architecture is responsible for ensuring security is designed, embedded, and sustained across the organization’s infrastructure, systems, and platforms in both on-premises and cloud environments. It provides architectural direction and governance so security is built in early, applied consistently, and aligned with business objectives, risk priorities, and regulatory requirements.

The function engages with business, IT, and product teams during project planning and design to provide security requirements, perform architecture and design reviews, and guide secure solution development. It defines enterprise security architectures, target-state models, and roadmaps, translating security, compliance, and risk requirements into implementable architectural designs.

Security Architecture maintains architectural governance by developing and maintaining diagrams, models, standards, baselines, and reference patterns. This ensures consistency, scalability, and long-term sustainability across environments and platforms while reducing design variability and rework.
It also drives forward-looking planning by defining future-state security capabilities, anticipating technology shifts and emerging risks, and informing engineering priorities through architectural direction rather than tactical prescription.

Additionally, Security Architecture provides security architectural input for new vendor assessments and procurement activities, evaluating third-party designs, data handling practices, and technical controls to ensure alignment with compliance and risk management requirements. Through these responsibilities, the function standardizes and matures security practices that protect organizational assets and sensitive data.


Accountabilities:

Enterprise Security Architecture
	• Develop, maintain, and evolve the organization’s enterprise security architecture
	• Define target-state security architectures, reference models, and roadmaps
	• Ensure alignment with business objectives, enterprise architecture, and regulatory obligations
	
Security Strategy & Design
	• Define security architectures, principles, and design patterns across on-prem and cloud environments
	• Translate risk, compliance, and policy requirements into implementable architectural designs
	• Ensure security considerations are embedded into infrastructure and architecture planning
	
Project & Solution Architecture
	• Engage with business, IT, and application teams during project planning and design
	• Provide security requirements, architectural guidance, and design reviews for new systems and major changes
	• Ensure security is integrated early in system and application lifecycles
	
Architecture Reviews & Threat Modeling
	• Perform security architecture reviews for high-impact initiatives, cloud integrations, and complex solutions
	• Conduct threat modeling to identify architectural risks and design weaknesses
	• Recommend design-level improvements and compensating controls
	
Architecture Governance & Standardization
	• Maintain security architecture diagrams, models, and documentation
	• Develop and maintain security standards, secure configuration baselines, and reference patterns
	• Ensure architectural consistency, scalability, and sustainability across platforms and environments
	
Vendor & Third-Party Architecture Alignment
	• Provide security architectural input for new vendors, solutions, and technologies
	• Evaluate third-party architectures, data handling practices, and integration models
	• Ensure vendor and solution designs align with organizational risk priorities and regulatory requirements
	
Cross-Functional Collaboration
	• Collaborate with Security Engineering, SecOps, IT Operations, Applications, and GRC
	• Support audit remediation efforts through architectural guidance
	• Align architectural decisions with operational realities and compliance needs
	
Forward-Looking Planning
	• Define future-state security capabilities and architectural direction
	• Anticipate technology shifts and emerging risks
	• Inform engineering priorities through architectural guidance and roadmap input


### Security Engineering






Security Engineering – Accountabilities
Security Control Implementation
	• Build, configure, and deploy security controls and platforms
	• Implement tools such as DLP, Varonis, CSPM, CIEM, firewall policies, and cloud security controls
	• Ensure implementations meet architectural intent and standards
	
Vulnerability Management
	• Run and manage vulnerability scanning across infrastructure, applications, cloud, and endpoints
	• Ensure scan coverage, accuracy, and cadence
	• Track vulnerabilities through remediation and closure
	
Remediation Coordination
	• Partner with IT Operations and application teams to drive remediation
	• Validate fixes and document outcomes
	• Track remediation SLAs, exceptions, and risk acceptance inputs
	
Security Tool Ownership
	• Own engineering security tools and platforms
	• Manage configurations, upgrades, integrations, and capacity
	• Ensure tools operate reliably and scale appropriately
	
Control Validation & Effectiveness
	• Test and validate security controls post-implementation
	• Ensure controls function as designed and reduce risk
	• Address gaps identified through incidents, testing, or assessments
	
Roadmap Delivery
	• Deliver engineering work against a quarterly roadmap
	• Minimize rework through clear requirements and design alignment
	• Balance new capabilities, enhancements, and technical debt
	
Operational Enablement
	• Provide technical handoffs, documentation, and enablement to SecOps
	• Support detection use cases, telemetry quality, and integration needs
	• Incorporate operational feedback into engineering improvements
	
Continuous Improvement
	• Improve automation, reliability, and maintainability of controls
	• Reduce complexity and operational friction
	• Continuously mature engineering practices


### GRC

GRC Purpose:

Governance, Risk, and Compliance exists to define security and compliance expectations, measure and communicate risk, and provide assurance that security controls align with business objectives, regulatory requirements, and organizational risk tolerance. It establishes the policies, standards, and oversight needed to enable informed decision-making, support audit readiness, and ensure security efforts are governed, measurable, and defensible.

GRC Summary

Governance, Risk, and Compliance (GRC) provides the structure and assurance layer that ensures security efforts are aligned to business objectives, regulatory obligations, and risk tolerance. GRC defines policies, standards, and control expectations, translates regulatory and contractual requirements into actionable security obligations, and maintains visibility into organizational risk through assessments, issues tracking, and exception management. It owns audit readiness and compliance reporting, ensuring evidence is accurate, defensible, and continuously maintained rather than point-in-time. GRC partners closely with SecOps and Security Architecture & Engineering to ensure risks are clearly articulated, controls are appropriately designed and operated, and leadership has a clear, prioritized view of risk posture and compliance status.

GRC Accountabilities

Governance & Policy Management
	• Define, maintain, and govern security policies, standards, and control frameworks
	• Ensure policies align with business objectives, regulatory obligations, and risk tolerance
	• Manage policy exceptions and ensure appropriate review and approval
	
Risk Acceptance & Exceptions
	• Manage formal risk acceptance, exception, and deviation processes
	• Ensure risks are clearly articulated, time-bound, and approved at the appropriate level
	• Track compensating controls and expiration of accepted risks
	
Compliance & Regulatory Oversight
	• Translate regulatory, legal, and contractual requirements into security control expectations
	• Monitor compliance with applicable frameworks and obligations
	• Provide guidance to ensure controls are designed and operated to meet requirements
	
Audit Readiness & Evidence Management
	• Own audit preparation, coordination, and response activities
	• Maintain continuous audit readiness through evidence collection and validation
	• Track audit findings, management responses, and remediation status
	
Control Assurance & Effectiveness
	• Define control objectives and assurance expectations
	• Validate control design and operating effectiveness in partnership with SecOps and SAE
	• Identify control gaps and systemic issues requiring remediation
	
Third-Party & Vendor Risk Oversight
	• Govern third-party risk management processes
	• Assess vendor risk posture and control alignment
	• Track vendor risk issues, remediation commitments, and ongoing monitoring
	
Reporting & Risk Visibility
	• Provide leadership with clear, consistent risk and compliance reporting
	• Communicate trends, systemic risks, and areas of exposure
	• Enable informed decision-making through transparent risk posture insights
	
Cross-Functional Coordination
	• Partner with SecOps on risk discovery and prioritization
	• Partner with Security Architecture & Engineering on control requirements and design alignment
	• Ensure governance decisions reflect operational reality and technical feasibility

