/*
 * DEMO MODE ONLY. A pretend Roundz server that lives inside the app, so every screen can be shown without
 * signing in or touching the real server. It is switched on only by EXPO_PUBLIC_DEMO=true at build time;
 * in every normal build `DEMO` is false and nothing here runs.
 *
 * The people and photos are made up (faces from pravatar.cc). Nothing is sent anywhere.
 */
import { ApiError } from "@/api/errors";
import type { Ack, Blocked, Conversation, LiveRound, MatchRow, Me, Message, NextSession, Partner, Photo, Place, RoomState, RoundPartner, RoundResult } from "@/api/types";
import { ageOn, parseBirthDate } from "@/lib/identity";
import { lettersTheme } from "@/theme/tokens";

export const DEMO = process.env.EXPO_PUBLIC_DEMO === "true";

const MIN = 60_000;
const face = (n: number) => `https://i.pravatar.cc/600?img=${n}`;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ---------- you ---------- */

const myPhotos: Photo[] = [
  { id: "me1", url: face(47) },
  { id: "me2", url: face(45) },
  { id: "me3", url: face(44) },
];

const blankMe = (): Me => ({
  photos: [],
  reviewNote: null,
  id: "me",
  email: "asha.demo@example.com",
  avatarUrl: null,
  firstName: null,
  username: null,
  birthDate: null,
  age: null,
  bio: null,
  place: null,
  locationAt: null,
  gender: null,
  interestedIn: null,
  profileComplete: false,
  status: "PENDING",
  isAdmin: false,
});

const fullMe = (): Me => ({
  ...blankMe(),
  firstName: "Asha",
  username: "asha",
  birthDate: "2000-05-01",
  age: 26,
  bio: "I collect fountain pens and write very long shopping lists. Ask me about the best chai in town.",
  place: { kind: "WORK", name: "Infosys, Whitefield" },
  gender: "WOMAN",
  interestedIn: "MEN",
  profileComplete: true,
  status: "APPROVED",
  photos: copy(myPhotos),
});

export type JoinScene = "signed-out" | "about-you" | "photos" | "review" | "changes" | "rejected" | "member";
export type RoomScene = "no-session" | "not-started" | "outside" | "waiting" | "writing" | "sealed" | "voting" | "ended";
export type ResultScene = "match" | "no-match" | "partner-left";

let token: string | null = null;
let me: Me = blankMe();

export const getDemoToken = () => token;
export const setDemoToken = (v: string | null) => {
  token = v;
};

/** Jump to any step of joining. */
export function setJoinScene(scene: JoinScene) {
  token = scene === "signed-out" ? null : "demo";
  if (scene === "signed-out" || scene === "about-you") me = blankMe();
  else if (scene === "photos") me = { ...fullMe(), status: "PENDING", photos: copy(myPhotos.slice(0, 1)) };
  else if (scene === "review") me = { ...fullMe(), status: "PENDING" };
  else if (scene === "changes")
    me = {
      ...fullMe(),
      status: "CHANGES_REQUESTED",
      photos: copy(myPhotos.slice(0, 2)),
      reviewNote: "Lovely profile! Please add one more photo where your face is clearly visible (no sunglasses).",
    };
  else if (scene === "rejected") me = { ...fullMe(), status: "REJECTED" };
  else me = fullMe();
  if (scene !== "member") setRoomScene("outside");
}

/** "Continue with Google / Apple" in the demo: no real sign-in, straight to the first step. */
export async function demoSignIn(): Promise<string> {
  await wait(500);
  if (!token) setJoinScene("about-you");
  return "demo";
}

/* ---------- people ---------- */

type DemoPartner = RoundPartner & { likesYou: boolean; letter: string };

