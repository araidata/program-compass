/** Source-derived organizational planning content, persisted into existing modules.
 * Capability links are proposed organizational drivers, never official mappings or ratings.
 */
export const acmeObjectives = [
  {
    key: "continuity",
    title: "Protect essential county and public-safety services",
    codes: ["RR.01", "RR.02", "RR.03", "DE.02"],
    rationale:
      "Critical county services operate continuously across decentralized departments. Preserve internal incident authority, institutional context and continuity while MDR supplies continuous monitoring and initial investigation. This is not an internally staffed 24/7 SOC.",
  },
  {
    key: "architecture",
    title: "Protect enterprise architecture and deliver a security roadmap",
    codes: ["ID.02", "GV.01", "PR.13"],
    rationale:
      "Separate enterprise current/target-state design, standards and three-/five-year roadmap development from reactive project reviews and engineering implementation. Decide how to reserve strategic architecture time and delegate tactical management without creating a new management silo.",
  },
  {
    key: "applications",
    title: "Establish risk-prioritized application security coverage",
    codes: ["PR.12", "ID.02"],
    rationale:
      "Provide secure SDLC, API/dependency/pipeline assurance and developer enablement while application teams retain code remediation. Decide which applications and delivery pipelines need dedicated internal coverage versus automation and external testing.",
  },
  {
    key: "ai",
    title:
      "Develop distinct AI governance and AI technical security capabilities",
    codes: ["PR.17", "GV.01", "GV.02", "ID.04"],
    rationale:
      "CISO remains AI Risk Officer. Governance covers policy, inventories, complex assessments and committee support; technical security covers runtime controls, adversarial testing and incident readiness. Sequence proposed hires against actual AI adoption and exposure; tools and shared work do not create duplicate capacity.",
  },
  {
    key: "data",
    title: "Strengthen hybrid cloud and sensitive-data protection",
    codes: ["PR.13", "PR.09", "GV.02", "PR.08"],
    rationale:
      "Assess shared cloud posture, workload/identity and data discovery/classification/DLP needs across on-premises, AWS, Azure, OCI and SaaS. Decide whether one combined Cloud & Data engineering position and better use of current tools address the need before separating a Data Security role.",
  },
  {
    key: "funding",
    title: "Fund a sustainable and evidence-dependent workforce plan",
    codes: ["GV.04", "GV.01", "GV.03"],
    rationale:
      "Reconcile the reconstructed 11-FTE working model with HR, compare immediate 14 and preferred 17 scenarios, and retain 18–20/21–24 as conditional. Preserve existing regulatory workload. Use editable costs, unique sourced demand, verified provider contributions and explicit alternatives rather than unsupported staffing ratios.",
  },
] as const;

export const acmeCases: Record<
  string,
  {
    objective: string;
    codes: string[];
    need: string;
    coverage: string;
    scope: string;
    alternatives: string;
    evidence: string;
    outcome: string;
  }
