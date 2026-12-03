import { Router } from "express";
import { prisma } from "../db.js";
import { requireMember, requireUser } from "../auth.js";
import { computeState } from "../live/engine.js";
import { currentSession } from "../live/sessions.js";
import { photoUrl } from "../photos/service.js";

export const memberRouter = Router();

const partnerSelect = {
  id: true,
  firstName: true,
  bio: true,
  photos: { orderBy: { position: "asc" as const }, select: { id: true } },
};

/** Matched people can see each other's photos. */
function toPartner(u: { id: string; firstName: string | null; bio: string | null; photos: { id: string }[] }) {
  return { id: u.id, firstName: u.firstName, bio: u.bio, photos: u.photos.map((p) => photoUrl(p.id)) };
}

memberRouter.use(requireUser, requireMember);

/** Same snapshot the socket sends. Handy for a first paint before the socket connects. */
memberRouter.get("/room/state", async (_req, res) => {
  res.json(await computeState(await currentSession(), res.locals.user.id));
});

memberRouter.get("/matches", async (_req, res) => {
  const me = res.locals.user.id as string;
  const matches = await prisma.match.findMany({
    where: { OR: [{ userAId: me }, { userBId: me }] },
    include: {
      userA: { select: partnerSelect },
      userB: { select: partnerSelect },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "desc" },
  });
  res.json(
    matches.map((m) => ({
      id: m.id,
      createdAt: m.createdAt,
      partner: toPartner(m.userAId === me ? m.userB : m.userA),
      lastMessage: m.messages[0] ?? null,
    })),
  );
});

memberRouter.get("/matches/:id/messages", async (req, res) => {
  const me = res.locals.user.id as string;
  const match = await prisma.match.findUnique({
    where: { id: req.params.id },
    include: { userA: { select: partnerSelect }, userB: { select: partnerSelect } },
  });
  if (!match || (match.userAId !== me && match.userBId !== me)) {
    res.status(404).json({ error: "Chat not found" });
    return;
  }
  const messages = await prisma.message.findMany({
    where: { matchId: match.id },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  res.json({ partner: toPartner(match.userAId === me ? match.userB : match.userA), messages });
});
