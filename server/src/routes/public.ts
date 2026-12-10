import { Router } from "express";
import { prisma } from "../db.js";
import { defaultTheme } from "../themes.js";

export const publicRouter = Router();

/** Next upcoming (or currently running) session, with its theme. */
/**
 * The next session (its theme dresses the site), plus the next few after it. Sessions can have an
 * age range, so members pick the first one in `upcoming` that fits their age.
 */
publicRouter.get("/sessions/next", async (_req, res) => {
  const sessions = await prisma.session.findMany({
    where: { endsAt: { gt: new Date() } },
    orderBy: { startsAt: "asc" },
    include: { theme: true },
    take: 8,
  });
  const brief = (s: (typeof sessions)[number]) => ({ id: s.id, startsAt: s.startsAt, endsAt: s.endsAt, minAge: s.minAge, maxAge: s.maxAge });
  const first = sessions[0];
  res.json({
    // Lets the site correct for a phone or laptop whose clock is off.
    serverNow: Date.now(),
    session: first ? brief(first) : null,
    upcoming: sessions.map(brief),
    theme: first?.theme ?? defaultTheme,
  });
});

/** Lets you preview a theme before its session goes live. */
publicRouter.get("/themes/:id", async (req, res) => {
  if (req.params.id === "default") {
    res.json(defaultTheme);
    return;
  }
  const theme = await prisma.theme.findUnique({ where: { id: req.params.id } });
  if (!theme) {
    res.status(404).json({ error: "Theme not found" });
    return;
  }
  res.json(theme);
});
