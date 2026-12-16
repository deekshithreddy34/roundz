import { Link } from "react-router";
import { usePageMeta } from "../usePageMeta";
import { NavBar } from "../components/NavBar";
import { BRAND } from "../brand";

/*
 * DRAFT: written to describe what the app actually does. Have it reviewed before launch,
 * and fill in the contact address and the business details. Both app stores link here.
 */
const CONTACT = "privacy@example.com";
const UPDATED = "7 December 2026";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="page-glow min-h-screen pb-28 md:pb-16">
      <NavBar />
      <main className="mx-auto max-w-2xl space-y-6 px-5 pt-8 text-[15px] leading-relaxed sm:px-8 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-2xl [&_li]:ml-5 [&_li]:list-disc">
        <p className="eyebrow">Last updated {UPDATED}</p>
        <h1 className="font-display text-5xl tracking-tight">{title}</h1>
        {children}
        <p className="pt-6 text-sm text-muted">
          Questions? Write to <a href={`mailto:${CONTACT}`} className="text-accent underline">{CONTACT}</a>. See also{" "}
          <Link to={title === "Privacy" ? "/terms" : "/privacy"} className="text-accent underline">
            {title === "Privacy" ? "Terms" : "Privacy"}
          </Link>
          .
        </p>
      </main>
    </div>
  );
}

export function Privacy() {
  usePageMeta("privacy");
  return (
    <Shell title="Privacy">
      <p>{BRAND} is an invite-only dating service. This page explains what we collect, why, and what you can do about it.</p>
      <h2>What we collect</h2>
      <ul>
        <li>From Google or Apple sign-in: your email address, name and profile picture link. From email sign-in: your email address.</li>
        <li>What you add: first name, a unique username, date of birth (to check you're 18 or older and show your age), gender, who you'd like to meet, bio, where you spend your days, and 3 photos.</li>
        <li>Your location, only if you choose to share it on your profile. We keep it only to about 1 km and never show it to anyone; others only see a rough distance like "under 5 km away".</li>
        <li>What happens in rounds and chats: your letters, likes and passes, matches and messages.</li>
        <li>Safety: people you block and reports you make or that are made about you.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To review join requests and keep the community real.</li>
        <li>To pair you in rounds, preferring people from the same place or nearby.</li>
        <li>If you type a member's username when taking a seat ("someone in mind"), to seat you at their table when a chair is free. Members can do the same with your username. Nobody is told who asked, and blocks always keep two people apart.</li>
        <li>To run matches and chats.</li>
        <li>To act on reports. When someone is reported, an admin can read the round letters and recent messages between the two people involved.</li>
      </ul>
      <h2>Who can see what</h2>
      <ul>
        <li>Your photos, bio and place: your current round partner, people you've matched with, and admins. Photos are never public.</li>
        <li>Your age: your round partners, matches and admins. Your date of birth itself is never shown to anyone; it is only used to work out your age.</li>
        <li>Your @username: people you've matched with, and admins.</li>
        <li>Your exact location: nobody. Not other members, not admins.</li>
        <li>Your email: admins only.</li>
      </ul>
      <h2>Where it's stored</h2>
      <p>Our servers and database are run by hosting providers (currently Render, Neon and Amazon Web Services). We don't sell your data or use it for advertising.</p>
      <h2>Your choices</h2>
      <ul>
        <li>Edit or remove your bio, place and location at any time on your profile.</li>
        <li>Block or report anyone you've met.</li>
        <li>Delete your account from your profile: this removes your profile, photos, matches and messages for good. If we had suspended your account, we keep only a one-way fingerprint of your email and sign-in ID, so a new account with them starts suspended.</li>
      </ul>
    </Shell>
  );
}

export function Terms() {
  usePageMeta("terms");
  return (
    <Shell title="Terms">
      <p>By using {BRAND} you agree to these terms.</p>
      <h2>Who can join</h2>
      <ul>
        <li>You must be 18 or older.</li>
        <li>One account per person, with real, recent photos of yourself.</li>
        <li>Membership is invite-only and reviewed by a person; we can decline or remove any account.</li>
      </ul>
      <h2>How to behave</h2>
      <ul>
        <li>No harassment, threats, hate, or sexual content.</li>
        <li>No spam, scams, or selling.</li>
        <li>Don't share anyone's photos or messages outside {BRAND}.</li>
      </ul>
      <h2>Safety</h2>
      <p>Meeting people carries risk. Meet in public, tell a friend, and report anyone who makes you uncomfortable. We review every report and may suspend accounts.</p>
      <h2>Ending your account</h2>
      <p>You can delete your account at any time from your profile. We may suspend accounts that break these terms.</p>
      <h2>No guarantees</h2>
      <p>{BRAND} is provided as is. We can't promise matches, and we aren't responsible for what members do outside the service.</p>
    </Shell>
  );
}
