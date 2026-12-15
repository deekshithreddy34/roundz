/*
 * Privacy and Terms: the same text as the website (client/src/pages/Legal.tsx). If that page changes,
 * change this too. The website's note applies: it's a DRAFT to review before launch, and the contact
 * address still needs filling in.
 */
export const BRAND = "Roundz";
export const CONTACT = "privacy@example.com";
export const UPDATED = "7 December 2026";

export type Block = { p: string } | { h: string } | { ul: string[] };
export type LegalPage = { title: "Privacy" | "Terms"; blocks: Block[] };

export const privacy: LegalPage = {
  title: "Privacy",
  blocks: [
    { p: `${BRAND} is an invite-only dating service. This page explains what we collect, why, and what you can do about it.` },
    { h: "What we collect" },
    {
      ul: [
        "From Google or Apple sign-in: your email address, name and profile picture link. From email sign-in: your email address.",
        "What you add: first name, a unique username, date of birth (to check you're 18 or older and show your age), gender, who you'd like to meet, bio, where you spend your days, and 3 photos.",
        `Your location, only if you choose to share it on your profile. We keep it exact but never show it to anyone; others only see a rough distance like "under 5 km away".`,
        "What happens in rounds and chats: your letters, likes and passes, matches and messages.",
        "Safety: people you block and reports you make or that are made about you.",
      ],
    },
    { h: "How we use it" },
    {
      ul: [
        "To review join requests and keep the community real.",
        "To pair you in rounds, preferring people from the same place or nearby.",
        `If you type a member's username when taking a seat ("someone in mind"), to seat you at their table when a chair is free. Members can do the same with your username. Nobody is told who asked, and blocks always keep two people apart.`,
        "To run matches and chats.",
        "To act on reports. When someone is reported, an admin can read the round letters and recent messages between the two people involved.",
      ],
    },
    { h: "Who can see what" },
    {
      ul: [
        "Your photos, bio and place: your current round partner, people you've matched with, and admins. Photos are never public.",
        "Your age: your round partners, matches and admins. Your date of birth itself is never shown to anyone; it is only used to work out your age.",
        "Your @username: people you've matched with, and admins.",
        "Your exact location: nobody. Not other members, not admins.",
        "Your email: admins only.",
      ],
    },
    { h: "Where it's stored" },
    { p: "Our servers and database are run by hosting providers (currently Render, Neon and Amazon Web Services). We don't sell your data or use it for advertising." },
    { h: "Your choices" },
    {
      ul: [
        "Edit or remove your bio, place and location at any time on your profile.",
        "Block or report anyone you've met.",
        "Delete your account from your profile: this removes your profile, photos, matches and messages for good.",
      ],
    },
  ],
};

export const terms: LegalPage = {
  title: "Terms",
  blocks: [
    { p: `By using ${BRAND} you agree to these terms.` },
    { h: "Who can join" },
    {
      ul: [
        "You must be 18 or older.",
        "One account per person, with real, recent photos of yourself.",
        "Membership is invite-only and reviewed by a person; we can decline or remove any account.",
      ],
    },
    { h: "How to behave" },
    { ul: ["No harassment, threats, hate, or sexual content.", "No spam, scams, or selling.", `Don't share anyone's photos or messages outside ${BRAND}.`] },
    { h: "Safety" },
    { p: "Meeting people carries risk. Meet in public, tell a friend, and report anyone who makes you uncomfortable. We review every report and may suspend accounts." },
    { h: "Ending your account" },
    { p: "You can delete your account at any time from your profile. We may suspend accounts that break these terms." },
    { h: "No guarantees" },
    { p: `${BRAND} is provided as is. We can't promise matches, and we aren't responsible for what members do outside the service.` },
  ],
};
