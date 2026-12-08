import { Router, type RequestHandler } from "express";
import multer from "multer";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireUser, verifyToken } from "../auth.js";
import { storage } from "../photos/storage.js";
import {
  addPhoto, canViewPhotosOf, listPhotos, PhotoError, photoUrl, removePhoto, reorderPhotos, REQUIRED_PHOTOS,
} from "../photos/service.js";

export const photosRouter = Router();

const MAX_UPLOAD_MB = 15;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 } });
const uploadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });

const receiveFile: RequestHandler = (req, res, next) => {
  upload.single("photo")(req, res, (err) => {
    if (!err) return next();
    const tooBig = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
    res.status(400).json({ error: tooBig ? `That photo is over ${MAX_UPLOAD_MB} MB` : "Upload failed" });
  });
};

/** Turns PhotoError into a 400 with its message. */
function handle(fn: RequestHandler): RequestHandler {
  return async (req, res, next) => {
    try {
      await fn(req, res, next);
    } catch (err) {
      if (err instanceof PhotoError) res.status(400).json({ error: err.message });
      else next(err);
    }
  };
}

const myPhotos = async (userId: string) => (await listPhotos(userId)).map((p) => ({ id: p.id, url: photoUrl(p.id) }));

photosRouter.post(
  "/me/photos",
  requireUser,
  uploadLimiter,
  receiveFile,
  handle(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "Choose a photo to upload" });
      return;
    }
    await addPhoto(res.locals.user.id, req.file.buffer);
    res.status(201).json({ photos: await myPhotos(res.locals.user.id) });
  }),
);

photosRouter.delete(
  "/me/photos/:id",
  requireUser,
  handle(async (req, res) => {
    await removePhoto(res.locals.user.id, String(req.params.id));
    res.json({ photos: await myPhotos(res.locals.user.id) });
  }),
);

photosRouter.put(
  "/me/photos/order",
  requireUser,
  handle(async (req, res) => {
    const ids = z.array(z.string()).max(REQUIRED_PHOTOS).safeParse(req.body?.ids);
    if (!ids.success) throw new PhotoError("Send the photo ids in order");
    await reorderPhotos(res.locals.user.id, ids.data);
    res.json({ photos: await myPhotos(res.locals.user.id) });
  }),
);

/** After the admin asks for better photos, the member sends their profile back for review. */
photosRouter.post(
  "/me/resubmit",
  requireUser,
  handle(async (_req, res) => {
    const user = res.locals.user;
    if (user.status !== "CHANGES_REQUESTED") throw new PhotoError("Nothing to resubmit");
    if ((await prisma.photo.count({ where: { userId: user.id } })) < REQUIRED_PHOTOS) {
      throw new PhotoError("Add 3 photos first");
    }
    await prisma.user.update({ where: { id: user.id }, data: { status: "PENDING" } });
    res.json({ ok: true });
  }),
);

/** Photos are never public. Every request is checked against who is asking. */
/** Photo links in the apps carry ?mt=<media token> instead of a login header. */
const viewer: RequestHandler = async (req, res, next) => {
  const mt = typeof req.query.mt === "string" ? req.query.mt : null;
  if (!mt) return requireUser(req, res, next);
  const id = verifyToken(mt, ["media"]);
  const user = id ? await prisma.user.findUnique({ where: { id } }) : null;
  if (!user) {
    res.status(401).end();
    return;
  }
  res.locals.user = user;
  next();
};

photosRouter.get("/photos/:id", viewer, async (req, res) => {
  const photo = await prisma.photo.findUnique({ where: { id: String(req.params.id) } });
  // 404 rather than 403, so the endpoint doesn't confirm which photos exist.
  if (!photo || !(await canViewPhotosOf(res.locals.user, photo.userId))) {
    res.status(404).end();
    return;
  }
  // "no-cache" = the browser must ask us every time (cheap: unchanged files get a 304).
  // Otherwise, on a shared device, the next person to sign in could see cached photos.
  res.set("Cache-Control", "private, no-cache");
  const where = await storage.locate(photo.key);
  if ("url" in where) {
    res.redirect(302, where.url);
    return;
  }
  res.type("image/webp").sendFile(where.file, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});
