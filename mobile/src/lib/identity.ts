/*
 * Date of birth and username helpers. The rules and wording match server/src/identity.ts, so a member
 * sees the same message here as the server would send. The server still checks everything.
 */

export const MIN_AGE = 18;
export const MAX_AGE = 100;

/** "@Uppi__ " -> "uppi__" (server: normalizeUsername). */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

/** What the username field keeps while typing: no spaces, no leading "@" (website: ProfileForm). */
export const cleanUsernameInput = (raw: string) => raw.replace(/\s/g, "").replace(/^@+/, "");

/** Whole years between a date of birth and today (UTC, like the server). */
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

/** Day, month and year fields → "YYYY-MM-DD" (or "" while incomplete). */
export function joinBirthDate(day: string, month: string, year: string): string {
  if (!day || !month || year.length !== 4) return "";
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/** "YYYY-MM-DD" → its three fields, for editing. */
export function splitBirthDate(value: string | null | undefined): { day: string; month: string; year: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  return m ? { year: m[1]!, month: m[2]!, day: m[3]! } : { day: "", month: "", year: "" };
}

/** The problem with what's typed so far, or null when it's complete and fine (or still empty). */
export function birthDateFieldProblem(value: string, today = new Date()): string | null {
  if (!value) return null;
  const d = parseBirthDate(value);
  return d ? birthDateProblem(d, today) : "Enter a real date of birth";
}
