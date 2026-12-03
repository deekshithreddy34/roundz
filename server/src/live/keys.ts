/**
 * Redis keys for live room state. Everything here is temporary and per session;
 * the permanent record (rounds, matches, messages) is in Postgres.
 */
export const k = {
  /** ZSET roomId -> creation order */
  rooms: (s: string) => `s:${s}:rooms`,
  roomSeq: (s: string) => `s:${s}:roomseq`,
  /** SET of user ids in a room */
  members: (s: string, r: string) => `s:${s}:r:${r}:members`,
  /** ZSET user id -> time they became free. Oldest first gets paired first. */
  free: (s: string, r: string) => `s:${s}:r:${r}:free`,
  /** HASH user id -> room id */
  userRoom: (s: string) => `s:${s}:userroom`,
  /** HASH user id -> active round id */
  userRound: (s: string) => `s:${s}:userround`,
  /** HASH user id -> profile JSON (name, gender, who they want to meet) */
  profiles: (s: string) => `s:${s}:profiles`,
  /** SET of people this user has already met (this session, or matched before) */
  met: (s: string, u: string) => `s:${s}:met:${u}`,
  /** HASH user id -> when we first saw them in a room with no connection */
  offline: (s: string) => `s:${s}:offline`,
  /** Lock for pairing and ending rounds inside one room. Rooms don't wait on each other. */
  roomLock: (s: string, r: string) => `lock:s:${s}:r:${r}`,
  /** ZSET "roundId:STAGE" -> deadline in ms. Shared by all servers. */
  deadlines: "deadlines",
};
