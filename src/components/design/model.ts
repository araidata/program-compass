"use client";
import {
  Activity,
  Boxes,
  BrainCircuit,
  Briefcase,
  Cloud,
  Code2,
  Database,
  Eye,
  Fingerprint,
  Laptop,
  Server,
  ShieldCheck,
  Zap,
  type LucideIcon,
  Network,
  Users,
} from "lucide-react";
import type { ComponentKind } from "@/lib/domain/solution-design";

export const kindMeta: Record<
  ComponentKind,
  { label: string; icon: LucideIcon }
> = {
  source: { label: "Telemetry source", icon: Laptop },
  control: { label: "Security control", icon: ShieldCheck },
  server: { label: "Server / workload", icon: Server },
  cloud: { label: "Cloud service", icon: Cloud },
  pipeline: { label: "Pipeline / integration", icon: Activity },
  analytics: { label: "Analytics / detection", icon: BrainCircuit },
  datastore: { label: "Data store", icon: Database },
  automation: { label: "Automation", icon: Zap },
  intel: { label: "Intelligence", icon: Eye },
  identity: { label: "Identity", icon: Fingerprint },
  network: { label: "Network", icon: Network },
  team: { label: "Team / service", icon: Users },
  business: { label: "Business system", icon: Briefcase },
  code: { label: "Engineering", icon: Code2 },
  other: { label: "Component", icon: Boxes },
};

export const zoneColors: Record<string, string> = {
  teal: "var(--primary)",
  blue: "var(--chart-2)",
  violet: "var(--pillar-secops)",
  amber: "var(--caution)",
  green: "var(--positive)",
  rose: "var(--pillar-grc)",
  slate: "var(--subtle-foreground)",
};

export function money(v: number | null | undefined) {
  if (v == null) return "—";
  const a = Math.abs(v);
  const s = v < 0 ? "−" : "";
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${s}$${Math.round(a / 1e3)}k`;
  return `${s}$${Math.round(a)}`;
}
export const signedMoney = (v: number) => (v > 0 ? "+" : "") + money(v);

export const newId = () => crypto.randomUUID().slice(0, 12);

/** Brand-neutral, stable avatar colour for a vendor name. */
export function vendorHue(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `oklch(0.56 0.13 ${h})`;
}

export async function call<T>(
  url: string,
  init?: RequestInit & { json?: unknown },
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers:
      init?.json !== undefined
        ? { "content-type": "application/json" }
        : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : undefined,
  });
  const body = (await response.json().catch(() => null)) as {
    data?: T;
    error?: { message: string };
  } | null;
  if (!response.ok)
    throw Object.assign(new Error(body?.error?.message ?? "Request failed"), {
      status: response.status,
    });
  return body!.data as T;
}
