import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { LocalImage } from "@/api";

/** Phone photos are often 4–12 MB. Shrink to at most this on the long side before upload. */
export const MAX_SIDE = 1600;

/** The size to resize to so the long side is at most `max`, or null if it's already small enough. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number } | { height: number } | null {
  if (!width || !height || Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

/**
 * Shrinks a picked photo to at most 1600 px and saves it as a JPEG (which also drops its metadata).
 * The server still checks it, crops it to 4:5 and re-encodes it.
 */
export async function shrinkForUpload(picked: { uri: string; width: number; height: number }): Promise<LocalImage> {
  try {
    const ctx = ImageManipulator.manipulate(picked.uri);
    const size = fitWithin(picked.width, picked.height);
    if (size) ctx.resize(size);
    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({ compress: 0.9, format: SaveFormat.JPEG });
    return { uri: saved.uri, name: "photo.jpg", type: "image/jpeg" };
  } catch {
    // Couldn't decode it here; let the server decide.
    return { uri: picked.uri, name: "photo.jpg", type: "image/jpeg" };
  }
}