> = {
  deputy: {
    objective: "architecture",
    codes: ["GV.01", "GV.04", "RR.02"],
    need: "The CISO combines enterprise strategy, executive relationships, funding, major incident command and AI Risk Officer duties. The planning concern is tactical delivery and management displacing these retained accountabilities; it is a leadership/continuity case, not a transactional workload ratio.",
    coverage:
      "Existing SecOps and GRC managers retain their pillars. The Deputy initially oversees SAE directly; the Principal Architect is the technical lead. No SAE manager is added in the preferred scenario and no risk-acceptance authority is automatically delegated.",
    scope:
      "Own cross-functional execution, roadmap delivery, tactical allocation, service/vendor/personnel coordination, delegated representation and deputy incident command. CISO retains strategy, executive risk, funding, governance, AI leadership and major incident command.",
    alternatives:
      "Delegate selected tactical work to existing managers, reduce commitments, or procure program-delivery support. Assess the resulting loss of pillar delivery time and continuity; MDR cannot replace internal executive accountability.",
    evidence:
      "Measure CISO tactical versus strategic hours, decision bottlenecks, delayed initiatives, stakeholder/vendor/AI leadership demand, roadmap completion and absence coverage. These measurements are not yet supplied.",
    outcome:
      "A documented delegation model, dependable delivery cadence, protected CISO strategic time and tested leadership continuity.",
  },
  principal: {
    objective: "architecture",
    codes: ["ID.02", "GV.01", "PR.13"],
    need: "The existing Security Architect supports project/vendor reviews and threat models. Enterprise current/target-state design, reference patterns, lifecycle/architectural debt and long-range roadmap development need protected capacity instead of being assumed to fit around reactive reviews.",
    coverage:
      "Architecture designs and sets direction; Engineering implements and validates. The Deputy manages SAE initially. This proposal adds strategic technical capacity, not another manager or a duplicate project architect.",
    scope:
      "Protect enterprise security architecture, reference architectures/standards, Zero Trust direction, emerging-technology design and three-/five-year roadmaps. Maintain collaboration with the existing project architect and engineering team.",
    alternatives:
      "Reserve and measure part of the existing architect's time, defer lower-priority reviews, or use time-limited external enterprise architecture support. Compare continuity, institutional knowledge and vendor dependence.",
    evidence:
      "Measure reactive/strategic time split, design-review backlog, reference-pattern demand, roadmap delivery and architecture debt. The supplied 3,000-hour architecture example is a sensitivity test, not measured demand or proof of this hire.",
    outcome:
      "Maintained current/target architectures, reusable reference patterns and a funded roadmap with protected delivery time.",
  },
  "appsec-senior": {
    objective: "applications",
    codes: ["PR.12", "ID.02", "PR.06"],
    need: "Existing architecture reviews and platform engineering do not establish dedicated secure-SDLC coverage. The proposed capability addresses application/developer/API/pipeline assurance without transferring code ownership away from application teams.",
    coverage:
      "Architecture supports design and threat models; existing engineers maintain security platforms; SecOps contributes incident and detection context. Development teams own remediation. Count shared reviews/threat models once and validate the capacity allocated by each team.",
    scope:
      "Risk-prioritized SAST/DAST/SCA, API security, dependency/SBOM integrity, CI/CD/secrets controls, WAF assurance, testing coordination, developer enablement and AI-generated/third-party code assurance.",
    alternatives:
      "Prioritize critical applications, automate repeatable checks, train developers and buy targeted external testing. Tools reduce repeated work but do not replace ownership, triage or remediation coordination.",
    evidence:
      "Inventory applications, developers, APIs and pipelines; forecast assessment/testing/support effort and backlog/SLA impact. The 3,000-hour source example equals 2 illustrative FTE, not evidence that one proposed position can cover all demand.",
    outcome:
      "An application risk/coverage inventory, agreed developer responsibilities, repeatable pipeline checks and measurable vulnerability-handling/enablement outcomes.",
  },
  "ai-governance": {
    objective: "ai",
    codes: ["GV.01", "GV.02", "PR.17", "ID.04"],
    need: "Emerging AI/agent adoption creates policy, inventory, assessment and oversight work while existing GRC must retain CJIS/HIPAA/PCI/FERPA obligations. The proposal is a capability-based planning choice until adoption and demand are evidenced.",
    coverage:
      "CISO remains AI Risk Officer. The lead works within GRC with shared administrative support and the reported OneTrust AI Governance capability. Privacy/impact assessment is distinct from technical security testing; committee and delegated approvals remain with their existing authorities.",
    scope:
      "Develop AI risk methodology, policies, complex assessments, AI/agent inventories, lifecycle/vendor monitoring, shadow-AI reporting, committee support and regulatory-change planning.",
    alternatives:
      "Assign a measured share of existing GRC time, narrow the rollout, use OneTrust more effectively or procure specialist assessment support. Quantify the impact on existing assurance commitments.",
    evidence:
      "Collect AI use cases/vendors/models/agents, assessment complexity/hours and lifecycle workload; confirm OneTrust deployment and shared allocations. The 3,000-hour example is illustrative and exceeds one dedicated FTE before shared contributions are validated.",
    outcome:
      "A usable governance method, inventory/assessment priorities, clear decision rights and leadership reporting linked to actual adoption.",
  },
  cloud: {
    objective: "data",
    codes: ["PR.13", "PR.09", "GV.02", "PR.08"],
    need: "Hybrid cloud and sensitive-data protection span overlapping posture, identity, workload, discovery, classification and DLP needs. A combined position is proposed before assuming separate Cloud and Data hires.",
    coverage:
      "Two reconstructed Security Engineer positions already cover controls/platforms and vulnerability work; their actual allocations are unknown. Architecture supplies design. IT Operations administers general infrastructure, firewalls, IAM and patch deployment; cybersecurity supplies requirements/oversight and dedicated security-platform work.",
    scope:
      "Shared cloud posture/workload protection, cloud identity, discovery/classification, DLP, access monitoring, data posture and integrations. Reassess tool coverage before procurement; Varonis is planned and the cloud platform is under reevaluation.",
    alternatives:
      "Reallocate measured engineering capacity, improve current platform use, prioritize high-risk workloads or use managed services. Split Data Security only if distinct measured demand exceeds the combined allocation.",
    evidence:
      "Inventory cloud accounts/subscriptions/workloads and sensitive repositories; quantify engineering/maintenance backlog, integration effort, provider contribution and available skills. None is a supplied actual capacity measurement.",
    outcome:
      "A risk-prioritized cloud/data coverage plan, clear operating ownership and measurable posture/integration delivery.",
  },
  "ai-engineer": {
    objective: "ai",
    codes: ["PR.17", "PR.12", "DE.01", "RR.02"],
    need: "AI runtime, model/agent and data-leakage controls require technical implementation and testing beyond governance policy. The proposed FY2029 timing must accelerate or defer with adoption and exposure, not become an automatic commitment.",
    coverage:
      "Share design/threat models with Architecture and AppSec, telemetry/response with SecOps, and policy/assessment drivers with AI Governance. One shared activity must not be charged to multiple roles. A separate AI Architect is conditional, not part of the preferred 17.",
    scope:
      "Runtime guardrails, prompt-injection/data-leakage defenses, adversarial testing, model supply-chain controls, telemetry, incident readiness and technical tooling; collaborate on agents/RAG/vector security, agent identity and MCP requirements.",
    alternatives:
      "Use a measured shared Architecture/AppSec/SecOps allocation, constrain risky adoption and buy focused external testing. Compare proposed Prompt Security/Cortex AIRS options after requirements and deployment are verified; do not assume either is operational.",
    evidence:
      "Forecast AI models/vendors/agents, technical assessments, runtime testing and incident-readiness work; validate tools, skills and shared capacity before fixing headcount or timing.",
    outcome:
      "An implementable AI security architecture, prioritized technical control/test plan and incident-ready operating handoffs.",
  },
};

