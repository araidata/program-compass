"use client";
import { useCallback, useEffect, useState } from "react";
import { notify } from "@/components/ui/toast";
import { normalizeWebsite, websiteKey } from "@/lib/domain/website";
import type { PreviewState } from "@/lib/server/technology-preview";
import { send } from "./model";
import shippedDates from "./website-previews.json";

const API = "/api/technology/previews";
/** Pictures that ship with the app, by link, with the day they were taken. */
const shippedOn = (url: string) =>
  (shippedDates as Record<string, string>)[websiteKey(url)];

export type SitePicture = {
  src: string | null;
  at: string | null;
  status: PreviewState["status"];
  shipped: boolean;
  retry: () => void;
  upload: (file: File) => Promise<void>;
};

/** Ask for a saved product's picture without holding up the save. */
export function startPicture(technologyId: string, link: string) {
  const url = normalizeWebsite(link);
  if (url && !shippedOn(url))
    void send(API, "POST", { technologyId }).catch(() => {});
}

/** Shrinks to what the card needs, so a large screenshot uploads quickly. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1320 / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.min(2800, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    bitmap,
    0,
    0,
    canvas.width,
    Math.round(bitmap.height * scale),
  );
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.88).split(",")[1];
}

/**
 * The picture for a link: shipped with the app, else stored, else taken now.
 * Taking one needs an editor and a saved link; the server tries each link once.
 */
export function useSitePicture(
  link: string,
  saved: { id: string; url: string } | null,
  canEdit: boolean,
): SitePicture {
  const url = normalizeWebsite(link) ?? "";
  const shipped = url ? shippedOn(url) : undefined;
  const [found, setFound] = useState<(PreviewState & { url: string }) | null>(
    null,
  );
  const state = found?.url === url ? found : null;
  const id = canEdit && saved?.url === link ? saved.id : null;
  const look = Boolean(url) && !shipped;

  useEffect(() => {
    if (!look) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let asked = false;
    const check = async () => {
      try {
        const next = await send<PreviewState>(
          `${API}?url=${encodeURIComponent(url)}`,
          "GET",
        );
        if (!live) return;
        if (next.status === "none" && id && !asked) {
          asked = true;
          setFound({ url, status: "working", at: null });
          void send(API, "POST", { technologyId: id }).catch(() => {});
          timer = setTimeout(check, 3000);
          return;
        }
        setFound({ ...next, url });
        if (next.status === "working") timer = setTimeout(check, 3000);
      } catch {
        // The card simply keeps showing the domain.
        if (live) setFound({ url, status: "none", at: null });
      }
    };
    void check();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [url, id, look]);

  const retry = () => {
    if (!id) return;
    setFound({ url, status: "working", at: null });
    send<PreviewState>(API, "POST", { technologyId: id, retry: true })
      .then((next) => setFound({ ...next, url }))
      .catch(() => setFound({ url, status: "unavailable", at: null }));
  };

  const upload = useCallback(
    async (file: File) => {
      try {
        const next = await send<PreviewState>(API, "PUT", {
          url,
          image: await shrink(file),
        });
        setFound({ ...next, url });
        notify({ type: "success", title: "Picture saved" });
      } catch {
        notify({
          type: "error",
          title: "Picture not saved",
          description: "Use a PNG, JPEG or WebP picture.",
        });
      }
    },
    [url],
  );

  // A copied screenshot can be pasted anywhere in the panel; text is left alone.
  const paste = canEdit && look && state?.status !== "ready";
  useEffect(() => {
    if (!paste) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) =>
        f.type.startsWith("image/"),
      );
      if (!file) return;
      e.preventDefault();
      void upload(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [paste, upload]);

  return {
    src: shipped
      ? `/technology-previews/${websiteKey(url)}.webp`
      : state?.status === "ready"
        ? `${API}/${websiteKey(url)}?v=${encodeURIComponent(state.at ?? "")}`
        : null,
    at: shipped ? `${shipped}T12:00:00` : (state?.at ?? null),
    status: shipped ? "ready" : (state?.status ?? "none"),
    shipped: Boolean(shipped),
    retry,
    upload,
  };
}
