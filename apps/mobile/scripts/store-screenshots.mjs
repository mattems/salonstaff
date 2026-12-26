/**
 * Renders the store screenshots from store/screenshots.html with headless Chrome (needs Google
 * Chrome and `bun install`, for the fonts): `node scripts/store-screenshots.mjs [ios|ios-medium|android]`.
 * What they show and how to retake the screens in them: docs/store-listing.md, Screenshots.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const CHROME =
  process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const storeDir = fileURLToPath(new URL("../store/", import.meta.url));

/** Each folder of finished images: whose captures it uses, and its size in pixels. */
const SETS = {
  ios: { store: "ios", width: 1320, height: 2868 },
  "ios-medium": { store: "ios", width: 1206, height: 2622 },
  android: { store: "android", width: 1080, height: 1920 },
};
/** The finished files, in the order the stores show them: PANELS' order in screenshots.html. */
const NAMES = [
  "01-jobs",
  "02-job-ad",
  "03-conversation",
  "04-portfolio",
  "05-profile",
  "06-share",
  "07-verification",
  "08-applicants",
];

const wanted = process.argv.slice(2);
const unknown = wanted.filter((name) => !(name in SETS));
if (unknown.length) {
  console.error(`Unknown set: ${unknown.join(", ")}. Use ${Object.keys(SETS).join(", ")}.`);
  process.exit(1);
}

/** Width, height and colour type from a PNG's header: both stores refuse transparency (type 6). */
function pngInfo(file) {
  const header = readFileSync(file).subarray(0, 26);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20), colour: header[25] };
}

const profile = mkdtempSync(join(tmpdir(), "store-screenshots-"));
try {
  for (const name of wanted.length ? wanted : Object.keys(SETS)) {
    const { store, width, height } = SETS[name];
    mkdirSync(join(storeDir, name), { recursive: true });
    NAMES.forEach((file, i) => {
      const page = pathToFileURL(join(storeDir, "screenshots.html"));
      page.search = `store=${store}&panel=${i + 1}`;
      const out = join(storeDir, name, `${file}.png`);
      execFileSync(
        CHROME,
        [
          "--headless",
          "--disable-gpu",
          "--hide-scrollbars",
          "--force-device-scale-factor=1",
          `--user-data-dir=${profile}`,
          `--window-size=${width},${height}`,
          "--virtual-time-budget=4000",
          `--screenshot=${out}`,
          page.href,
        ],
        { stdio: "ignore", timeout: 60_000 },
      );
      const png = pngInfo(out);
      if (png.width !== width || png.height !== height || png.colour !== 2) {
        throw new Error(`${out} is ${png.width}×${png.height}, colour type ${png.colour}`);
      }
      console.log(`${name}/${file}.png  ${width}×${height}`);
    });
  }
} finally {
  rmSync(profile, { recursive: true, force: true });
}
