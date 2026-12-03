export const INTRO_MS = Number(process.env.INTRO_SECONDS ?? 60) * 1000;
export const SWIPE_MS = Number(process.env.SWIPE_SECONDS ?? 30) * 1000;
export const ROOM_SIZE = 10;
export const INTRO_MAX_CHARS = 500;
/** How long someone can be disconnected (a refresh, a flaky network) before they leave their room. */
export const RECONNECT_GRACE_MS = 20_000;
