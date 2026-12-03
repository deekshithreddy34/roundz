import { PrismaClient } from "@prisma/client";
import { starterThemes } from "../src/themes.js";

const prisma = new PrismaClient();

/** Next Thursday at 21:00 local time. */
function nextThursday9pm(): Date {
  const now = new Date();
  const d = new Date(now);
  d.setHours(21, 0, 0, 0);
  let add = (4 - d.getDay() + 7) % 7;
  if (add === 0 && now > d) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}

async function main() {
  // Add any starter theme that doesn't exist yet (matched by name). Safe to run again.
  for (const t of starterThemes) {
    const existing = await prisma.theme.findFirst({ where: { name: t.name } });
    if (existing) await prisma.theme.update({ where: { id: existing.id }, data: t });
    else await prisma.theme.create({ data: t });
  }

  if ((await prisma.session.count()) === 0) {
    const theme = await prisma.theme.findFirstOrThrow({ where: { name: starterThemes[0]!.name } });
    const startsAt = nextThursday9pm();
    await prisma.session.create({
      data: { themeId: theme.id, startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60 * 1000) },
    });
    console.log("Scheduled a session at", startsAt.toString());
  }
  console.log(`Themes ready: ${starterThemes.map((t) => t.name).join(", ")}`);
}

main().finally(() => prisma.$disconnect());
