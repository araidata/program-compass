"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function SettingsForms({
  financialDepartment,
  name,
  dateFormat,
  assessmentName,
}: {
  financialDepartment: { id: string; name: string };
  name: string;
  dateFormat: string;
  assessmentName?: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(
    event: React.FormEvent<HTMLFormElement>,
    url: string,
    method: string,
  ) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (response.status === 401) {
        router.replace("/login?reason=expired");
        router.refresh();
        return;
      }
      setStatus(
        response.ok
          ? "Saved."
          : "Unable to save. Check the values and your access.",
      );
      if (response.ok) router.refresh();
    } catch {
      setStatus("Unable to save. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="space-y-5 rounded-lg border bg-card p-5"
      aria-labelledby="configuration-heading"
    >
      <h2 id="configuration-heading" className="text-section">
        Application configuration
      </h2>
      <form
        className="max-w-lg space-y-3"
        onSubmit={(event) => save(event, "/api/settings", "PATCH")}
      >
        <label className="block text-dense font-medium">
          Organization name
          <input
            className="form-input mt-1 block w-full"
            name="name"
            defaultValue={name}
            maxLength={150}
            required
          />
        </label>
        <label className="block text-dense font-medium">
          Financial department
          <input
            aria-label="Financial department"
            className="form-input mt-1 block w-full"
            value={financialDepartment.name}
            readOnly
          />
          <span className="mt-1 block text-meta text-muted-foreground">
            Financial ownership is separate from the pillars, teams and
            positions configured in Workforce.
          </span>
        </label>
        <label className="block text-dense font-medium">
          Date display preference
          <select
            className="form-input mt-1 block w-full"
            name="dateFormat"
            defaultValue={dateFormat}
          >
            <option>YYYY-MM-DD</option>
            <option>MM/DD/YYYY</option>
          </select>
        </label>
        <label className="block text-dense font-medium">
          Current assessment name
          <input
            className="form-input mt-1 block w-full"
            name="currentAssessmentName"
            defaultValue={assessmentName ?? ""}
            maxLength={150}
            placeholder="Name this working assessment"
          />
        </label>
        <Button type="submit" disabled={busy}>
          Save settings
        </Button>
      </form>
      <p className="text-meta text-muted-foreground">
        Pillar and team names are edited under Pillars &amp; teams.
      </p>
      <p role="status" aria-live="polite" className="text-dense">
        {status}
      </p>
    </section>
  );
}
