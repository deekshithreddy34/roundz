/*
 * Every shape the app receives from the Roundz server, mirrored from server/src.
 * Keep these in step with the server: routes/*.ts, live/engine.ts (RoomState) and themes.ts.
 */

export type Gender = "MAN" | "WOMAN" | "NON_BINARY";
export type InterestedIn = "MEN" | "WOMEN" | "EVERYONE";
export type Status = "PENDING" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";
export type PlaceKind = "COLLEGE" | "WORK" | "HANGOUT";
export type Place = { kind: PlaceKind; name: string };

export const placeLead: Record<PlaceKind, string> = { COLLEGE: "Studies at", WORK: "Works at", HANGOUT: "Often at" };

/** A photo link from the server, always "/api/photos/<id>". Turned into a loadable source by `photoSource`. */
export type Photo = { id: string; url: string };

/** GET /api/me (routes/auth.ts). */
export type Me = {
  photos: Photo[];
  reviewNote: string | null;
  id: string;
  email: string;
  avatarUrl: string | null;
  firstName: string | null;
  /** Unique @handle, lower-case, without the "@". */
  username: string | null;
  /** "YYYY-MM-DD". */
  birthDate: string | null;
  age: number | null;
  bio: string | null;
  place: Place | null;
  /** When a location was last saved, or null. The coordinates are never sent. */
  locationAt: string | null;
  gender: Gender | null;
  interestedIn: InterestedIn | null;
  profileComplete: boolean;
  status: Status;
  isAdmin: boolean;
};

/** themes.ts → themeTokensSchema. */
export type ThemeTokens = {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  like: string;
  pass: string;
  radius: string;
  fontDisplay: string;
  fontBody: string;
};

export type Theme = {
  id: string;
  name: string;
  tokens: ThemeTokens;
  art: { hero?: string; pattern?: string };
  copy: { tagline?: string };
};

export type SessionBrief = { id: string; startsAt: string; endsAt: string; minAge: number | null; maxAge: number | null };

/** GET /api/sessions/next (routes/public.ts). */
export type NextSession = {
  /** The server's clock when it answered (ms). */
  serverNow?: number;
  /** The very next session, whoever it's for. Its theme dresses the app. */
  session: SessionBrief | null;
  /** The next few sessions, soonest first. Members pick the first whose age band fits them. */
  upcoming?: SessionBrief[];
  theme: Theme;
};

/** Partner as the member routes send it (toPartner in routes/member.ts). Photos are "/api/photos/<id>". */
export type Partner = {
  id: string;
  firstName: string | null;
  username: string | null;
  age: number | null;
  bio: string | null;
  photos: string[];
};

export type Message = { id: string; matchId: string; senderId: string; body: string; createdAt: string };

/** GET /api/matches */
export type MatchRow = {
  id: string;
  createdAt: string;
  partner: Partner;
  lastMessage: Pick<Message, "body" | "senderId" | "createdAt"> | null;
};

/** GET /api/matches/:id/messages */
export type Conversation = { partner: Partner; messages: Message[] };

/** GET /api/blocks */
export type Blocked = { id: string; firstName: string | null; blockedAt: string };

/** The report reasons the server accepts (routes/member.ts → reportSchema). */
export type ReportReason = "FAKE_PROFILE" | "INAPPROPRIATE" | "HARASSMENT" | "UNDERAGE" | "SPAM" | "OTHER";

/** GET /api/me/username-check */
export type UsernameCheck = { username: string; available: boolean; error: string | null };

/** The live snapshot (live/engine.ts → RoomState). The Tonight screen renders only from this. */
export type RoomPhase = "NO_SESSION" | "NOT_STARTED" | "OUTSIDE" | "WAITING" | "ROUND" | "ENDED";

export type RoundPartner = {
  id: string;
  firstName: string;
  /** Whole years, or null for older profiles without a date of birth. */
  age: number | null;
  bio: string | null;
  place: Place | null;
  /** A rough band like "Under 5 km away", or null. Never an exact distance. */
  distance: string | null;
  photos: string[];
};

export type LiveRound = {
  id: string;
  stage: "INTRO" | "SWIPE";
  endsAt: string;
  stageMs: number;
  partner: RoundPartner;
  myIntro: string | null;
  partnerIntroDone: boolean;
  /** Only sent once both letters are in. */
  partnerIntro: string | null;
  myVote: "LIKE" | "PASS" | null;
};

export type RoomState = {
  phase: RoomPhase;
  serverNow: number;
  session: { id: string; startsAt: string; endsAt: string } | null;
  room: { id: string; memberCount: number } | null;
  round: LiveRound | null;
};

/** The `round:ended` event (engine.ts → finishRound). */
export type RoundResult = {
  roundId: string;
  outcome: "MATCH" | "NO_MATCH" | "EXPIRED";
  matchId?: string;
  partnerName: string;
  partnerLeft: boolean;
};

/** Every socket ack. `waiting`: "someone in mind" asked for a chair at a table that has none free yet. */
export type Ack = { ok: boolean; error?: string; waiting?: boolean };
