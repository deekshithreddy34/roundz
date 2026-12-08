/**
 * Local testing only: fills rooms with bot members so you can try a session alone.
 *
 *   npm run sim -- --men 4 --women 0 --like 0.7 --live 30
 *
 * --men / --women / --nb   how many bots of each (default 3 men, 0 women, 0 non-binary)
 * --like                   chance a bot likes its partner, 0 to 1 (default 0.7)
 * --live N                 if no session is live, create one starting now for N minutes
 *
 * Bots are approved members with @sim.local emails. They join, write an intro,
 * vote, and reply to chat messages. Press Ctrl+C to stop them.
 */
import "dotenv/config";
import { PrismaClient, type Gender } from "@prisma/client";
import { io, type Socket } from "socket.io-client";
import sharp from "sharp";
import { signToken } from "../src/auth.js";
import { addPhoto, REQUIRED_PHOTOS } from "../src/photos/service.js";

if (process.env.NODE_ENV === "production") throw new Error("The simulator is for local testing only");

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const arg = (name: string, fallback: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : fallback;
};

const API = `http://localhost:${process.env.PORT ?? 4000}`;
const counts: [Gender, number][] = [["MAN", arg("men", 3)], ["WOMAN", arg("women", 0)], ["NON_BINARY", arg("nb", 0)]];
const likeChance = arg("like", 0.7);
const liveMinutes = arg("live", 0);

const names: Record<Gender, string[]> = {
  MAN: ["Arjun", "Rohan", "Kabir", "Dev", "Ishaan", "Vihaan", "Aarav", "Neel", "Kian", "Reyansh"],
  WOMAN: ["Maya", "Ananya", "Diya", "Isha", "Kiara", "Saanvi", "Tara", "Meera", "Riya", "Zoya"],
  NON_BINARY: ["Ari", "Sam", "Rumi", "Noor", "Jai"],
};
const intros = [
  "I make terrible puns and very good coffee. Looking for someone who can handle at least one of those.",
  "Weekend hiker, weekday overthinker. Ask me about the best street food I've found.",
  "Currently learning guitar, badly. Will trade a song for a book recommendation.",
  "Big fan of long walks that end at a bookshop. Tell me your comfort movie.",
  "I've been told I give great playlists. Test me.",
];
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]!;
const later = (minMs: number, maxMs: number, fn: () => void) => setTimeout(fn, minMs + Math.random() * (maxMs - minMs));

const palettes = [
  ["#ffd1dc", "#ec4f78"],
  ["#d7ecdf", "#4f8a64"],
  ["#ffe3c4", "#e9803b"],
  ["#e6dcfa", "#7a5bd6"],
];

/** Bots need 3 photos to join rooms. These are drawn placeholders, clearly marked as test bots. */
async function ensureBotPhotos(userId: string, name: string) {
  const have = await prisma.photo.count({ where: { userId } });
  for (let i = have; i < REQUIRED_PHOTOS; i++) {
    const [light, dark] = palettes[(name.charCodeAt(0) + i) % palettes.length]!;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
      <rect width="1080" height="1350" fill="url(#g)"/>
      <circle cx="540" cy="520" r="200" fill="#ffffff" fill-opacity="0.45"/>
      <rect x="250" y="780" width="580" height="600" rx="290" fill="#ffffff" fill-opacity="0.35"/>
      <text x="540" y="590" font-family="Georgia, serif" font-size="200" text-anchor="middle" fill="${dark}">${name[0]}</text>
      <text x="540" y="1250" font-family="Arial, sans-serif" font-size="44" font-weight="bold" text-anchor="middle" fill="#ffffff">TEST BOT · ${i + 1}/3</text>
    </svg>`;
    await addPhoto(userId, await sharp(Buffer.from(svg)).png().toBuffer());
  }
}

async function ensureLiveSession() {
  const now = new Date();
  const live = await prisma.session.findFirst({ where: { startsAt: { lte: now }, endsAt: { gt: now } } });
  if (live || !liveMinutes) return live;
  const theme = await prisma.theme.findFirst({ orderBy: { createdAt: "asc" } });
  if (!theme) throw new Error("Create a theme first (npm run db:seed)");
  const s = await prisma.session.create({
    data: { themeId: theme.id, startsAt: now, endsAt: new Date(now.getTime() + liveMinutes * 60_000) },
  });
  console.log(`Created a live session until ${s.endsAt.toLocaleTimeString()}`);
  return s;
}

type BotState = { phase: string; round: null | { id: string; stage: string; myIntro: string | null; myVote: string | null; partner: { firstName: string } } };

function startBot(user: { id: string; firstName: string }) {
  const socket: Socket = io(API, {
    transports: ["websocket"],
    extraHeaders: { cookie: `rz_session=${signToken(user.id)}` },
  });
  const done = new Set<string>(); // "roundId:STAGE" already handled
  const tag = `[${user.firstName}]`;

  socket.on("connect_error", (e) => console.log(tag, "can't connect:", e.message));
  socket.on("state", (s: BotState) => {
    if (s.phase === "OUTSIDE") socket.emit("room:join", {});
    const r = s.round;
    if (!r) return;
    const key = `${r.id}:${r.stage}`;
    if (done.has(key)) return;
    if (r.stage === "INTRO" && !r.myIntro) {
      done.add(key);
      console.log(tag, `paired with ${r.partner.firstName}`);
      later(2_000, 6_000, () => socket.emit("round:intro", { text: pick(intros) }));
    }
    if (r.stage === "SWIPE" && !r.myVote) {
      done.add(key);
      const choice = Math.random() < likeChance ? "LIKE" : "PASS";
      later(1_500, 4_000, () => socket.emit("round:vote", { choice }));
    }
  });
  socket.on("round:ended", (e: { outcome: string; partnerName: string }) => console.log(tag, `${e.outcome} with ${e.partnerName}`));
  socket.on("chat:message", (m: { matchId: string; senderId: string; body: string }) => {
    if (m.senderId === user.id) return;
    later(1_000, 2_500, () => socket.emit("chat:send", { matchId: m.matchId, body: `Ha, nice! (${user.firstName} is a bot)` }));
  });
  return socket;
}

async function main() {
  const session = await ensureLiveSession();
  if (!session) console.log("No live session. Bots will wait. Use --live 30 to create one.");

  const sockets: Socket[] = [];
  for (const [gender, count] of counts) {
    for (let i = 0; i < count; i++) {
      const firstName = names[gender][i % names[gender].length]!;
      const email = `bot-${gender.toLowerCase()}-${i + 1}@sim.local`;
      const user = await prisma.user.upsert({
        where: { email },
        create: {
          email, googleId: `sim:${email}`, firstName, gender,
          interestedIn: gender === "MAN" ? "WOMEN" : gender === "WOMAN" ? "MEN" : "EVERYONE",
          username: `bot.${gender.toLowerCase()}${i + 1}`, birthDate: new Date(Date.UTC(1996 + (i % 8), i % 12, 10)),
          adultConfirmedAt: new Date(), status: "APPROVED",
        },
        update: { status: "APPROVED", username: `bot.${gender.toLowerCase()}${i + 1}`, birthDate: new Date(Date.UTC(1996 + (i % 8), i % 12, 10)) },
      });
      await ensureBotPhotos(user.id, firstName);
      sockets.push(startBot(user));
    }
  }
  console.log(`${sockets.length} bots running. Ctrl+C to stop.`);
  process.on("SIGINT", () => {
    sockets.forEach((s) => s.close());
    prisma.$disconnect().finally(() => process.exit(0));
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
