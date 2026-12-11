import { ApiError, randomBase62 } from "@salonstaff/shared";
import type { Env } from "../env";
import { stripMetadata, UnreadableImage } from "./image-metadata";
import { isLocal } from "./local";

/** What a file really is, judged by its first bytes, never by its name or the browser's word. */
function sniff(bytes: Uint8Array): { type: string; ext: string } | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return { type: "image/jpeg", ext: "jpg" };
  if (starts(0x89, 0x50, 0x4e, 0x47)) return { type: "image/png", ext: "png" };
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45)
    return { type: "image/webp", ext: "webp" };
  // An `ftyp` box alone is any ISO media file (a video too): it must name a HEIF picture brand.
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70 &&
    HEIF_BRANDS.has(String.fromCharCode(...bytes.subarray(8, 12)))
  )
    return { type: "image/heic", ext: "heic" };
  if (starts(0x25, 0x50, 0x44, 0x46)) return { type: "application/pdf", ext: "pdf" };
  return null;
}

const HEIF_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1"]);

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export type UploadKind = "image" | "pdf";

/**
 * Checks an upload without storing it (also what a dry run does): its size, and what its bytes
 * say it is.
 */
export async function inspectUpload(
  file: File,
  allow: UploadKind[],
): Promise<{ bytes: Uint8Array; type: string; ext: string }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError("file_too_large", { hint: "Upload a file of 8MB or less." });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes.subarray(0, 16));
  const allowed =
    kind &&
    ((kind.type.startsWith("image/") && allow.includes("image")) ||
      (kind.ext === "pdf" && allow.includes("pdf")));
  if (!kind || !allowed) {
    throw new ApiError("file_not_supported", {
      hint: allow.includes("pdf")
        ? "Upload a PDF, JPG, PNG, WebP or HEIC file."
        : "Upload a JPG, PNG, WebP or HEIC image.",
    });
  }
  return { bytes, ...kind };
}

/**
 * What a dry run of a public picture checks: `inspectUpload`, and that its metadata can be taken
 * out (a picture that can't be read is refused when stored, so the dry run says so too).
 */
export async function inspectPicture(file: File): Promise<void> {
  const { bytes, type } = await inspectUpload(file, ["image"]);
  publicBytes(bytes, type);
}

/**
 * Stores an upload under an unguessable, never-reused name. `public` goes to MEDIA (served
 * at MEDIA_URL); `private` goes to PRIVATE (read only by staff, deleted once decided).
 */
export async function storeUpload(
  env: Env,
  file: File,
  options: { bucket: "public" | "private"; allow: UploadKind[] },
): Promise<{ key: string }> {
  const { bytes, type, ext } = await inspectUpload(file, options.allow);
  const key = `${randomBase62(18)}.${ext}`;
  const bucket = options.bucket === "public" ? env.MEDIA : env.PRIVATE;
  // What anyone can fetch carries no location, device or time. Evidence for staff stays whole.
  const stored = options.bucket === "public" ? publicBytes(bytes, type) : bytes;
  await bucket.put(key, stored, {
    ...(options.bucket === "public" ? { customMetadata: CLEAN } : {}),
    httpMetadata: {
      contentType: type,
      cacheControl:
        options.bucket === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
    },
  });
  return { key };
}

/**
 * A public picture without its metadata. One whose structure can't be followed is refused: its
 * metadata couldn't be taken out, so it isn't published.
 */
function publicBytes(bytes: Uint8Array, type: string): Uint8Array {
  try {
    return stripMetadata(bytes, type);
  } catch (error) {
    if (!(error instanceof UnreadableImage)) throw error;
    throw new ApiError("file_not_supported", {
      detail: "That picture couldn't be read",
      hint: "It may be damaged or cut short. Save it again (or take a screenshot of it) and upload that.",
    });
  }
}

/**
 * Marks a public file as stored without its metadata, by the current rules. "1" was before a
 * JPEG's trailer (a Motion Photo's video) was cut, so those are done again.
 */