const partners: DemoPartner[] = [
  {
    id: "u2",
    firstName: "Ravi",
    age: 27,
    bio: "Weekend potter. If your letter is good I'll make you a mug.",
    place: { kind: "WORK", name: "Infosys, Whitefield" },
    distance: "Under 5 km away",
    photos: [face(12), face(13), face(14)],
    likesYou: true,
    letter: "Dear Asha, anyone who collects fountain pens must write beautiful shopping lists. What's the best thing you've ever written with one? Mine would be a recipe for terrible pottery.",
  },
  {
    id: "u5",
    firstName: "Arjun",
    age: 29,
    bio: "Runner, bad cook, good listener.",
    place: { kind: "HANGOUT", name: "Third Wave Coffee, Indiranagar" },
    distance: "5–10 km away",
    photos: [face(15), face(51), face(52)],
    likesYou: false,
    letter: "Hi! Two truths and a lie: I've run a marathon, I can juggle, I've never had biryani. Guess which.",
  },
  {
    id: "u6",
    firstName: "Dev",
    age: 25,
    bio: "Architect. I draw buildings nobody will build.",
    place: { kind: "COLLEGE", name: "RV College of Engineering" },
    distance: "Under 5 km away",
    photos: [face(53), face(54), face(56)],
    likesYou: true,
    letter: "My perfect Sunday is a sketchbook, a long breakfast and nowhere to be. What's yours?",
  },
];
let nextPartner = 0;

const toPartner = (p: RoundPartner, username: string): Partner => ({ id: p.id, firstName: p.firstName, username, age: p.age, bio: p.bio, photos: p.photos });

/* ---------- letters ---------- */

type DemoMatch = { id: string; createdAt: string; partner: Partner; messages: Message[] };
const ago = (m: number) => new Date(Date.now() - m * MIN).toISOString();
const msg = (matchId: string, senderId: string, body: string, minsAgo: number): Message => ({
  id: `${matchId}-${Math.random().toString(36).slice(2)}`,
  matchId,
  senderId,
  body,
  createdAt: ago(minsAgo),
});

let matches: DemoMatch[] = [];
let blocks: Blocked[] = [];

function resetLetters() {
  matches = [
    {
      id: "m1",
      createdAt: ago(60 * 26),
      partner: { id: "u3", firstName: "Meera", username: "meera.reads", age: 26, bio: "Bookshop on Sundays.", photos: [face(32), face(31), face(29)] },
      messages: [
        msg("m1", "u3", "Your letter made me smile. Do you really have forty pens?", 60 * 25),
        msg("m1", "me", "Forty-three. I'm not proud. Well, a little.", 60 * 24),
        msg("m1", "u3", "Bring your favourite one on Sunday? The bookshop on Church Street has a café.", 12),
      ],
    },
    {
      id: "m2",
      createdAt: ago(8),
      partner: { id: "u4", firstName: "Kabir", username: "kabir", age: 28, bio: "Guitar, badly.", photos: [face(59), face(60), face(57)] },
      messages: [],
    },
  ];
  blocks = [{ id: "u9", firstName: "Karan", blockedAt: ago(60 * 24 * 3) }];
}
resetLetters();

/* ---------- the live table ---------- */

type Listener = (...args: unknown[]) => void;
const listeners = new Map<string, Set<Listener>>();
const emit = (event: string, ...args: unknown[]) => listeners.get(event)?.forEach((fn) => fn(...args));

let phase: RoomState["phase"] = "OUTSIDE";
let round: (LiveRound & { who: DemoPartner }) | null = null;
let sessionStart = Date.now() - 25 * MIN;
let timers: ReturnType<typeof setTimeout>[] = [];
const later = (ms: number, fn: () => void) => void timers.push(setTimeout(fn, ms));
const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers = [];
};

const sessionInfo = () =>
  phase === "NO_SESSION"
    ? null
    : { id: "demo-session", startsAt: new Date(sessionStart).toISOString(), endsAt: new Date(sessionStart + 2 * 60 * MIN).toISOString() };

function snapshot(): RoomState {
  let r: LiveRound | null = null;
  if (round) {
    const { who: _who, ...rest } = round;
    r = copy(rest);
  }
  return {
    phase,
    serverNow: Date.now(),
    session: sessionInfo(),
    room: phase === "WAITING" || phase === "ROUND" ? { id: "7", memberCount: 8 } : null,
    round: r,
  };
}
const pushState = () => emit("state", snapshot());

