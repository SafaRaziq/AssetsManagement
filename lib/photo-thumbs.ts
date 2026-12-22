import "server-only";

/**
 * Small preview photos ("thumbnails") for the lists.
 *
 * A phone photo is often 1-4 MB, but a list shows it as a 40 px square or a
 * small card. So next to every asset photo we save a SMALL copy:
 *
 *   asset-files/{org}/{asset}/photo-1797839280604.jpg         (the real photo)
 *   asset-files/{org}/{asset}/photo-1797839280604.thumb.webp  (its preview)
 *
 * The preview sits in the same folder, so the same storage rules (who may
 * read it) apply. Lists ask for the preview first and fall back to the real
 * photo when there is none (see displayPhotoUrls in lib/asset-pages.ts).
 * The asset page and the edit page still show the real photo.
 */

/** Longest side of a preview, in pixels (a list card is ~250 px wide; x2 for sharp phone screens). */
export const THUMB_SIZE = 480;

/**
 * Path of the preview of a photo: same folder and name, ".thumb.webp" at the end.
 * The database has the same rule (public.photo_thumb_path) for its storage policy.
 */
export function thumbPathOf(photoPath: string): string {
  return photoPath.replace(/\.[^./]+$/, "") + ".thumb.webp";
}

/**
 * Make the preview: turn the photo upright (phone photos store their rotation
 * separately), shrink it to fit THUMB_SIZE x THUMB_SIZE (never enlarge) and
 * save it as WebP, which is small. A 2 MB photo becomes roughly 10-30 KB.
 *
 * sharp (the image library) is loaded only here, when a preview is made: if it
 * ever cannot load, only the preview fails (saveAsset catches it), not the save.
 */
export async function makeThumbnail(photo: Blob): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  const input = Buffer.from(await photo.arrayBuffer());
  return sharp(input)
    .rotate()
    .resize(THUMB_SIZE, THUMB_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}
