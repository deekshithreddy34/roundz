/** Where the website and the phone apps run from. CLIENT_ORIGIN adds the website's address(es). */
export const APP_ORIGINS = ["capacitor://localhost", "https://localhost", "http://localhost", "ionic://localhost"];

export function allowedOrigins(): string[] {
  const site = (process.env.CLIENT_ORIGIN ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [...new Set([...site, ...APP_ORIGINS])];
}
