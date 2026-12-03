import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireAdmin, requireUser } from "../auth.js";
import { themeInputSchema } from "../themes.js";
import { clearSessionCache } from "../live/sessions.js";
import { photoUrl, REQUIRED_PHOTOS } from "../photos/service.js";
import { live } from "../live/socket.js";

export const adminRouter = Router();

adminRouter.use(requireUser, requireAdmin);

/* ---------- Members ---------- */

const statusSchema = z.enum(["PENDING", "CHANGES_REQUESTED", "APPROVED", "REJECTED"]);

adminRouter.get("/members", async (req, res) => {
  const status = statusSchema.optional().safeParse(req.query.status);
  const members = await prisma.user.findMany({
    where: {
      adultConfirmedAt: { not: null },
      ...(status.success && status.data ? { status: status.data } : {}),
    },
    select: {
      id: true, email: true, firstName: true, bio: true, placeKind: true, placeName: true, gender: true, interestedIn: true,
      status: true, reviewNote: true, createdAt: true,
      photos: { orderBy: { position: "asc" }, select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const rows = members.map(({ photos, ...m }) => ({ ...m, photos: photos.map((p) => ({ id: p.id, url: photoUrl(p.id) })) }));
  // A request only reaches review once it has all 3 photos.
  res.json(status.success && status.data === "PENDING" ? rows.filter((m) => m.photos.length >= REQUIRED_PHOTOS) : rows);
});

adminRouter.patch("/members/:id", async (req, res) => {
  const body = z
    .object({ status: statusSchema, note: z.string().trim().max(300).optional() })
    .safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Invalid status" });
    return;
  }
  const { status, note } = body.data;
  const id = String(req.params.id);
  if (status === "APPROVED" && (await prisma.photo.count({ where: { userId: id } })) < REQUIRED_PHOTOS) {
    res.status(400).json({ error: "Can't approve someone without 3 photos" });
    return;
  }
  if (status === "REJECTED") await live.kick(id).catch(console.error);
  const updated = await prisma.user.update({
    where: { id },
    data: {
      status,
      reviewedAt: new Date(),
      reviewNote: status === "CHANGES_REQUESTED" ? note || "Please upload 3 clear, recent photos of yourself." : null,
    },
    select: { id: true, status: true },
  });
  res.json(updated);
});

/** Gender balance, so you can keep sessions even. */
adminRouter.get("/stats", async (_req, res) => {
  const rows = await prisma.user.groupBy({
    by: ["gender", "status"],
    where: { adultConfirmedAt: { not: null } },
    _count: { _all: true },
  });
  const count = (gender: string, status?: string) =>
    rows
      .filter((r) => r.gender === gender && (!status || r.status === status))
      .reduce((n, r) => n + r._count._all, 0);
  const genders = ["MAN", "WOMAN", "NON_BINARY"] as const;
  res.json({
    signedUp: Object.fromEntries(genders.map((g) => [g, count(g)])),
    approved: Object.fromEntries(genders.map((g) => [g, count(g, "APPROVED")])),
    pending: Object.fromEntries(genders.map((g) => [g, count(g, "PENDING")])),
  });
});

/* ---------- Reports ---------- */

const reportStatus = z.enum(["OPEN", "DISMISSED", "ACTIONED"]);
const person = { id: true, firstName: true, email: true, bio: true, status: true, photos: { orderBy: { position: "asc" as const }, select: { id: true } } };

adminRouter.get("/reports", async (req, res) => {
  const status = reportStatus.catch("OPEN").parse(req.query.status ?? "OPEN");
  const reports = await prisma.report.findMany({
    where: { status },
    include: { reporter: { select: person }, reported: { select: person } },
    orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" },
    take: 200,
  });
  const counts = await prisma.report.groupBy({
    by: ["reportedId"],
    where: { reportedId: { in: reports.map((r) => r.reportedId) } },
    _count: { _all: true },
  });
  const out = await Promise.all(
    reports.map(async (r) => {
      // What was said, so the admin can judge: the round intros, or the last messages of their chat.
      const round = r.roundId ? await prisma.round.findUnique({ where: { id: r.roundId }, select: { userAId: true, introA: true, introB: true } }) : null;
      const messages = r.matchId
        ? (await prisma.message.findMany({ where: { matchId: r.matchId }, orderBy: { createdAt: "desc" }, take: 30, select: { senderId: true, body: true, createdAt: true } })).reverse()
        : [];
      const fmt = (u: typeof r.reporter) => ({ ...u, photos: u.photos.map((p) => photoUrl(p.id)) });
      return {
        id: r.id, reason: r.reason, details: r.details, status: r.status, adminNote: r.adminNote,
        createdAt: r.createdAt, resolvedAt: r.resolvedAt,
        reporter: fmt(r.reporter), reported: fmt(r.reported),
        timesReported: counts.find((c) => c.reportedId === r.reportedId)?._count._all ?? 1,
        intros: round
          ? [
              { from: round.userAId, text: round.introA },
              { from: round.userAId === r.reporterId ? r.reportedId : r.reporterId, text: round.introB },
            ].filter((i) => i.text)
          : [],
        messages,
      };
    }),
  );
  res.json(out);
});

adminRouter.patch("/reports/:id", async (req, res) => {
  const body = z
    .object({ action: z.enum(["DISMISS", "SUSPEND", "RESOLVE"]), note: z.string().trim().max(500).optional() })
    .safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Choose an action" });
    return;
  }
  const report = await prisma.report.findUnique({ where: { id: String(req.params.id) } });
  if (!report) {
    res.status(404).json({ error: "Report not found" });
    return;
  }
  const { action, note } = body.data;
  if (action === "SUSPEND") {
    await prisma.user.update({ where: { id: report.reportedId }, data: { status: "REJECTED", reviewedAt: new Date(), reviewNote: null } });
    await live.kick(report.reportedId).catch(console.error);
  }
  // Suspending closes every open report against that person.
  await prisma.report.updateMany({
    where: action === "SUSPEND" ? { reportedId: report.reportedId, status: "OPEN" } : { id: report.id },
    data: { status: action === "DISMISS" ? "DISMISSED" : "ACTIONED", adminNote: note || null, resolvedAt: new Date() },
  });
  res.json({ ok: true });
});

adminRouter.get("/reports/count", async (_req, res) => {
  res.json({ open: await prisma.report.count({ where: { status: "OPEN" } }) });
});

/* ---------- Themes ---------- */

function themeError(err: z.ZodError) {
  const issue = err.issues[0];
  return `${issue?.path.join(".")}: ${issue?.message}`;
}

adminRouter.get("/themes", async (_req, res) => {
  res.json(await prisma.theme.findMany({ orderBy: { createdAt: "desc" } }));
});

adminRouter.post("/themes", async (req, res) => {
  const parsed = themeInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: themeError(parsed.error) });
    return;
  }
  res.status(201).json(await prisma.theme.create({ data: parsed.data }));
});

