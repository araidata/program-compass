/** Single authoritative strategic capability catalogue; internal grouping codes. */
export const CAPABILITY_CATALOGUE_VERSION = "strategic-2026-12-04";
export const standardCapabilities = [
  {
    code: "GV.01",
    name: "Cybersecurity Governance",
    description:
      "Governance structure, authority, accountability, committees, decision-making",
    pillars: ["grc"],
  },
  {
    code: "GV.02",
    name: "Data Governance",
    description:
      "Data ownership, classification, handling, retention, disposal",
    pillars: ["grc"],
  },
  {
    code: "GV.03",
    name: "Security Policy & Standards",
    description: "Policies, standards, procedures, exception management",
    pillars: ["grc"],
  },
  {
    code: "GV.04",
    name: "Security Resource & Financial Planning",
    description:
      "Budget, staffing, resource adequacy, technology investments, financial planning",
    pillars: ["grc"],
  },
  {
    code: "GV.05",
    name: "Regulatory Compliance & Control Assurance",
    description:
      "CJIS, HIPAA, PCI DSS, FERPA, audits, control assessments, compliance monitoring",
    pillars: ["grc"],
  },
  {
    code: "GV.06",
    name: "Enterprise Cybersecurity Risk Management",
    description:
      "Risk register, risk treatment, risk acceptance, risk reporting",
    pillars: ["grc"],
  },
  {
    code: "GV.07",
    name: "Third-Party & Supply Chain Risk Management",
    description:
      "Vendor assessments, contractual requirements, supplier risk, continuous monitoring",
    pillars: ["grc"],
  },
  {
    code: "GV.08",
    name: "AI Governance & Risk Management",
    description:
      "AI inventory, agent inventory, risk assessments, impact assessments, model governance, agent governance, human oversight, lifecycle governance",
    pillars: ["grc"],
  },
  {
    code: "GV.09",
    name: "Cybersecurity Strategy & Program Management",
    description:
      "Strategic planning, maturity management, capability development, roadmaps, program execution",
    pillars: ["grc"],
  },
  {
    code: "ID.01",
    name: "Asset Inventory & Visibility",
    description:
      "Hardware, software, cloud assets, asset discovery, unauthorized assets",
    pillars: ["sae"],
  },
  {
    code: "ID.02",
    name: "Security Risk Assessments",
    description:
      "System risk assessments, project assessments, technical risk identification",
    pillars: ["grc"],
  },
  {
    code: "ID.03",
    name: "Threat Modeling",
    description:
      "STRIDE, attack paths, abuse cases, system threat modeling, AI threat modeling",
    pillars: ["sae"],
  },
  {
    code: "ID.04",
    name: "Offensive Security & Security Testing",
    description:
      "Penetration testing, red teaming, adversary simulation, breach and attack simulation",
    pillars: ["sae", "secops"],
  },
  {
    code: "ID.05",
    name: "Cyber Threat Intelligence",
    description:
      "Threat intelligence feeds, enrichment, adversary tracking, emerging threats, intelligence analysis",
    pillars: ["secops"],
  },
  {
    code: "ID.06",
    name: "Digital Risk & External Exposure Management",
    description:
      "Brand protection, external attack surface management, credential exposure, domain impersonation",
    pillars: ["secops"],
  },
  {
    code: "ID.07",
    name: "Vulnerability Management",
    description:
      "Vulnerability discovery, risk-based prioritization, remediation tracking, patch assurance, exposure analysis",
    pillars: ["sae", "secops"],
  },
  {
    code: "PR.01",
    name: "Enterprise Security Architecture & Secure Design",
    description:
      "Current-state architecture, target-state architecture, reference architectures, security by design, Zero Trust architecture, design reviews, technology lifecycle planning, architectural debt, strategic architecture planning",
    pillars: ["sae"],
  },
  {
    code: "PR.02",
    name: "Endpoint Security",
    description:
      "EPP, EDR, host isolation, endpoint protection, endpoint security policies",
    pillars: ["sae"],
  },
  {
    code: "PR.03",
    name: "Mobile Device Security",
    description:
      "MDM, mobile threat defense, mobile access controls, mobile application protection",
    pillars: ["sae"],
  },
  {
    code: "PR.04",
    name: "Network Security",
    description:
      "Firewalls, segmentation, NAC, VPN, wireless security, DNS security, IPS, DDoS protection",
    pillars: ["sae"],
  },
  {
    code: "PR.05",
    name: "Identity & Access Management",
    description:
      "Authentication, MFA, identity lifecycle, access reviews, federation, identity governance",
    pillars: ["sae"],
  },
  {
    code: "PR.06",
    name: "Privileged Access Management",
    description:
      "Domain administrators, local administrators, service accounts, credential vaulting, JIT access, privileged session monitoring, emergency access",
    pillars: ["sae"],
  },
  {
    code: "PR.07",
    name: "Hardening & Secure Configuration",
    description:
      "Security baselines, configuration standards, configuration drift, secure deployment",
    pillars: ["sae"],
  },
  {
    code: "PR.08",
    name: "Encryption & Cryptographic Management",
    description:
      "Encryption at rest and in transit, PKI, certificates, key management, cryptographic agility",
    pillars: ["sae"],
  },
  {
    code: "PR.09",
    name: "Data Security & Loss Prevention",
    description:
      "Data discovery, DLP, sensitive data monitoring, data access security, data security posture management",
    pillars: ["grc", "sae"],
  },
  {
    code: "PR.10",
    name: "Security Awareness & Training",
    description:
      "General awareness, phishing simulations, role-based training, specialized security training",
    pillars: ["grc"],
  },
  {
    code: "PR.12",
    name: "Application Security & DevSecOps",
    description:
      "Secure SDLC, secure coding, SAST, DAST, SCA, API security, CI/CD security, software supply chain security, secrets management, AI-generated code security",
    pillars: ["sae"],
  },
  {
    code: "PR.13",
    name: "Cloud Security",
    description:
      "CSPM, workload protection, cloud identity, container security, cloud configuration, cloud-native security",
    pillars: ["sae"],
  },
  {
    code: "PR.14",
    name: "SaaS Security",
    description:
      "SaaS posture management, tenant configurations, OAuth permissions, integrations, SaaS data protection",
    pillars: ["sae"],
  },
  {
    code: "PR.15",
    name: "IoT & Connected Device Security",
    description:
      "Device discovery, embedded systems, device isolation, segmentation, connected device protection",
    pillars: ["sae"],
  },
  {
    code: "PR.16",
    name: "OT/ICS/SCADA Security",
    description:
      "Industrial control systems, building automation, IT/OT separation, operational safety, physical process protection",
    pillars: ["sae"],
  },
  {
    code: "PR.17",
    name: "AI Usage & Runtime Security",
    description:
      "Shadow AI, approved AI usage, prompt security, prompt injection protection, AI data leakage, AI gateways, runtime protection",
    pillars: ["sae"],
  },
  {
    code: "PR.18",
    name: "AI Development & Model Security",
    description:
      "Secure AI development, training data security, model poisoning prevention, model extraction protection, RAG security, vector database security, model lineage, AI red teaming, guardrail validation, AI supply chain security",
    pillars: ["sae"],
  },
  {
    code: "PR.19",
    name: "AI Agent & Agentic Security",
    description:
      "Agent discovery, agent identity, permissions, delegated authority, privileged access, MCP security, tool access, autonomy controls, human oversight, behavioral monitoring, auditability, credential management, multi-agent security, agent containment, security testing",
    pillars: ["sae", "secops"],
  },
  {
    code: "PR.20",
    name: "Email Security",
    description:
      "Protect organizational email against phishing, impersonation, malicious content and unauthorized access through preventive controls, detection and response.",
    pillars: ["secops", "sae"],
  },
  {
    code: "DE.01",
    name: "Security Telemetry & Logging",
    description:
      "Log collection, retention, normalization, source coverage, SIEM ingestion, telemetry quality",
    pillars: ["sae", "secops"],
  },
  {
    code: "DE.02",
    name: "Threat Detection & Monitoring",
    description:
      "Continuous monitoring, alert triage, event correlation, MDR oversight, anomaly detection",
    pillars: ["secops"],
  },
  {
    code: "DE.03",
    name: "Detection Engineering",
    description:
      "Detection rules, use-case development, MITRE ATT&CK coverage, detection testing, detection validation",
    pillars: ["secops"],
  },
  {
    code: "DE.04",
    name: "Proactive Threat Hunting",
    description:
      "Hypothesis-driven hunting, IOC hunting, behavioral analysis, AI-assisted threat hunting",
    pillars: ["secops"],
  },
  {
    code: "DE.05",
    name: "Security Automation & Orchestration",
    description:
      "SOAR, automated triage, intelligence enrichment, automated investigation, AI risk prioritization, automated containment, automated remediation, agentic security workflows",
    pillars: ["sae", "secops"],
  },
  {
    code: "DE.06",
    name: "Security Operations Center (SOC)",
    description:
      "Coordinate security monitoring, triage, investigation, escalation and operational response across the security program.",
    pillars: ["secops"],
  },
  {
    code: "RR.01",
    name: "Incident Response & Management",
    description:
      "Incident classification, investigation, containment, eradication, escalation, communications, playbooks",
    pillars: ["secops"],
  },
  {
    code: "RR.02",
    name: "Digital Forensics & Investigation",
    description:
      "Evidence collection, forensic analysis, root cause analysis, chain of custody",
    pillars: ["secops"],
  },
  {
    code: "RR.03",
    name: "Business Continuity & Disaster Recovery",
    description:
      "Business impact analysis, continuity planning, disaster recovery testing, recovery objectives, security oversight",
    pillars: ["grc"],
  },
  {
    code: "RR.04",
    name: "Cyber Resilience & Recovery",
    description:
      "Ransomware recovery, backup security, immutable storage, clean recovery, recovery validation",
    pillars: ["sae"],
  },
] as const;
