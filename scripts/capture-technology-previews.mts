/**
 * Takes website pictures in bulk and ships them with the app. New links get
 * theirs automatically (server/technology-preview.ts); this is for large loads.
 *   npx tsx scripts/capture-technology-previews.mts <links.txt> [--force]
 * links.txt holds one web address per line. Sites that refuse the visit are
 * skipped; nothing here works around a bot check.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { normalizeWebsite, websiteKey } from "../src/lib/domain/website";
import {
  openPictureBrowser,
  takePicture,
} from "../src/lib/server/site-picture";

const [file, flag] = process.argv.slice(2);
if (!file) throw new Error("Pass a file with one web address per line");
const folder = "public/technology-previews";
const manifestPath = "src/components/technology/website-previews.json";
mkdirSync(folder, { recursive: true });
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<
  string,
  string
>;
const today = new Date().toLocaleDateString("en-CA");
const urls = readFileSync(file, "utf8")
  .split(/\r?\n/)
  .map((l) => normalizeWebsite(l))
  .filter((u): u is string => Boolean(u));
const queue = [...new Set(urls)].filter((u) => {
  const key = websiteKey(u);
  return (
    flag === "--force" || !manifest[key] || !existsSync(`${folder}/${key}.webp`)
  );
});
const { browser, close } = await openPictureBrowser(undefined, Infinity);
await Promise.all(
  Array.from({ length: 8 }, async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        const key = websiteKey(url);
        writeFileSync(`${folder}/${key}.webp`, await takePicture(browser, url));
        manifest[key] = today;
        console.log("ok", key, url);
      } catch (e) {
        console.log("skipped", url, String((e as Error).message).slice(0, 90));
      }
    }
  }),
);
await close();
writeFileSync(
  manifestPath,
  JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 2) +
    "\n",
);
