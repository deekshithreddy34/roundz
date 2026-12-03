/** Distance and closeness helpers for pairing. Exact coordinates never leave the server. */

export type Where = { lat: number | null; lng: number | null; placeKey: string | null };

export const placeKeyOf = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const hasLoc = (w: Where): w is Where & { lat: number; lng: number } => w.lat != null && w.lng != null;

/**
 * How good a pair is, lower is better:
 * 0 same place, 1 within 5 km, 2 within 15 km, 3 within 40 km, 4 anyone else.
 */
export function closeness(a: Where, b: Where): number {
  if (a.placeKey && a.placeKey === b.placeKey) return 0;
  if (!hasLoc(a) || !hasLoc(b)) return 4;
  const d = distanceKm(a, b);
  return d <= 5 ? 1 : d <= 15 ? 2 : d <= 40 ? 3 : 4;
}

/** What a partner sees: a rough band, never a number. */
export function distanceBand(a: Where, b: Where): string | null {
  if (!hasLoc(a) || !hasLoc(b)) return null;
  const d = distanceKm(a, b);
  if (d < 2) return "Under 2 km away";
  if (d < 5) return "Under 5 km away";
  if (d < 10) return "Under 10 km away";
  if (d < 25) return "Under 25 km away";
  if (d < 100) return "Under 100 km away";
  return "Far away";
}
