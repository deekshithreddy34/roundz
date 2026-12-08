/**
 * Local testing only: adds a few invite requests (status PENDING, 3 placeholder photos each)
 * so the admin review screen has something to approve.
 *
 *   npm run applicants
 */
import "dotenv/config";
import { PrismaClient, type Gender, type InterestedIn } from "@prisma/client";
import sharp from "sharp";
import { addPhoto, REQUIRED_PHOTOS } from "../src/photos/service.js";

if (process.env.NODE_ENV === "production") throw new Error("For local testing only");

const prisma = new PrismaClient();

const people: { firstName: string; gender: Gender; interestedIn: InterestedIn; colors: [string, string] }[] = [
  { firstName: "Meera", gender: "WOMAN", interestedIn: "MEN", colors: ["#ffd1dc", "#ec4f78"] },
  { firstName: "Tara", gender: "WOMAN", interestedIn: "EVERYONE", colors: ["#e6dcfa", "#7a5bd6"] },
  { firstName: "Neel", gender: "MAN", interestedIn: "WOMEN", colors: ["#ffe3c4", "#e9803b"] },
  { firstName: "Rumi", gender: "NON_BINARY", interestedIn: "EVERYONE", colors: ["#d7ecdf", "#4f8a64"] },
];

function placeholder(name: string, i: number, [light, dark]: [string, string]) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
    <rect width="1080" height="1350" fill="url(#g)"/>
    <circle cx="540" cy="520" r="200" fill="#fff" fill-opacity="0.45"/>
    <rect x="250" y="780" width="580" height="600" rx="290" fill="#fff" fill-opacity="0.35"/>
    <text x="540" y="590" font-family="Georgia, serif" font-size="200" text-anchor="middle" fill="${dark}">${name[0]}</text>
    <text x="540" y="1250" font-family="Arial, sans-serif" font-size="44" font-weight="bold" text-anchor="middle" fill="#fff">TEST APPLICANT · ${i + 1}/3</text>
  </svg>`);
}

for (const p of people) {
  const email = `applicant-${p.firstName.toLowerCase()}@sim.local`;
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, googleId: `sim:${email}`, firstName: p.firstName, gender: p.gender, interestedIn: p.interestedIn, username: `applicant.${p.firstName.toLowerCase()}`, birthDate: new Date("2001-06-01"), adultConfirmedAt: new Date(), status: "PENDING" },
    update: { status: "PENDING", reviewNote: null, username: `applicant.${p.firstName.toLowerCase()}`, birthDate: new Date("2001-06-01") },
  });
  const have = await prisma.photo.count({ where: { userId: user.id } });
  for (let i = have; i < REQUIRED_PHOTOS; i++) {
    await addPhoto(user.id, await sharp(placeholder(p.firstName, i, p.colors)).png().toBuffer());
  }
  console.log(`${p.firstName} is waiting for review`);
}
await prisma.$disconnect();
