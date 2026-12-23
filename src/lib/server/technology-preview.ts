import "server-only";
import { z } from "zod";
import sharp from "sharp";
import { db } from "./db";
import { HttpError } from "./errors";
import { normalizeWebsite, websiteKey } from "@/lib/domain/website";

export type PreviewState = {
  status: "none" | "working" | "ready" | "unavailable";
  at: string | null;
};
const RUN_LIMIT_MS = 90_000;
const MAX_RUNNING = 2;

export const captureInput = z
  .object({ technologyId: z.string().max(100), retry: z.boolean().optional() })
  .strict();
export const uploadInput = z
  .object({
    url: z.string().max(500),
    image: z.base64().max(4_000_000),
  })
  .strict();

const fields = { url: true, status: true, attemptedAt: true } as const;
type Row = { url: string; status: string; attemptedAt: Date };
function state(row: Row | null, url: string): PreviewState {
  if (!row || row.url !== url) return { status: "none", at: null };
  // A run that never reported back was cut short.
  const stale =
    row.status === "working" &&
    Date.now() - row.attemptedAt.getTime() > RUN_LIMIT_MS;
  return {
    status: stale ? "unavailable" : (row.status as PreviewState["status"]),
    at: row.attemptedAt.toISOString(),
  };
}

export async function previewState(input: string): Promise<PreviewState> {
  const url = normalizeWebsite(input);
  if (!url) throw new HttpError(400, "Enter a web address");
  return state(
    await db().technologyPreview.findUnique({
      where: { urlKey: websiteKey(url) },
      select: fields,
    }),
    url,
  );
}

export async function previewImage(urlKey: string) {
  const row = await db().technologyPreview.findUnique({ where: { urlKey } });
  return row?.status === "ready" ? Buffer.from(row.image, "base64") : null;
}

/** Only a link already saved on a product is ever visited. */
export async function capturePreview({
  technologyId,
  retry,
}: z.infer<typeof captureInput>): Promise<PreviewState> {
  const client = db();
  const tech = await client.technology.findUnique({
    where: { id: technologyId },
    select: { websiteUrl: true },
  });
  const url = normalizeWebsite(tech?.websiteUrl ?? "");
  if (!url) throw new HttpError(404, "This product has no website link");
  const urlKey = websiteKey(url);
  const current = await previewState(url);
  if (current.status === "ready" || current.status === "working")
    return current;
  if (current.status === "unavailable" && !retry) return current;
  const running = await client.technologyPreview.count({
    where: {
      status: "working",
      attemptedAt: { gt: new Date(Date.now() - RUN_LIMIT_MS) },
    },
  });
  if (running >= MAX_RUNNING) return { status: "none", at: null };

  const start = new Date();
  await client.technologyPreview.upsert({
    where: { urlKey },
    create: { urlKey, url, status: "working", attemptedAt: start },
    update: { url, status: "working", attemptedAt: start, image: "" },
  });
  let image = "";
  try {
    const { openPictureBrowser, takePicture } = await import("./site-picture");
    const session = await openPictureBrowser();
    try {
      image = (await takePicture(session.browser, url)).toString("base64");
    } finally {
      await session.close();
    }
  } catch (error) {
    console.warn(
      "Website picture not taken:",
      String((error as Error).message)
        .split("\n")[0]
        .slice(0, 200),
    );
  }
  // An upload that arrived meanwhile wins.
  await client.technologyPreview.updateMany({
    where: { urlKey, status: "working", attemptedAt: start },
    data: {
      status: image ? "ready" : "unavailable",
      source: "captured",
      image,
    },
  });
  return previewState(url);
}

export async function uploadPreview(
  input: z.infer<typeof uploadInput>,
): Promise<PreviewState> {
  const url = normalizeWebsite(input.url);
  if (!url) throw new HttpError(400, "Enter a web address");
  let image: string;
  try {
    // Re-encoding keeps pixels only: no metadata, scripts or odd formats.
    const source = sharp(Buffer.from(input.image, "base64"), {
      limitInputPixels: 40_000_000,
    });
    const { format } = await source.metadata();
    if (!["png", "jpeg", "webp"].includes(format ?? "")) throw new Error();
    const resized = await source
      .rotate()
      .resize({ width: 660 })
      .webp({ quality: 60 })
      .toBuffer({ resolveWithObject: true });
    image = (
      resized.info.height > 1400
        ? await sharp(resized.data)
            .extract({ left: 0, top: 0, width: 660, height: 1400 })
            .webp({ quality: 60 })
            .toBuffer()
        : resized.data
    ).toString("base64");
  } catch {
    throw new HttpError(400, "Use a PNG, JPEG or WebP picture");
  }
  const urlKey = websiteKey(url);
  const data = {
    url,
    status: "ready",
    source: "uploaded",
    image,
    attemptedAt: new Date(),
  };
  await db().technologyPreview.upsert({
    where: { urlKey },
    create: { urlKey, ...data },
    update: data,
  });
  return previewState(url);
}
