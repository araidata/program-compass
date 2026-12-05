"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  RecordEditor,
  type RecordDraft,
} from "@/components/planning/record-editor";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import type { Profile } from "@/lib/domain/context";
const labels = {
  mission: "Mission",
  sector: "Sector",
  criticalServices: "Critical services",
  dependencies: "Critical dependencies",
  publicSafetyImpact: "Public safety and operational consequences",
  regulatoryDrivers: "Regulatory and business drivers",
  complexityNotes: "Complexity and growth assumptions",
};
export function OrganizationProfile({ profile }: { profile: Profile | null }) {
  const [draft, setDraft] = useState<RecordDraft | null>(null);
  const router = useRouter();
  function edit() {
    const { id, revision, ...values } = profile ?? {
      id: "",
      revision: "",
      mission: null,
      sector: null,
      criticalServices: null,
      dependencies: null,
      publicSafetyImpact: null,
      regulatoryDrivers: null,
      complexityNotes: null,
    };
    setDraft({ kind: "profile", id: id || undefined, revision, values });
  }
  return (
    <Section
      title="Organization profile"
      description="Business context for strategic planning."
    >
      <dl className="grid grid-cols-2 gap-4">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key}>
            <dt className="text-meta text-muted-foreground">{label}</dt>
            <dd>{profile?.[key as keyof typeof labels] || "Not recorded"}</dd>
          </div>
        ))}
      </dl>
      <Button className="mt-4" size="sm" variant="outline" onClick={edit}>
        Edit profile
      </Button>
      {draft && (
        <RecordEditor
          title="Edit organization profile"
          draft={draft}
          fields={Object.entries(labels).map(([key, label]) => ({
            key,
            label,
            type: key === "sector" ? "text" : "textarea",
          }))}
          endpoint="/api/context"
          deletable={false}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null);
            router.refresh();
          }}
        />
      )}
    </Section>
  );
}