function startRound(quiet = false) {
  const who = partners[nextPartner++ % partners.length]!;
  const { likesYou: _l, letter: _t, ...partner } = who;
  phase = "ROUND";
  round = {
    id: `r${Date.now()}`,
    stage: "INTRO",
    endsAt: new Date(Date.now() + 60_000).toISOString(),
    stageMs: 60_000,
    partner,
    myIntro: null,
    partnerIntroDone: false,
    partnerIntro: null,
    myVote: null,
    who,
  };
  const id = round.id;
  later(60_000, () => {
    if (round?.id !== id || round.stage !== "INTRO") return;
    if (round.myIntro) toSwipe();
    else endRound("EXPIRED");
  });
  if (!quiet) pushState();
}

function toSwipe() {
  if (!round) return;
  round.stage = "SWIPE";
  round.partnerIntroDone = true;
  round.partnerIntro = round.who.letter;
  round.endsAt = new Date(Date.now() + 30_000).toISOString();
  round.stageMs = 30_000;
  const id = round.id;
  later(30_000, () => {
    if (round?.id === id && round.stage === "SWIPE") endRound("EXPIRED");
  });
  pushState();
}

function endRound(outcome: RoundResult["outcome"], partnerLeft = false) {
  const r = round;
  if (!r) return;
  let matchId: string | undefined;
  if (outcome === "MATCH") {
    matchId = `m${Date.now()}`;
    matches.unshift({ id: matchId, createdAt: new Date().toISOString(), partner: toPartner(r.partner, r.partner.firstName.toLowerCase()), messages: [] });
  }
  emit("round:ended", { roundId: r.id, outcome, matchId, partnerName: r.partner.firstName, partnerLeft } satisfies RoundResult);
  round = null;
  phase = "WAITING";
  pushState();
  if (matchId) emit("matches:changed");
  later(6_000, () => phase === "WAITING" && startRound());
}

/** Jump the live table to any moment of a session. */
export function setRoomScene(scene: RoomScene) {
  clearTimers();
  round = null;
  sessionStart = Date.now() - 25 * MIN;
  if (scene === "no-session") phase = "NO_SESSION";
  else if (scene === "not-started") {
    phase = "NOT_STARTED";
    sessionStart = Date.now() + 83 * MIN + 20_000;
  } else if (scene === "outside") phase = "OUTSIDE";
  else if (scene === "waiting") {
    phase = "WAITING";
    later(10_000, () => phase === "WAITING" && startRound());
  } else if (scene === "ended") phase = "ENDED";
  else {
    startRound(true);
    if (scene === "sealed" || scene === "voting") round!.myIntro = `Dear ${round!.partner.firstName}, I'd love to hear the story behind your favourite thing you've made.`;
    if (scene === "voting") {
      toSwipe();
      return;
    }
  }
  pushState();
}

/** Show the end of a round: a match, no match, or the partner leaving. */
export function showResult(result: ResultScene) {
  clearTimers();
  const end = () => endRound(result === "match" ? "MATCH" : result === "no-match" ? "NO_MATCH" : "EXPIRED", result === "partner-left");
  if (round) return end();
  // Seat the partner first, so the app sees their photo (as it would in a real round) before the result.
  nextPartner = result === "match" ? 0 : 1;
  startRound(true);
  pushState();
  later(400, end);
}

/** Stands in for the Socket.IO client. */
export const demoSocket = {
  connected: true,
  active: true,
  on(event: string, fn: Listener) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event)!.add(fn);
    // The server sends the room's state on every connect.
    if (event === "state") setTimeout(() => fn(snapshot()), 200);
    return demoSocket;
  },
  off(event: string, fn: Listener) {
    listeners.get(event)?.delete(fn);
    return demoSocket;
  },
  connect() {},
  disconnect() {},
};

