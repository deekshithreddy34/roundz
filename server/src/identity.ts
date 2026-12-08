/*
  Usernames and ages.

  Every member picks a unique @username, Instagram style: 3 to 30 characters of letters, numbers,
  full stops and underscores. Usernames are stored lower-case, so @Uppi__ and @uppi__ are the same
  name and only one person can have it.

  Members give their date of birth rather than an age, so the age shown stays right every year and
  the 18+ rule is checked against a real date.
*/

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;
export const MIN_AGE = 18;
export const MAX_AGE = 100;

/** Names that would look official or confuse people. */
const RESERVED = new Set([
  "admin", "administrator", "roundz", "support", "help", "moderator", "mod", "staff", "team",
  "official", "security", "root", "system", "null", "undefined", "me", "you", "everyone",
]);

/** "@Uppi__ " -> "uppi__". */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

/** Why a (normalized) username can't be used, or null if it's fine. Doesn't check whether it's taken. */
export function usernameProblem(name: string): string | null {
  if (name.length < USERNAME_MIN) return `Usernames need at least ${USERNAME_MIN} characters`;
  if (name.length > USERNAME_MAX) return `Usernames can be at most ${USERNAME_MAX} characters`;
  if (!/^[a-z0-9._]+$/.test(name)) return "Use only letters, numbers, full stops and underscores";
  if (name.startsWith(".") || name.endsWith(".")) return "Usernames can't start or end with a full stop";
  if (name.includes("..")) return "Usernames can't have two full stops in a row";
  if (/^[0-9._]+$/.test(name)) return "Usernames need at least one letter";
  if (RESERVED.has(name.replace(/[._]/g, ""))) return "That username isn't available";
  return null;
}

/** Whole years between a date of birth and today. */
export function ageOn(birthDate: Date, today = new Date()): number {
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birthDate.getUTCMonth() ||
    (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** "2001-04-09" as a date at UTC midnight, or null if it isn't a real calendar date. */
export function parseBirthDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value ? d : null;
}

/** Why a date of birth can't be used, or null if it's fine. */
export function birthDateProblem(birthDate: Date, today = new Date()): string | null {
  if (birthDate.getTime() > today.getTime()) return "Date of birth can't be in the future";
  const age = ageOn(birthDate, today);
  if (age < MIN_AGE) return `You must be ${MIN_AGE} or older to join`;
  if (age > MAX_AGE) return "Check your date of birth";
  return null;
}

/** A date of birth as "YYYY-MM-DD". */
export const formatBirthDate = (d: Date) => d.toISOString().slice(0, 10);

/* ----- age-banded sessions ----- */

type Band = { minAge: number | null; maxAge: number | null };

/** "Ages 18–25", "Ages 30+", "Ages 18–25"… or null when a session is open to everyone. */
export function ageBandLabel({ minAge, maxAge }: Band): string | null {
  if (minAge == null && maxAge == null) return null;
  if (maxAge == null) return `Ages ${minAge}+`;
  return `Ages ${minAge ?? MIN_AGE}–${maxAge}`;
}

/** Whether someone of this age may join a session with this range. */
export function fitsAgeBand(age: number, { minAge, maxAge }: Band): boolean {
  return (minAge == null || age >= minAge) && (maxAge == null || age <= maxAge);
}

/** Why an age range can't be used for a session, or null if it's fine. */
export function ageBandProblem({ minAge, maxAge }: Band): string | null {
  for (const v of [minAge, maxAge]) {
    if (v != null && (v < MIN_AGE || v > MAX_AGE)) return `Ages must be between ${MIN_AGE} and ${MAX_AGE}`;
  }
  if (minAge != null && maxAge != null && minAge > maxAge) return "The youngest age can't be above the oldest";
  return null;
}
