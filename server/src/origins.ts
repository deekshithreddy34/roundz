/**
 * Where the phone apps run from: Capacitor serves the app from https://localhost on Android and
 * capacitor://localhost on iOS. (The Expo app sends no origin at all.) CLIENT_ORIGIN adds the website.
 */
export const APP_ORIGINS = ["capacitor://localhost", "https://localhost"];
/** Older Capacitor and Ionic schemes, only for local testing: no current build uses them. */
const DEV_ONLY_ORIGINS = ["http://localhost", "ionic://localhost"];

export function allowedOrigins(): string[] {
  const site = (process.env.CLIENT_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const extra = process.env.NODE_ENV === "production" ? [] : DEV_ONLY_ORIGINS;
  return [...new Set([...site, ...APP_ORIGINS, ...extra])];
}