/** Stands in for socket emits with an ack. */
export async function demoSend(event: string, payload: unknown = {}): Promise<Ack> {
  await wait(250);
  const p = (payload ?? {}) as Record<string, unknown>;
  switch (event) {
    case "room:join": {
      if (phase !== "OUTSIDE") return { ok: true };
      const near = typeof p.near === "string" ? p.near.toLowerCase() : "";
      if (near && !["ravi", "meera", "kabir"].includes(near)) return { ok: false, error: "No member has that username" };
      phase = "WAITING";
      pushState();
      later(near ? 2_000 : 3_000, () => phase === "WAITING" && startRound());
      return { ok: true };
    }
    case "room:leave":
      clearTimers();
      round = null;
      phase = "OUTSIDE";
      pushState();
      return { ok: true };
    case "round:intro": {
      const text = typeof p.text === "string" ? p.text.trim() : "";
      if (!round || round.stage !== "INTRO") return { ok: false, error: "This round has moved on" };
      if (!text || text.length > 500) return { ok: false, error: "Write between 1 and 500 characters" };
      round.myIntro = text;
      pushState();
      const id = round.id;
      later(2_500, () => {
        if (round?.id !== id) return;
        round.partnerIntroDone = true;
        pushState();
        later(1_800, () => round?.id === id && toSwipe());
      });
      return { ok: true };
    }
    case "round:vote": {
      if (!round || round.stage !== "SWIPE") return { ok: false, error: "This round has moved on" };
      const choice = p.choice === "LIKE" ? "LIKE" : "PASS";
      round.myVote = choice;
      pushState();
      const likes = round.who.likesYou;
      later(1_800, () => endRound(choice === "LIKE" && likes ? "MATCH" : "NO_MATCH"));
      return { ok: true };
    }
    case "chat:send": {
      const m = matches.find((x) => x.id === p.matchId);
      const body = typeof p.body === "string" ? p.body.trim() : "";
      if (!m) return { ok: false, error: "This chat is closed" };
      if (!body) return { ok: false, error: "Write something first" };
      const mine = { ...msg(m.id, "me", body, 0), createdAt: new Date().toISOString() };
      m.messages.push(mine);
      emit("chat:message", copy(mine));
      later(2_200, () => {
        if (!matches.includes(m)) return;
        const reply = { ...msg(m.id, m.partner.id, replies[m.messages.length % replies.length]!, 0), createdAt: new Date().toISOString() };
        m.messages.push(reply);
        emit("chat:message", copy(reply));
      });
      return { ok: true };
    }
    default:
      return { ok: false, error: "Not in the demo" };
  }
}

const replies = ["Ha, I love that.", "Okay, now I have to know more.", "Sunday works for me!", "That's the best answer I've heard all week."];

/* ---------- HTTP ---------- */

const places: Record<string, string[]> = {
  COLLEGE: ["St. Joseph's College", "RV College of Engineering", "Christ University"],
  WORK: ["Infosys, Whitefield", "Infosys, Electronic City", "Flipkart, Bellandur", "Swiggy, HSR Layout"],
  HANGOUT: ["Third Wave Coffee, Indiranagar", "Cubbon Park", "Blossom Book House"],
};

const err = (status: number, message: string) => new ApiError(status, message);

function matchRows(): MatchRow[] {
  return matches.map((m) => {
    const last = m.messages[m.messages.length - 1];
    return { id: m.id, createdAt: m.createdAt, partner: m.partner, lastMessage: last ? { body: last.body, senderId: last.senderId, createdAt: last.createdAt } : null };
  });
}

function block(userId: string) {
  const m = matches.find((x) => x.partner.id === userId);
  const name = m?.partner.firstName ?? partners.find((p) => p.id === userId)?.firstName ?? "Someone";
  if (!blocks.some((b) => b.id === userId)) blocks.unshift({ id: userId, firstName: name, blockedAt: new Date().toISOString() });
  matches = matches.filter((x) => x.partner.id !== userId);
  emit("matches:changed");
}

/** Stands in for api(). */
export async function demoApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  await wait(250);
  return copy(handle(init.method ?? "GET", path, (init.body ?? {}) as Record<string, unknown>)) as T;
}