export const CLEAN_VERSION = "2";
const CLEAN = { clean: CLEAN_VERSION };
/** A stored picture the clean-up can't read: left alone, and not tried again. */
const UNREADABLE = { clean: `unreadable-${CLEAN_VERSION}` };

/**
 * Photos stored before metadata was taken out on upload still carry theirs. The daily clean-up
 * calls this: it rewrites up to `limit` of them without it and marks them, so in time every
 * public photo is clean and this finds nothing to do. Returns how many it rewrote.
 */
export async function cleanStoredPhotos(env: Env, limit = 200): Promise<number> {
  let cleaned = 0;
  let cursor: string | undefined;
  // At most 20 pages a run: a bucket bigger than that is finished over the following days.
  for (let page = 0; page < 20 && cleaned < limit; page++) {
    const listed = await env.MEDIA.list({
      limit: 500,
      include: ["customMetadata", "httpMetadata"],
      ...(cursor ? { cursor } : {}),
    });
    for (const item of listed.objects) {
      if (cleaned >= limit) break;
      const done = item.customMetadata?.clean;
      if (done === CLEAN.clean || done === UNREADABLE.clean || !UPLOAD_KEY_RE.test(item.key))
        continue;
      const object = await env.MEDIA.get(item.key);
      if (!object) continue;
      const type = object.httpMetadata?.contentType ?? "";
      const original = new Uint8Array(await object.arrayBuffer());
      let bytes: Uint8Array = original;
      let marker = CLEAN;
      try {
        bytes = stripMetadata(original, type);
      } catch (error) {
        if (!(error instanceof UnreadableImage)) throw error;
        // Kept as it is but logged: staff can look at it and take it down.
        console.error(JSON.stringify({ level: "error", event: "photo_unreadable", key: item.key }));
        marker = UNREADABLE;
      }
      // Only if it's still the file that was read: one deleted or replaced meanwhile stays so.
      const written = await env.MEDIA.put(item.key, bytes, {
        customMetadata: marker,
        httpMetadata: object.httpMetadata ?? {},
        onlyIf: { etagMatches: object.etag },
      });
      if (written && marker === CLEAN) cleaned++;
    }
    if (!listed.truncated) break;
    cursor = listed.cursor;
  }
  return cleaned;
}

/** 30 uploads a minute per person (UPLOAD_RATE_LIMITER). */
export async function requireUploadAllowance(env: Env, userId: string): Promise<void> {
  if (isLocal(env) && env.RATE_LIMITS === "off") return;
  const { success } = await env.UPLOAD_RATE_LIMITER.limit({ key: `upload:${userId}` });
  if (!success) {
    throw new ApiError("rate_limited", {
      detail: "Too many uploads in a minute",
      hint: "Wait a minute, then try again.",
    });
  }
}

/** Deletes stored files, logging (never throwing) on failure: the change they belonged to is done. */
export async function deleteUploads(
  env: Env,
  bucket: "public" | "private",
  keys: (string | null | undefined)[],
): Promise<void> {
  await Promise.all(
    keys.map((key) =>
      deleteUpload(env, bucket, key).catch((error: unknown) =>
        console.error(
          JSON.stringify({
            level: "error",
            event: "file_delete_failed",
            bucket,
            message: error instanceof Error ? error.message : String(error),
          }),
        ),
      ),
    ),
  );
}

/** Stored keys look like `<18 bytes of base62>.<ext>`. */
export const UPLOAD_KEY_RE = /^[0-9A-Za-z]{20,32}\.(jpg|png|webp|heic|pdf)$/;

export const mediaUrl = (env: Env, key: string | null | undefined) =>
  key ? `${env.MEDIA_URL}/${key}` : null;

export async function deleteUpload(
  env: Env,
  bucket: "public" | "private",
  key: string | null | undefined,
) {
  if (key) await (bucket === "public" ? env.MEDIA : env.PRIVATE).delete(key);
}
