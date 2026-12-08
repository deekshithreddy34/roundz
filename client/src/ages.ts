import type { NextSession, SessionBrief } from "./api";

type Band = { minAge: number | null; maxAge: number | null };

/** "Ages 18–25", "Ages 30+"… or null when a session is open to everyone. Same wording as the server. */
export function ageBandLabel({ minAge, maxAge }: Band): string | null {
  if (minAge == null && maxAge == null) return null;
  if (maxAge == null) return `Ages ${minAge}+`;
  return `Ages ${minAge ?? 18}–${maxAge}`;
}

export function fitsAgeBand(age: number, { minAge, maxAge }: Band): boolean {
  return (minAge == null || age >= minAge) && (maxAge == null || age <= maxAge);
}

/**
 * The session a member should look forward to: the first coming up whose age range fits them.
 * Without an age (signed out), simply the next session.
 */
export function sessionFor(next: NextSession | null, age: number | null | undefined): SessionBrief | null {
  if (!next) return null;
  const list = next.upcoming ?? (next.session ? [next.session] : []);
  if (age == null) return list[0] ?? null;
  return list.find((s) => fitsAgeBand(age, s)) ?? null;
}
