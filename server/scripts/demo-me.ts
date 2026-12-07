/** Local testing only: an approved demo member (demo@local.test) with three photos. */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { addPhoto } from "../src/photos/service.js";
if (process.env.NODE_ENV === "production") throw new Error("local only");
const prisma = new PrismaClient();
const email = "demo@local.test";
const user = await prisma.user.upsert({
  where: { email },
  create: { email, googleId: `dev:${email}`, firstName: "Asha", gender: "WOMAN", interestedIn: "MEN", status: "APPROVED", adultConfirmedAt: new Date(), bio: "Weekend baker, weekday overthinker." },
  update: { status: "APPROVED", gender: "WOMAN", interestedIn: "MEN", firstName: "Asha", adultConfirmedAt: new Date() },
});
const have = await prisma.photo.count({ where: { userId: user.id } });
for (let i = have; i < 3; i++) {
  const hue = [330, 280, 20][i]!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},80%,60%)"/><stop offset="1" stop-color="hsl(${hue + 40},70%,30%)"/></linearGradient></defs><rect width="800" height="1000" fill="url(#g)"/><circle cx="400" cy="420" r="170" fill="rgba(255,255,255,.25)"/></svg>`;
  await addPhoto(user.id, await sharp(Buffer.from(svg)).jpeg().toBuffer());
}
console.log("ready", user.id);
await prisma.$disconnect();
