import { isBlockedBetween } from "../safety.js";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../db.js";
import { adminEmails } from "../auth.js";
import { storage } from "./storage.js";

export const REQUIRED_PHOTOS = 3;
/** Shortest side, after rotation. Smaller than this looks blurry on a phone. */
const MIN_SIDE = 600;
const OUT_W = 1080;
const OUT_H = 1350; // 4:5 portrait

export class PhotoError extends Error {}

export const photoUrl = (id: string) => `/api/photos/${id}`;

const PHOTO_FORMATS = new Set(["jpeg", "png", "webp", "heif"]);

/**
 * Checks and normalises an upload: must be a real image of decent size.
 * Output is a 4:5 WebP with all metadata removed (EXIF can contain GPS location).
 */
export async function processImage(input: Buffer): Promise<Buffer> {
  const meta = await sharp(input, { limitInputPixels: 60_000_000 })
    .metadata()
    .catch(() => null);
  // Only everyday photo formats (HEIF covers iPhone HEIC and AVIF). SVG, TIFF, GIF and the rest are refused.
  if (!meta || !PHOTO_FORMATS.has(meta.format ?? "")) {
    throw new PhotoError("That file isn't a photo we can read. Use a JPG, PNG or WebP.");
  }
  const rotated = (meta.orientation ?? 1) >= 5;
  const w = (rotated ? meta.height : meta.width) ?? 0;
  const h = (rotated ? meta.width : meta.height) ?? 0;
  if (Math.min(w, h) < MIN_SIDE) {
    throw new PhotoError(`This photo is too small (${w}×${h}). Use a clear photo at least ${MIN_SIDE} pixels on each side.`);
  }
  return sharp(input, { limitInputPixels: 60_000_000 })
    .rotate() // apply the phone's orientation, then metadata is dropped
    .resize(OUT_W, OUT_H, { fit: "cover", position: sharp.strategy.attention })
    .webp({ quality: 82 })
    .toBuffer();
}

export async function listPhotos(userId: string) {
  return prisma.photo.findMany({ where: { userId }, orderBy: { position: "asc" }, select: { id: true } });
}

export async function addPhoto(userId: string, input: Buffer) {
  if ((await prisma.photo.count({ where: { userId } })) >= REQUIRED_PHOTOS) {
    throw new PhotoError("You already have 3 photos. Remove one to add another.");
  }
  const body = await processImage(input);
  const key = `photos/${userId}/${randomUUID()}.webp`;
  await storage.put(key, body, "image/webp");

  const count = await prisma.photo.count({ where: { userId } });
  const photo = await prisma.photo.create({ data: { userId, key, position: count } });

  // Two uploads at once could both pass the first check. Keep only the first three.
  if (count >= REQUIRED_PHOTOS) {
    await removePhoto(userId, photo.id);
    throw new PhotoError("You already have 3 photos. Remove one to add another.");
  }
  return photo;
}

/** Positions stay 0, 1, 2 with no gaps. */
async function renumber(userId: string) {
  const photos = await prisma.photo.findMany({ where: { userId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  await prisma.$transaction(photos.map((p, i) => prisma.photo.update({ where: { id: p.id }, data: { position: i } })));
}

export async function removePhoto(userId: string, photoId: string) {
  const photo = await prisma.photo.findFirst({ where: { id: photoId, userId } });
  if (!photo) throw new PhotoError("Photo not found");
  await prisma.photo.delete({ where: { id: photo.id } });
  await storage.delete(photo.key);
  await renumber(userId);
}

export async function reorderPhotos(userId: string, ids: string[]) {
  const mine = await prisma.photo.findMany({ where: { userId }, select: { id: true } });
  const same = mine.length === ids.length && mine.every((p) => ids.includes(p.id));
  if (!same) throw new PhotoError("Photo list is out of date. Refresh and try again.");
  await prisma.$transaction(ids.map((id, i) => prisma.photo.update({ where: { id }, data: { position: i } })));
}

/**
 * Who may see someone's photos: themselves, admins, their current round partner,
 * and people they've matched with. Nobody else, including other people in the room.
 */
export async function canViewPhotosOf(viewer: { id: string; email: string }, ownerId: string): Promise<boolean> {
  if (viewer.id === ownerId || adminEmails().includes(viewer.email)) return true;
  if (await isBlockedBetween(viewer.id, ownerId)) return false;
  const pair = { OR: [{ userAId: viewer.id, userBId: ownerId }, { userAId: ownerId, userBId: viewer.id }] };
  if (await prisma.match.findFirst({ where: pair, select: { id: true } })) return true;
  const live = await prisma.round.findFirst({ where: { ...pair, stage: { in: ["INTRO", "SWIPE"] } }, select: { id: true } });
  return Boolean(live);
}
