/** Local testing only: use the Illustrated theme for current and upcoming sessions. */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
if (process.env.NODE_ENV === "production") throw new Error("local only");
const p = new PrismaClient();
const t = await p.theme.findFirstOrThrow({ where: { name: "Illustrated" } });
const r = await p.session.updateMany({ where: { endsAt: { gt: new Date() } }, data: { themeId: t.id } });
console.log("sessions updated", r.count);
await p.$disconnect();
