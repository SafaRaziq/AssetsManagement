/**
 * Make the small preview photos for asset photos that were uploaded BEFORE
 * previews existed (2026-12-22). New photos get their preview when they are
 * saved (saveAsset in app/(app)/assets/actions.ts), so this runs only once.
 *
 *   npm run photos:previews
 *
 * For every asset with a photo: if "<photo>.thumb.webp" is missing, download
 * the photo, shrink it with sharp (same settings as lib/photo-thumbs.ts) and
 * upload the preview next to it. Safe to run again: it skips what exists.
 *
 * Developer script: it uses the SECRET key (bypasses RLS), like the demo-data
 * scripts. Never run it from the app.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const BUCKET = "asset-files";
const THUMB_SIZE = 480; // keep in step with lib/photo-thumbs.ts

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

/** Same rule as thumbPathOf() in lib/photo-thumbs.ts and public.photo_thumb_path(). */
const thumbPathOf = (path) => path.replace(/\.[^./]+$/, "") + ".thumb.webp";

const { data: assets, error } = await db.from("assets").select("asset_tag, photo_path").not("photo_path", "is", null);
if (error) throw error;
console.log(`${assets.length} assets have a photo.`);

let made = 0, skipped = 0, failed = 0, before = 0, after = 0;
for (const { asset_tag, photo_path } of assets) {
  const thumbPath = thumbPathOf(photo_path);

  // Already there? (list the folder and look for the preview's file name)
  const folder = thumbPath.slice(0, thumbPath.lastIndexOf("/"));
  const fileName = thumbPath.slice(thumbPath.lastIndexOf("/") + 1);
  const { data: files } = await db.storage.from(BUCKET).list(folder, { search: fileName });
  if (files?.some((f) => f.name === fileName)) { skipped++; continue; }

  const download = await db.storage.from(BUCKET).download(photo_path);
  if (download.error) { console.warn(`${asset_tag}: cannot download ${photo_path}`); failed++; continue; }
  const input = Buffer.from(await download.data.arrayBuffer());
  const thumb = await sharp(input)
    .rotate()
    .resize(THUMB_SIZE, THUMB_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
  const upload = await db.storage.from(BUCKET).upload(thumbPath, thumb, { contentType: "image/webp" });
  if (upload.error) { console.warn(`${asset_tag}: upload failed: ${upload.error.message}`); failed++; continue; }

  made++;
  before += input.length;
  after += thumb.length;
  console.log(`${asset_tag}: ${Math.round(input.length / 1024)} KB -> ${Math.round(thumb.length / 1024)} KB`);
}

console.log(`\nDone: ${made} made, ${skipped} already there, ${failed} failed.`);
if (made) console.log(`Photos ${Math.round(before / 1024)} KB -> previews ${Math.round(after / 1024)} KB.`);
