/** Optional worked example a user can start from. Illustrative estimates only. */
import {
  canvasSchema,
  type CanvasContent,
  type DocContent,
} from "./solution-design";

const opt = (
  id: string,
  name: string,
  vendor: string,
  v: [number, number, number, number, number, number],
  notes: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  name,
  vendor,
  oneTimeCost: v[0],
  annualCost: v[1],
  servicesCost: v[2],
  effortWeeks: v[3],
  opsFte: v[4],
  integrations: v[5],
  notes,
  ...extra,
});
const keep = (id: string, name: string, vendor: string) => ({
  id,
  name,
  vendor,
  keepsCurrent: true,
  notes: "Retained.",
});
const req = (id: string, priority: string, text: string) => ({
  id,
  priority,
  text,
});

export function exampleSocCanvas(): CanvasContent {
  return canvasSchema.parse({
    summary:
      "Example: future-state SOC platform replacing the incumbent SIEM before renewal. Pipeline-first so the SIEM choice stays reversible. Every figure is an illustrative estimate; replace with your own.",
    zones: [
      {
        id: "onprem",
        label: "On-premises data center",
        x: 0,
        y: 0,
        width: 260,
        height: 430,
        color: "slate",
      },
      {
        id: "cloudz",
        label: "Cloud & SaaS",
        x: 0,
        y: 470,
        width: 260,
        height: 170,
        color: "blue",
      },
      {
        id: "secops",
        label: "Security operations platform",
        x: 320,
        y: 0,
        width: 730,
        height: 560,
        color: "teal",
      },
      {
        id: "itz",
        label: "Enterprise IT",
        x: 1100,
        y: 0,
        width: 250,
        height: 220,
        color: "green",
      },
    ],
    components: [
      {
        id: "edr",
        label: "Endpoints & EDR",
        kind: "source",
        x: 30,
        y: 50,
        zoneId: "onprem",
        purpose: "Endpoint detection, response and telemetry.",
        current: { name: "Current EDR", vendor: "", opsFte: 0.5 },
        options: [keep("edr-keep", "Current EDR", "")],
        requirements: [
          req("r1", "must", "Stream EDR events within 60 seconds"),
        ],
      },
      {
        id: "net",
        label: "Network & firewalls",
        kind: "control",
        x: 30,
        y: 180,
        zoneId: "onprem",
        purpose: "Perimeter and east-west traffic logs.",
        current: { name: "Current firewalls", vendor: "" },
        options: [keep("net-keep", "Current firewalls", "")],
        requirements: [
          req("r2", "must", "Summarise allow-traffic before the SIEM"),
        ],
      },
      {
        id: "srv",
        label: "Servers & directory",
        kind: "server",
        x: 30,
        y: 310,
        zoneId: "onprem",
        purpose: "Windows, Linux and directory security events.",
        current: { name: "Event forwarding", vendor: "" },
        options: [keep("srv-keep", "Event forwarding", "")],
      },
      {
        id: "saas",
        label: "Cloud & SaaS audit",
        kind: "cloud",
        x: 30,
        y: 520,
        zoneId: "cloudz",
        purpose: "Identity, email and cloud control-plane activity via API.",
        current: { name: "API collection", vendor: "" },
        options: [keep("saas-keep", "API collection", "")],
      },
      {
        id: "relay",
        label: "Syslog relays",
        kind: "pipeline",
        x: 360,
        y: 220,
        zoneId: "secops",
        layer: "current",
        purpose: "Legacy log forwarding.",
        current: {
          name: "Syslog relays",
          vendor: "",
          annualCost: 35000,
          opsFte: 0.3,
        },
      },
      {
        id: "pipe",
        label: "Telemetry pipeline",
        kind: "pipeline",
        x: 360,
        y: 220,
        zoneId: "secops",
        layer: "target",
        purpose:
          "Route, filter, enrich and reduce telemetry before the SIEM; send full-fidelity copies to the lake.",
        considerations:
          "Biggest lever on SIEM cost. Size against raw daily volume and the expected reduction.",
        requirements: [
          req("r3", "must", "Reduce SIEM ingest by at least 35%"),
          req("r4", "must", "Route to more than one destination"),
          req("r5", "should", "Replay from the lake into the SIEM on demand"),
        ],
        options: [
          opt(
            "cribl",
            "Cribl Stream",
            "Cribl",
            [40000, 180000, 60000, 10, 0.5, 2],
            "Mature packs for common firewall and EDR sources.",
          ),
          opt(
            "observo",
            "Observo AI",
            "Observo AI",
            [20000, 140000, 40000, 8, 0.4, 3],
            "ML-driven reduction; less field-proven.",
          ),
          opt(
            "native",
            "Native SIEM connectors",
            "",
            [0, 0, 0, 4, 0.8, 6],
            "No pipeline. Ingest stays high and parsers are SIEM-specific.",
          ),
        ],
      },
      {
        id: "intel",
        label: "Threat intelligence",
        kind: "intel",
        x: 360,
        y: 60,
        zoneId: "secops",
        purpose: "Indicator and actor context for detections and triage.",
        current: {
          name: "Current TI feed",
          vendor: "",
          annualCost: 120000,
          opsFte: 0.2,
        },
        options: [
          keep("ti-keep", "Current TI feed", ""),
          opt(
            "misp",
            "MISP (open source)",
            "MISP",
            [0, 0, 15000, 4, 0.5, 2],
            "Frees the commercial feed but adds curation effort.",
          ),
        ],
      },
      {
        id: "siem",
        label: "SIEM & analytics",
        kind: "analytics",
        x: 590,
        y: 120,
        zoneId: "secops",
        purpose: "Correlation, detection content, hunting and investigation.",
        considerations:
          "Replaces the incumbent SIEM before renewal. Ingest-based pricing assumes post-pipeline volume.",
        requirements: [
          req("r6", "must", "12 months searchable retention"),
          req("r7", "must", "MITRE ATT&CK coverage reporting"),
          req("r8", "should", "Detection rules managed as code"),
          req("r9", "should", "UEBA for identity threats"),
        ],
        current: {
          name: "Incumbent SIEM",
          vendor: "",
          annualCost: 910000,
          opsFte: 2.5,
        },
        options: [
          opt(
            "sentinel",
            "Microsoft Sentinel",
            "Microsoft",
            [0, 620000, 150000, 20, 2.5, 3],
            "Existing licence grants may offset part of ingest.",
          ),
          opt(
            "xsiam",
            "Cortex XSIAM",
            "Palo Alto Networks",
            [0, 780000, 220000, 24, 2, 2],
            "Platform consolidation; SOAR included.",
          ),
          opt(
            "r7",
            "Rapid7 InsightIDR",
            "Rapid7",
            [0, 410000, 90000, 16, 3, 5],
            "Lower cost; more manual tuning at scale.",
          ),
        ],
      },
      {
        id: "lake",
        label: "Security data lake",
        kind: "datastore",
        x: 590,
        y: 380,
        zoneId: "secops",
        layer: "target",
        purpose: "Low-cost full-fidelity retention and federated search.",
        requirements: [
          req("r10", "must", "7-year retention for regulated logs"),
        ],
        options: [
          opt(
            "adx",
            "Azure Data Explorer",
            "Microsoft",
            [0, 95000, 30000, 6, 0.3, 1],
            "Pairs natively with Sentinel.",
          ),
          opt(
            "s3",
            "Amazon S3 + Athena",
            "Amazon",
            [0, 55000, 40000, 8, 0.6, 3],
            "Cheapest storage; more engineering to search.",
          ),
        ],
      },
      {
        id: "soar",
        label: "SOAR & automation",
        kind: "automation",
        x: 820,
        y: 120,
        zoneId: "secops",
        layer: "target",
        purpose: "Enrichment, containment and case-handling playbooks.",
        requirements: [
          req(
            "r11",
            "must",
            "Isolate a host and disable an account in one action",
          ),
        ],
        options: [
          opt(
            "logic",
            "Sentinel playbooks",
            "Microsoft",
            [0, 40000, 60000, 12, 1, 4],
            "Requires Microsoft Sentinel.",
            { requires: { componentId: "siem", optionId: "sentinel" } },
          ),
          opt(
            "xsoar",
            "Cortex XSOAR",
            "Palo Alto Networks",
            [0, 0, 80000, 10, 0.8, 2],
            "Included with XSIAM.",
            { requires: { componentId: "siem", optionId: "xsiam" } },
          ),
          opt(
            "tines",
            "Tines",
            "Tines",
            [0, 90000, 25000, 8, 0.6, 3],
            "SIEM-agnostic.",
          ),
        ],
      },
      {
        id: "case",
        label: "Case management",
        kind: "business",
        x: 1130,
        y: 60,
        zoneId: "itz",
        purpose: "System of record for security incidents.",
        current: { name: "ITSM", vendor: "" },
        options: [keep("case-keep", "ITSM", "")],
      },
    ],
    flows: [
      {
        id: "f1",
        from: "edr",
        to: "pipe",
        label: "Telemetry",
        layer: "target",
      },
      {
        id: "f2",
        from: "net",
        to: "pipe",
        label: "Syslog / CEF",
        layer: "target",
      },
      { id: "f3", from: "srv", to: "pipe", label: "Events", layer: "target" },
      {
        id: "f4",
        from: "saas",
        to: "pipe",
        label: "API pull",
        layer: "target",
      },
      { id: "f5", from: "pipe", to: "siem", label: "Reduced", layer: "target" },
      {
        id: "f6",
        from: "pipe",
        to: "lake",
        label: "Full fidelity",
        layer: "target",
      },
      { id: "f7", from: "intel", to: "siem", label: "STIX / TAXII" },
      { id: "f8", from: "siem", to: "soar", label: "Alerts", layer: "target" },
      {
        id: "f9",
        from: "soar",
        to: "case",
        label: "Incidents",
        layer: "target",
      },
      {
        id: "f10",
        from: "lake",
        to: "siem",
        label: "Federated search",
        layer: "target",
        secondary: true,
      },
      { id: "c1", from: "edr", to: "relay", layer: "current" },
      { id: "c2", from: "net", to: "relay", label: "Syslog", layer: "current" },
      { id: "c3", from: "srv", to: "relay", layer: "current" },
      { id: "c4", from: "relay", to: "siem", label: "Raw", layer: "current" },
      {
        id: "c5",
        from: "saas",
        to: "siem",
        label: "API pull",
        layer: "current",
      },
      {
        id: "c6",
        from: "siem",
        to: "case",
        label: "Manual tickets",
        layer: "current",
        secondary: true,
      },
    ],
    combinations: [
      {
        id: "A",
        name: "Microsoft-native",
        picks: { pipe: "cribl", siem: "sentinel", lake: "adx", soar: "logic" },
      },
      {
        id: "B",
        name: "Platform consolidation",
        picks: { pipe: "observo", siem: "xsiam", lake: "s3", soar: "xsoar" },
      },
      {
        id: "C",
        name: "Best-of-breed",
        picks: {
          pipe: "cribl",
          siem: "r7",
          lake: "s3",
          soar: "tines",
          intel: "misp",
        },
      },
    ],
    activeCombination: "A",
    decisions: [
      {
        id: "d1",
        status: "accepted",
        text: "Pipeline-first so the SIEM choice stays reversible",
      },
      {
        id: "d2",
        status: "proposed",
        text: "Long-term retention lives in the lake, not the SIEM",
      },
    ],
  });
}

