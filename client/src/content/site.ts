/**
 * Words used both on the page and in what search engines and link previews read (see seo/plugin.ts).
 * Keep them here so the two never drift apart: Google expects structured FAQ answers to match the page.
 */
export const SITE_NAME = "Roundz";
export const CITY = "Hyderabad";

export const HOME_TITLE = "Roundz – slow dating in Hyderabad, one evening a week";
export const HOME_DESCRIPTION =
  "Invite-only dating in Hyderabad. Ten people at one table, one evening a week: sixty seconds to write someone a letter, opened together, then you decide privately.";

export const HERO = {
  eyebrow: `Now in ${CITY} · by invitation · one evening a week`,
  headline: "Write a letter. Then decide.",
  intro:
    "Ten people, one table. You get sixty seconds to write to someone. Your letters travel sealed and open at the same moment. Only then do you decide, privately.",
};

export const ROUND_STEPS = [
  { title: "Meet", body: "You're paired with someone at the table. You see their first name, age and three photos. Nothing else." },
  { title: "Write", body: "Sixty seconds to write them a letter. A line or a paragraph, in your own words." },
  { title: "Open", body: "Both letters are sealed until you've both written, then they open at the same moment. Nobody writes to impress the other's." },
  { title: "Decide", body: "Thirty seconds to answer. Only you know what you said." },
  { title: "Seal", body: "Both said yes? A wax seal, and your correspondence opens and stays after the evening. If not, you get fresh paper and someone new." },
];

export const FAQS = [
  { q: "Who can join?", a: "Anyone 18 or over. Sign in with Google or your email, tell us a little about you and add three good photos. A real person reviews every request before you can join a session." },
  { q: "Who sees my photos?", a: "Only the person you're paired with during a round, and people you match with. Photos have no public link, and we remove location data from every upload." },
  { q: "What happens if we don't match?", a: "Nothing awkward. Neither of you finds out who passed. You both stay in the room and get paired with someone new." },
  { q: "Why only once a week?", a: "Because everyone is there at the same time, you meet people who are actually present, instead of messages that sit unanswered for days." },
  { q: "Does it cost anything?", a: "No. It's free while we're getting started." },
];

/** Title and description for each page, shown in the browser tab and in search results. */
export const PAGES = {
  home: { title: HOME_TITLE, description: HOME_DESCRIPTION },
  privacy: { title: "Privacy · Roundz", description: "What Roundz collects, why, who can see it, and how to delete your account." },
  terms: { title: "Terms · Roundz", description: "The rules for using Roundz: who can join, how to behave at the table, and what we do about reports." },
  tonight: { title: "Tonight · Roundz" },
  letters: { title: "Letters · Roundz" },
  chat: { title: "Letters · Roundz" },
  profile: { title: "You · Roundz" },
  admin: { title: "Admin · Roundz" },
} as const;