function handle(method: string, fullPath: string, body: Record<string, unknown>): unknown {
  const [path = "", query = ""] = fullPath.split("?");
  const q = new URLSearchParams(query);
  const route = `${method} ${path}`;

  if (route === "GET /sessions/next") {
    const s = sessionInfo();
    const brief = s ? { ...s, minAge: null, maxAge: null } : null;
    return { serverNow: Date.now(), session: brief, upcoming: brief ? [brief] : [], theme: lettersTheme } satisfies NextSession;
  }
  if (route === "GET /auth/media-token" || route === "GET /auth/socket-token") return { token: "demo" };
  if (route === "POST /auth/logout") {
    setJoinScene("signed-out");
    return {};
  }
  if (!token) throw err(401, "Sign in again");

  switch (route) {
    case "GET /me":
      return me;
    case "GET /me/username-check": {
      const name = (q.get("name") ?? "").toLowerCase();
      const taken = ["ravi", "meera", "kabir", "admin", "taken"].includes(name);
      return { username: name, available: !taken, error: taken ? "That username is taken" : null };
    }
    case "PUT /me/profile": {
      if (!String(body.firstName ?? "").trim()) throw err(400, "Add your first name");
      if (!String(body.username ?? "").trim()) throw err(400, "Choose a username");
      const dob = parseBirthDate(String(body.birthDate ?? ""));
      if (!dob) throw err(400, "Enter your date of birth");
      if (!body.gender) throw err(400, "Choose how you identify");
      if (!body.interestedIn) throw err(400, "Choose who you'd like to meet");
      me = {
        ...me,
        firstName: String(body.firstName).trim(),
        username: String(body.username).toLowerCase(),
        birthDate: String(body.birthDate),
        age: ageOn(dob),
        gender: body.gender as Me["gender"],
        interestedIn: body.interestedIn as Me["interestedIn"],
        bio: String(body.bio ?? "").trim() || null,
        profileComplete: true,
      };
      return { ok: true };
    }
    case "PUT /me/bio":
      me.bio = String(body.bio ?? "").trim() || null;
      return { ok: true };
    case "PUT /me/place":
      me.place = body.kind ? ({ kind: body.kind, name: String(body.name ?? "").trim() } as Place) : null;
      return { ok: true };
    case "GET /places": {
      const text = (q.get("q") ?? "").toLowerCase();
      return (places[q.get("kind") ?? ""] ?? []).filter((n) => n.toLowerCase().includes(text));
    }
    case "PUT /me/location":
      me.locationAt = new Date().toISOString();
      return { ok: true };
    case "DELETE /me/location":
      me.locationAt = null;
      return { ok: true };
    case "PUT /me/photos/order": {
      const ids = (body.ids as string[]) ?? [];
      me.photos = ids.map((id) => me.photos.find((p) => p.id === id)).filter((p): p is Photo => !!p);
      return { photos: me.photos };
    }
    case "POST /me/resubmit":
      if (me.photos.length < 3) throw err(400, "Add 3 photos first");
      me.status = "PENDING";
      me.reviewNote = null;
      return { ok: true };
    case "GET /matches":
      return matchRows();
    case "GET /blocks":
      return blocks;
    case "POST /blocks":
      block(String(body.userId));
      return { ok: true };
    case "POST /reports":
      if (!body.reason) throw err(400, "Choose a reason");
      block(String(body.userId));
      return { ok: true };
    case "DELETE /me":
      if (body.confirm !== "DELETE") throw err(400, 'Type "DELETE" to confirm');
      setJoinScene("signed-out");
      resetLetters();
      return { ok: true };
  }

  let m = /^\/me\/photos\/([^/]+)$/.exec(path);
  if (m && method === "DELETE") {
    me.photos = me.photos.filter((p) => p.id !== m![1]);
    return { photos: me.photos };
  }
  m = /^\/matches\/([^/]+)\/messages$/.exec(path);
  if (m && method === "GET") {
    const match = matches.find((x) => x.id === m![1]);
    if (!match) throw err(404, "Not found");
    return { partner: match.partner, messages: match.messages } satisfies Conversation;
  }
  m = /^\/blocks\/([^/]+)$/.exec(path);
  if (m && method === "DELETE") {
    blocks = blocks.filter((b) => b.id !== m![1]);
    return { ok: true };
  }
  throw err(404, "Not in the demo");
}

/** Stands in for the photo upload: the picked photo is shown as it is. */
export async function demoUpload(uri: string): Promise<Photo[]> {
  await wait(600);
  if (!token) throw err(401, "Sign in again");
  if (me.photos.length >= 3) throw err(400, "You already have 3 photos. Remove one first.");
  me.photos.push({ id: `up${Date.now()}`, url: uri });
  return copy(me.photos);
}