type TechnologyDefinition = {
  key: string;
  title: string;
  vendor: string;
  status: "reported" | "planned" | "discussed" | "reevaluate";
  codes: string[];
  scope: string;
};
export const acmeTechnologies: TechnologyDefinition[] = [
  {
    key: "idr",
    title: "Rapid7 InsightIDR",
    vendor: "Rapid7",
    status: "reported",
    codes: ["DE.01", "DE.02"],
    scope:
      "Reported security monitoring context; verify deployed scope, integrations and coverage.",
  },
  {
    key: "mdr",
    title: "Rapid7 MDR",
    vendor: "Rapid7",
    status: "reported",
    codes: ["DE.02", "RR.01"],
    scope:
      "Reported external continuous monitoring and initial investigation. Internal authority/context remain with SecOps; provider event counts are not internal labor.",
  },
  {
    key: "ir",
    title: "Rapid7 incident response service",
    vendor: "Rapid7",
    status: "reported",
    codes: ["RR.02"],
    scope:
      "Reported external surge contribution; validate contracted scope and distinct verified hours before deducting internal work.",
  },
  {
    key: "vm",
    title: "Rapid7 InsightVM",
    vendor: "Rapid7",
    status: "reported",
    codes: ["PR.03"],
    scope:
      "Reported vulnerability-management platform; validate coverage and operational ownership.",
  },
  {
    key: "s1complete",
    title: "SentinelOne Singularity Complete",
    vendor: "SentinelOne",
    status: "reported",
    codes: ["PR.01", "DE.02"],
    scope:
      "Reported endpoint/security platform context; validate entitlements, deployment and internal operating effort.",
  },
  {
    key: "s1identity",
    title: "SentinelOne Identity",
    vendor: "SentinelOne",
    status: "reported",
    codes: ["PR.08"],
    scope:
      "Reported identity-security capability; verify deployment and division of responsibilities with IT Operations.",
  },
  {
    key: "watchtower",
    title: "SentinelOne Watchtower IR",
    vendor: "SentinelOne",
    status: "reported",
    codes: ["RR.02"],
    scope:
      "Reported response-service context. Confirm contractual overlap with other IR/MDR services before crediting capacity.",
  },
  {
    key: "mimecast",
    title: "Mimecast",
    vendor: "Mimecast",
    status: "reported",
    codes: ["PR.11", "PR.01"],
    scope:
      "Reported email-security context; capability mappings are proposed and require coverage validation.",
  },
  {
    key: "knowbe4",
    title: "KnowBe4",
    vendor: "KnowBe4",
    status: "reported",
    codes: ["PR.10"],
    scope:
      "Reported awareness/training context; verify coverage and administrative workload.",
  },
  {
    key: "phisher",
    title: "PhishER",
    vendor: "KnowBe4",
    status: "reported",
    codes: ["PR.10", "RR.01"],
    scope:
      "Reported phishing-response context. Automation is not assumed to eliminate internal triage and follow-up.",
  },
  {
    key: "absolute",
    title: "Absolute",
    vendor: "Absolute",
    status: "reported",
    codes: ["ID.01", "PR.01"],
    scope:
      "Reported endpoint context; validate actual product scope and IT/cybersecurity operating ownership.",
  },
  {
    key: "bitlocker",
    title: "BitLocker",
    vendor: "Microsoft",
    status: "reported",
    codes: ["PR.05"],
    scope:
      "Reported endpoint-encryption context; no deployment percentage or effectiveness rating is supplied.",
  },
  {
    key: "delinea",
    title: "Delinea",
    vendor: "Delinea",
    status: "reported",
    codes: ["PR.08"],
    scope:
      "Reported privileged-access context; confirm entitlements and administrative versus security oversight responsibilities.",
  },
  {
    key: "ise",
    title: "Cisco ISE",
    vendor: "Cisco",
    status: "reported",
    codes: ["PR.02", "PR.08"],
    scope:
      "Reported network/identity context; general infrastructure administration remains IT Operations' responsibility.",
  },
  {
    key: "secureclient",
    title: "Cisco Secure Client",
    vendor: "Cisco",
    status: "reported",
    codes: ["PR.02"],
    scope:
      "Reported client/network context; verify scope rather than infer deployed coverage.",
  },
  {
    key: "paloalto",
    title: "Palo Alto NGFW / Panorama",
    vendor: "Palo Alto Networks",
    status: "reported",
    codes: ["PR.02"],
    scope:
      "Reported firewall platform. Cybersecurity policy/design oversight is distinct from IT Operations firewall administration.",
  },
  {
    key: "firemon",
    title: "FireMon",
    vendor: "FireMon",
    status: "reported",
    codes: ["PR.02"],
    scope:
      "Reported firewall/security policy context; verify actual use, coverage and ownership.",
  },
  {
    key: "nomic",
    title: "Nomic IPS",
    vendor: "Nomic",
    status: "reported",
    codes: ["PR.02", "DE.02"],
    scope:
      "Reported source product name; vendor/product identification and deployment require validation.",
  },
  {
    key: "zayo",
    title: "Zayo DDoS service",
    vendor: "Zayo",
    status: "reported",
    codes: ["PR.02", "RR.03"],
    scope:
      "Reported external availability-protection context; confirm service boundaries and retained response responsibilities.",
  },
  {
    key: "purview",
    title: "Microsoft Purview",
    vendor: "Microsoft",
    status: "reported",
    codes: ["PR.09", "GV.02"],
    scope:
      "Reported data-protection/governance context; validate licensed modules, integrations and current coverage before proposing additional tooling.",
  },
  {
    key: "tanium",
    title: "Tanium",
    vendor: "Tanium",
    status: "reported",
    codes: ["ID.01", "PR.03", "PR.04"],
    scope:
      "Reported endpoint/operations context; validate capabilities and avoid moving general patch deployment into cybersecurity.",
  },
  {
    key: "onetrust-trc",
    title: "OneTrust Tech Risk & Compliance",
    vendor: "OneTrust",
    status: "reported",
    codes: ["GV.01", "GV.03"],
    scope:
      "Reported supporting governance platform. Existing enterprise GRC workflows remain outside Program Compass.",
  },
  {
    key: "onetrust-tprm",
    title: "OneTrust TPRM",
    vendor: "OneTrust",
    status: "reported",
    codes: ["ID.04"],
    scope:
      "Reported third-party assessment support. Measure provider/automation contributions before adding conditional TPRM capacity.",
  },
  {
    key: "onetrust-ai",
    title: "OneTrust AI Governance",
    vendor: "OneTrust",
    status: "reported",
    codes: ["PR.17", "GV.01", "GV.02"],
    scope:
      "Reported AI governance support; deployment, inventories and automation contributions require validation and do not supply approval authority.",
  },
  {
    key: "varonis",
    title: "Varonis",
    vendor: "Varonis",
    status: "planned",
    codes: ["PR.09", "GV.02"],
    scope:
      "Planned data-security investment, not operational. Validate need and overlap with current tools before acquisition/funding.",
  },
  {
    key: "prompt",
    title: "SentinelOne Prompt Security",
    vendor: "SentinelOne",
    status: "discussed",
    codes: ["PR.17"],
    scope:
      "Discussed AI control option only; deployment and requirements are unverified. Evaluate as an option, not a selected or approved acquisition.",
  },
  {
    key: "airs",
    title: "Cortex AIRS",
    vendor: "Palo Alto Networks",
    status: "discussed",
    codes: ["PR.17"],
    scope:
      "Discussed AI control option only; confirm requirements, overlap, licensing and deployment before selecting it.",
  },
  {
    key: "cloudplatform",
    title: "Cloud security platform reevaluation",
    vendor: "",
    status: "reevaluate",
    codes: ["PR.13", "PR.09"],
    scope:
      "Source states the cloud security platform is under reevaluation; no replacement vendor, price or operational deployment is established.",
  },
];
