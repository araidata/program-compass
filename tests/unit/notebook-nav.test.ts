import { test } from "node:test";
import assert from "node:assert/strict";
import { AppWindow, Atom, BookOpen, Bot, Cloud, Cpu, Crosshair, Factory, Fingerprint, LockKeyhole, Mail, MapPin, Network, Radar, ShieldCheck, Smartphone, TabletSmartphone, Wrench } from "lucide-react";
import {
  notebookIcon,
  pageBadge,
} from "../../src/components/design/notebook-nav";

test("option canvases get a numbered badge and a short name", () => {
  assert.deepEqual(pageBadge("Option 2 — Cortex XSIAM + Unit 42", "canvas"), {
    mark: "2",
    name: "Cortex XSIAM + Unit 42",
    meta: "Option 2",
  });
  assert.equal(pageBadge("Option 1 - Rapid7", "canvas")?.mark, "1");
});

test("current state is marked as the baseline", () => {
  const b = pageBadge("Current State", "canvas");
  assert.equal(b?.mark, MapPin);
  assert.equal(b?.meta, "Baseline");
});

test("documents and other canvases keep their plain titles", () => {
  assert.equal(pageBadge("Option comparison & trade-offs", "doc"), null);
  assert.equal(pageBadge("Target architecture", "canvas"), null);
});

test("notebook icons follow the topic in the title", () => {
  assert.equal(notebookIcon("SOC modernization (example)"), Radar);
  assert.equal(
    notebookIcon("Quantum Readiness & Post-Quantum Cryptography"),
    Atom,
  );
  assert.equal(notebookIcon("Untitled"), BookOpen);
});

test("every Production notebook topic gets its own icon", () => {
  const cases: [string, unknown][] = [
    ["Next-Generation Security Operations & AI Defense", ShieldCheck],
    ["Enterprise AI Security & Governance", Bot],
    ["Quantum Readiness & Post-Quantum Cryptography Migration", Atom],
    ["IoT & OT Security Architecture", Cpu],
    ["SCADA & Industrial Control System Security", Factory],
    ["CJIS Segmentation Architecture", LockKeyhole],
    ["AWS Cloud Security & Compliance for CJIS and HIPAA Data", Cloud],
    ["Exposure Management, Prioritization & Remediation", Crosshair],
    ["Patch Management & Remediation", Wrench],
    ["Identity & Privileged Access Security", Fingerprint],
    ["Zero Trust & Network Security", Network],
    ["Email & Collaboration Security", Mail],
    ["SaaS Security", AppWindow],
    ["Mobile Device Management: Organization iPhones & CJIS", Smartphone],
    ["Secure BYOD: Personal Phones, Tablets & Laptops", TabletSmartphone],
  ];
  for (const [title, icon] of cases) assert.equal(notebookIcon(title), icon, title);
  assert.equal(new Set(cases.map(([t]) => notebookIcon(t))).size, cases.length);
});