adminRouter.put("/themes/:id", async (req, res) => {
  const parsed = themeInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: themeError(parsed.error) });
    return;
  }
  res.json(await prisma.theme.update({ where: { id: req.params.id }, data: parsed.data }));
});

/* ---------- Sessions ---------- */

const sessionSchema = z
  .object({
    themeId: z.string().min(1, "Choose a theme"),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
  })
  .refine((s) => s.endsAt > s.startsAt, { message: "End time must be after start time" });

adminRouter.get("/sessions", async (_req, res) => {
  res.json(
    await prisma.session.findMany({
      include: { theme: { select: { name: true } } },
      orderBy: { startsAt: "desc" },
      take: 50,
    }),
  );
});

adminRouter.post("/sessions", async (req, res) => {
  const parsed = sessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message });
    return;
  }
  const created = await prisma.session.create({ data: parsed.data });
  clearSessionCache();
  res.status(201).json(created);
});

adminRouter.delete("/sessions/:id", async (req, res) => {
  if ((await prisma.round.count({ where: { sessionId: req.params.id } })) > 0) {
    res.status(409).json({ error: "This session already has rounds, so it can't be deleted" });
    return;
  }
  await prisma.session.delete({ where: { id: req.params.id } });
  clearSessionCache();
  res.status(204).end();
});
