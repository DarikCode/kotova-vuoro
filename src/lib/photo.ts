/**
 * Profile photo helpers. Pure, so they are tested without a browser; the
 * canvas work that uses them lives in src/app/photos.ts.
 */

/** Photos are stored as squares this many pixels wide. */
export const PHOTO_SIZE = 512;

/** Pictures bigger than this are refused before any work is done. */
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

/** The centred square to cut from a picture: its corner and side, in source pixels. */
export function squareCrop(width: number, height: number): { sx: number; sy: number; side: number } {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side };
}

/**
 * Where a person's new photo goes in the `avatars` bucket. A fresh name for
 * every upload, so a changed photo is never served from an old cache.
 */
export function photoPath(userId: string, fileId: string): string {
  const clean = fileId.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 64);
  if (!clean) throw new Error("photo id is empty");
  return `${userId}/${clean}.jpg`;
}

/** Whether a chosen file looks like a picture the browser can read. */
export function isPicture(file: { type: string; size: number }): "ok" | "notPicture" | "tooBig" {
  if (!file.type.startsWith("image/")) return "notPicture";
  if (file.size > MAX_SOURCE_BYTES) return "tooBig";
  return "ok";
}
