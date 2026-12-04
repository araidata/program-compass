"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable, EmptyRow, Td, Th, Tr } from "@/components/ui/table";
import { RowActions } from "@/components/ui/row-actions";
import { Button } from "@/components/ui/button";

type Cycle = { id: string; name: string; asOf: string; notes: string | null };

/**
 * Captured planning cycles: rename, edit notes or delete. Capturing stays in
 * the top bar; the frozen data of a cycle is never edited here.
 */
export function CycleSettings({ initial }: { initial: Cycle[] }) {
  const router = useRouter();
  const [cycles, setCycles] = useState(initial);
  const [editing, setEditing] = useState<Cycle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  async function save() {
    if (!editing) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/cycles/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editing.name,
          notes: editing.notes?.trim() ? editing.notes : null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Save failed");
      setCycles((all) => all.map((c) => (c.id === editing.id ? editing : c)));
      setEditing(null);
      setStatus("Cycle saved");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-body font-semibold">Captured planning cycles</h2>
        <p className="text-dense text-muted-foreground">
          Rename or delete snapshots taken with Capture cycle in the top bar.
          Deleting a cycle removes only that snapshot; current records are not
          changed.
        </p>
        <p role="status" className="text-dense text-positive">
          {status}
        </p>
      </div>
      <DataTable caption="Captured planning cycles">
        <thead>
          <tr>
            <Th className="w-[40%]">Name</Th>
            <Th>Captured</Th>
            <Th>Notes</Th>
            <Th className="w-16" align="right">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {cycles.map((c) =>
            editing?.id === c.id ? (
              <Tr key={c.id} selected>
                <Td colSpan={4}>
                  <form
                    className="grid grid-cols-[1fr_1fr_auto] items-end gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save();
                    }}
                  >
                    <label className="block text-dense">
                      Name
                      <input
                        required
                        autoFocus
                        maxLength={150}
                        className="form-input mt-1"
                        value={editing.name}
                        onChange={(e) =>
                          setEditing({ ...editing, name: e.target.value })
                        }
                      />
                    </label>
                    <label className="block text-dense">
                      Notes
                      <input
                        maxLength={4000}
                        className="form-input mt-1"
                        value={editing.notes ?? ""}
                        onChange={(e) =>
                          setEditing({ ...editing, notes: e.target.value })
                        }
                      />
                    </label>
                    <span className="flex gap-2">
                      <Button type="submit" size="sm" disabled={busy}>
                        {busy ? "Saving…" : "Save"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setEditing(null);
                          setError("");
                        }}
                      >
                        Cancel
                      </Button>
                    </span>
                    {error && (
                      <p role="alert" className="col-span-3 text-critical">
                        {error}
                      </p>
                    )}
                  </form>
                </Td>
              </Tr>
            ) : (
              <Tr key={c.id}>
                <Td className="font-medium">{c.name}</Td>
                <Td className="whitespace-nowrap tabular">{c.asOf}</Td>
                <Td className="text-muted-foreground">{c.notes || "—"}</Td>
                <Td align="right">
                  <RowActions
                    name={c.name}
                    onEdit={() => {
                      setError("");
                      setEditing({ ...c });
                    }}
                    url={`/api/cycles/${c.id}`}
                    warning="The snapshot cannot be recovered."
                    onDeleted={() => {
                      setCycles((all) => all.filter((x) => x.id !== c.id));
                      setStatus("Cycle deleted");
                      router.refresh();
                    }}
                  />
                </Td>
              </Tr>
            ),
          )}
          {!cycles.length && (
            <EmptyRow
              colSpan={4}
              title="No captured cycles"
              description="Use Capture cycle in the top bar to freeze the current assessment."
            />
          )}
        </tbody>
      </DataTable>
    </section>
  );
}
