import { Router } from "express";
import { prisma } from "../db.js";
import { defaultTheme } from "../themes.js";

export const publicRouter = Router();

/** Next upcoming (or currently running) session, with its theme. */
publicRouter.get("/sessions/next", async (_req, res) => {
  const session = await prisma.session.findFirst({
    where: { endsAt: { gt: new Date() } },
    orderBy: { startsAt: "asc" },
    include: { theme: true },
  });

  if (!session) {
    res.json({ session: null, theme: defaultTheme });
    return;
  }

  res.json({
    session: { id: session.id, startsAt: session.startsAt, endsAt: session.endsAt },
    theme: session.theme,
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
