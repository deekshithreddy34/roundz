/**
 * Local load test: N members arrive at a live session within a short window and play rounds.
 *
 *   npx tsx scripts/loadtest.ts --users 200 --arrive 30 --run 150
 *
 * Creates members with @load.local emails (half men, half women), opens a fresh session,
 * measures every step, prints a summary, then ends that session. Never for production.
 * Clean up afterwards with:  npx tsx scripts/loadtest.ts --cleanup
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { io, type Socket } from "socket.io-client";
import { signToken } from "../src/auth.js";

if (process.env.NODE_ENV === "production") throw new Error("Load tests are for local use only");

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const arg = (name: string, fallback: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : fallback;
};
const API = `http://localhost:${process.env.PORT ?? 4000}`;
const USERS = arg("users", 200);
const ARRIVE_S = arg("arrive", 30);
const RUN_S = arg("run", 150);
const LIKE = 0.3;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const later = (min: number, max: number, fn: () => void) => setTimeout(fn, min + Math.random() * (max - min));

function pct(xs: number[], p: number) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
}
const fmt = (ms: number) => (Number.isNaN(ms) ? "—" : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);
const row = (name: string, xs: number[]) => `${name.padEnd(26)} n=${String(xs.length).padStart(5)}  p50 ${fmt(pct(xs, 50)).padStart(7)}  p95 ${fmt(pct(xs, 95)).padStart(7)}  max ${fmt(pct(xs, 100)).padStart(7)}`;

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: "@load.local" } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const rounds = await prisma.round.findMany({ where: { OR: [{ userAId: { in: ids } }, { userBId: { in: ids } }] }, select: { sessionId: true } });
  const sessionIds = [...new Set(rounds.map((r) => r.sessionId))];
  const matches = await prisma.match.findMany({ where: { OR: [{ userAId: { in: ids } }, { userBId: { in: ids } }] }, select: { id: true } });
  await prisma.message.deleteMany({ where: { matchId: { in: matches.map((m) => m.id) } } });
  await prisma.match.deleteMany({ where: { id: { in: matches.map((m) => m.id) } } });
  await prisma.round.deleteMany({ where: { OR: [{ userAId: { in: ids } }, { userBId: { in: ids } }] } });
  await prisma.photo.deleteMany({ where: { userId: { in: ids } } });
  const u = await prisma.user.deleteMany({ where: { id: { in: ids } } });
  // Only sessions that held load-test rounds and nothing else.
  let s = 0;
  for (const sid of sessionIds) {
    if ((await prisma.round.count({ where: { sessionId: sid } })) === 0) {
      await prisma.session.delete({ where: { id: sid } });
      s++;
    }
  }
  console.log(`Removed ${u.count} load-test members and ${s} load-test sessions.`);
}

async function ensureUsers(level: number) {
  const out: { id: string; firstName: string }[] = [];
  const data = Array.from({ length: USERS }, (_, i) => {
    const man = i % 2 === 0;
    const email = `load-${level}-${i}@load.local`;
    return {
      email, googleId: `load:${email}`, firstName: `${man ? "M" : "W"}${i}`,
      gender: man ? ("MAN" as const) : ("WOMAN" as const), interestedIn: man ? ("WOMEN" as const) : ("MEN" as const),
      username: `load${level}_${i}`, birthDate: new Date("2000-01-01"),
      adultConfirmedAt: new Date(), status: "APPROVED" as const,
    };
  });
  await prisma.user.createMany({ data, skipDuplicates: true });
  const users = await prisma.user.findMany({ where: { email: { startsWith: `load-${level}-` } }, select: { id: true, firstName: true, _count: { select: { photos: true } } } });
  const photos = users.filter((u) => u._count.photos < 3).flatMap((u) => [0, 1, 2].map((p) => ({ userId: u.id, key: `loadtest/${u.id}/${p}.jpg`, position: p })));
  if (photos.length) await prisma.photo.createMany({ data: photos, skipDuplicates: true });
  for (const u of users) out.push({ id: u.id, firstName: u.firstName! });
  return out;
}

async function main() {
  if (args.includes("--cleanup")) return cleanup();

  const level = Date.now();
  const users = await ensureUsers(level);
  const theme = await prisma.theme.findFirst({ orderBy: { createdAt: "asc" } });
  const now = new Date();
  const session = await prisma.session.create({ data: { themeId: theme!.id, startsAt: now, endsAt: new Date(now.getTime() + (RUN_S + 120) * 1000) } });
  await sleep(3_500); // let the server's 3s session cache see it

  const m = { connect: [] as number[], join: [] as number[], firstPair: [] as number[], intro: [] as number[], vote: [] as number[], health: [] as number[] };
  let connectErrors = 0, ackErrors = 0, disconnects = 0, rounds = 0, matches = 0, pairedUsers = 0, joined = 0;
  const errorSamples = new Map<string, number>();
  const noteErr = (e: string) => errorSamples.set(e, (errorSamples.get(e) ?? 0) + 1);
  const sockets: Socket[] = [];
  let stopping = false;

  // Event-loop probe: how long a trivial HTTP request takes while under load.
  const probe = setInterval(async () => {
    const t = performance.now();
    try {
      await fetch(`${API}/api/health`);
      m.health.push(performance.now() - t);
    } catch {
      m.health.push(10_000);
    }
  }, 500);

  console.log(`\n=== ${USERS} people arriving over ${ARRIVE_S}s, measuring for ${RUN_S}s ===`);
  const t0 = performance.now();
  users.forEach((u, i) => {
    setTimeout(() => {
      if (stopping) return;
      const start = performance.now();
      const s = io(API, { transports: ["websocket"], reconnection: false, extraHeaders: { cookie: `rz_session=${signToken(u.id)}` } });
      sockets.push(s);
      const done = new Set<string>();
      let joinedAt = 0;
      let sentJoin = false;
      let firstPairSeen = false;
      s.on("connect", () => m.connect.push(performance.now() - start));
      s.on("connect_error", (e) => {
        connectErrors++;
        noteErr(`connect: ${e.message}`);
      });
      s.on("disconnect", () => {
        if (!stopping) disconnects++;
      });
      s.on("state", (st: { phase: string; round: null | { id: string; stage: string; myIntro: string | null; myVote: string | null } }) => {
        if (st.phase === "OUTSIDE" && !sentJoin) {
          sentJoin = true;
          const t = performance.now();
          s.emit("room:join", {}, (res: { ok: boolean; error?: string }) => {
            if (!res.ok) {
              ackErrors++;
              noteErr(`join: ${res.error}`);
              return;
            }
            joinedAt = performance.now();
            joined++;
            m.join.push(joinedAt - t);
          });
        }
        const r = st.round;
        if (!r) return;
        const key = `${r.id}:${r.stage}`;
        if (done.has(key)) return;
        if (r.stage === "INTRO" && !r.myIntro) {
          done.add(key);
          if (!firstPairSeen && joinedAt) {
            firstPairSeen = true;
            pairedUsers++;
            m.firstPair.push(performance.now() - joinedAt);
          }
          later(2_000, 6_000, () => {
            const t = performance.now();
            s.emit("round:intro", { text: "Load test intro." }, (res: { ok: boolean; error?: string }) => {
              if (res.ok) m.intro.push(performance.now() - t);
              else (ackErrors++, noteErr(`intro: ${res.error}`));
            });
          });
        }
        if (r.stage === "SWIPE" && !r.myVote) {
          done.add(key);
          later(1_500, 4_000, () => {
            const t = performance.now();
            s.emit("round:vote", { choice: Math.random() < LIKE ? "LIKE" : "PASS" }, (res: { ok: boolean; error?: string }) => {
              if (res.ok) m.vote.push(performance.now() - t);
              else (ackErrors++, noteErr(`vote: ${res.error}`));
            });
          });
        }
      });
      s.on("round:ended", (e: { outcome: string }) => {
        rounds++;
        if (e.outcome === "MATCH") matches++;
      });
    }, (i / users.length) * ARRIVE_S * 1000);
  });

  // progress line every 15s
  const progress = setInterval(() => {
    const el = Math.round((performance.now() - t0) / 1000);
    console.log(`  t=${el}s  connected=${m.connect.length}  seated=${joined}  paired≥1=${pairedUsers}  rounds-ended(per person)=${rounds}  last-health=${fmt(m.health.at(-1) ?? NaN)}`);
  }, 15_000);

  await sleep(RUN_S * 1000);
  stopping = true;
  clearInterval(probe);
  clearInterval(progress);
  sockets.forEach((s) => s.close());

  console.log(`\n--- results: ${USERS} people ---`);
  console.log(row("connect (handshake)", m.connect));
  console.log(row("take a seat (join ack)", m.join));
  console.log(row("seat → first partner", m.firstPair));
  console.log(row("send intro (ack)", m.intro));
  console.log(row("vote (ack)", m.vote));
  console.log(row("health check while busy", m.health));
  console.log(`seated ${joined}/${USERS}, paired at least once ${pairedUsers}/${USERS}, round results received ${rounds} (matches ${matches})`);
  console.log(`connect errors ${connectErrors}, failed actions ${ackErrors}, unexpected disconnects ${disconnects}`);
  if (errorSamples.size) console.log("errors:", Object.fromEntries(errorSamples));

  await prisma.session.update({ where: { id: session.id }, data: { endsAt: new Date(Date.now() - 5 * 60_000) } });
  await prisma.$disconnect();
  setTimeout(() => process.exit(0), 500);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
