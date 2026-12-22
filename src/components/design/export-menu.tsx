"use client";
import { useState } from "react";
import {
  BookOpen,
  ClipboardCopy,
  Download,
  FileText,
  ImageDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { notify } from "@/components/ui/toast";
import {
  copyDiagram,
  downloadDiagram,
  markings,
  PAPER_LABEL,
  papers,
  printDiagram,
  type Marking,
  type Paper,
} from "./design-export";
import { useExportOptions } from "./preferences";

/** Sends the diagram on screen out of Compass as a PDF or an image. */
export function ExportMenu({
  title,
  subtitle,
  onBook,
}: {
  title: string;
  subtitle: string;
  onBook: () => void;
}) {
  const { paper, setPaper, marking, setMarking } = useExportOptions();
  const [busy, setBusy] = useState(false);
  const info = { title, subtitle, marking };
  const run = async (job: () => Promise<void>, done?: string) => {
    setBusy(true);
    try {
      await job();
      if (done) notify({ type: "success", title: done });
    } catch (e) {
      notify({
        type: "error",
        title: "Could not export the diagram",
        description: (e as Error).message,
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            title="Export: PDF or image"
            aria-label="Export"
            disabled={busy}
          />
        }
      >
        <Download />
      </MenuTrigger>
      <MenuContent className="w-64">
        <MenuItem onClick={() => void run(() => printDiagram(info, paper))}>
          <FileText aria-hidden="true" />
          Print or save as PDF
        </MenuItem>
        <MenuItem
          onClick={() =>
            void run(() => downloadDiagram(info), "Image downloaded")
          }
        >
          <ImageDown aria-hidden="true" />
          Download PNG image
        </MenuItem>
        <MenuItem
          onClick={() => void run(() => copyDiagram(info), "Image copied")}
        >
          <ClipboardCopy aria-hidden="true" />
          Copy image
        </MenuItem>
        <MenuItem onClick={onBook}>
          <BookOpen aria-hidden="true" />
          Print notebook as a book…
        </MenuItem>
        <MenuSeparator />
        <MenuGroup>
          <MenuLabel>PDF page size</MenuLabel>
          <MenuRadioGroup
            aria-label="PDF page size"
            value={paper}
            onValueChange={(v) => setPaper(v as Paper)}
          >
            {papers.map((p) => (
              <MenuRadioItem key={p} value={p} closeOnClick={false}>
                {PAPER_LABEL[p]}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuLabel>Footer marking</MenuLabel>
          <MenuRadioGroup
            aria-label="Footer marking"
            value={marking}
            onValueChange={(v) => setMarking(v as Marking)}
          >
            {markings.map((m) => (
              <MenuRadioItem key={m || "none"} value={m} closeOnClick={false}>
                {m || "None"}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
