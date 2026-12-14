/**
 * Brand logos (Master data → Brands & models).
 * Stored in the PRIVATE Storage bucket "brand-logos" at {org id}/{brand id}/logo-<time>.<ext>
 * and shown with short-lived signed URLs (see the 20261215090100 migration).
 */
export const BRAND_LOGOS_BUCKET = "brand-logos";
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const LOGO_MAX_BYTES = 1024 * 1024; // 1 MB, the same limit as the bucket

/** Returns an error message, or null when the file is a usable logo. */
export function checkLogo(file: File): string | null {
  if (!LOGO_TYPES.includes(file.type)) return "Use a PNG, JPG or WebP image.";
  if (file.size > LOGO_MAX_BYTES) return "The logo must be 1 MB or smaller.";
  return null;
}