const text = (t: string) => ({ type: "text", text: t });
const para = (t: string) => ({ type: "paragraph", content: [text(t)] });
const heading = (t: string) => ({
  type: "heading",
  attrs: { level: 2 },
  content: [text(t)],
});
const bullets = (items: string[]) => ({
  type: "bulletList",
  content: items.map((t) => ({ type: "listItem", content: [para(t)] })),
});
const tasks = (items: [string, boolean][]) => ({
  type: "taskList",
  content: items.map(([t, checked]) => ({
    type: "taskItem",
    attrs: { checked },
    content: [para(t)],
  })),
});

/** Companion notes page for the example notebook; the copilot reads it as context. */
export function exampleSocDoc(): DocContent {
  return {
    type: "doc",
    content: [
      para(
        "The incumbent SIEM contract renews in 14 months. This notebook compares three ways to replace it without committing budget until a combination is chosen.",
      ),
      heading("Requirements"),
      bullets([
        "12 months of searchable retention for security telemetry.",
        "Detection content managed as code, mapped to MITRE ATT&CK.",
        "No net increase in operations headcount.",
        "Cut over before the incumbent renewal date.",
      ]),
      heading("Open questions"),
      tasks([
        [
          "Confirm ingest volume after pipeline filtering (current estimate 1.8 TB/day).",
          false,
        ],
        [
          "Check whether the threat-intel contract can be cancelled early.",
          false,
        ],
        [
          "Agree the incumbent SIEM parallel-run period with the SOC lead.",
          true,
        ],
      ]),
    ],
  };
}
