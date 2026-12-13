import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";
import { useSessionTheme } from "../theme";
import { useNow } from "../clock";
import { ageBandLabel, sessionFor } from "../ages";
import { SignIn } from "./SignIn";
import { ProfileForm } from "./ProfileForm";
import { PhotoManager } from "./PhotoManager";
import { Countdown } from "./Countdown";
import { ArrowRight, Calendar, Camera, Chat, Check, Clock, Mail, Pen, User } from "./Icons";
import { Postmark, Stamp, WaxSeal } from "./Stationery";
import { emailSignInEnabled } from "./EmailSignIn";

export function formatSession(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

const STEPS = ["Sign in", "About you", "Photos", "Review"];

/** Progress across the invite request. `at` is the current step, 0-based. */
function Stepper({ at }: { at: number }) {
  return (
    <ol className="mb-7 flex items-center" aria-label={`Step ${at + 1} of ${STEPS.length}: ${STEPS[at]}`}>
      {STEPS.map((label, i) => {
        const done = i < at;
        const current = i === at;
        return (
          <li key={label} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <motion.span
                initial={false}
                animate={{ scale: current ? [1, 1.15, 1] : 1 }}
                transition={current ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
                className={`grid size-8 place-items-center rounded-[3px] font-mono text-xs transition-colors ${
                  done ? "bg-accent text-accent-ink" : current ? "bg-surface text-accent outline outline-2 outline-accent" : "border border-dashed border-ink/25 text-muted"
                }`}
              >
                {done ? (
                  <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 400, damping: 15, delay: i * 0.08 }}>
                    <Check className="size-4" />
                  </motion.span>
                ) : (
                  i + 1
                )}
              </motion.span>
              <span className={`font-mono text-[10px] uppercase tracking-[0.12em] ${current ? "text-ink" : "text-muted"}`}>{label}</span>
            </div>
            {i < STEPS.length - 1 && (
              <span className="relative mx-1 mb-5 h-px flex-1 overflow-hidden border-t border-dashed border-ink/25">
                <motion.span
                  className="absolute -top-px left-0 right-0 h-0.5 origin-left bg-accent"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: done ? 1 : 0 }}
                  transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1], delay: 0.15 + i * 0.12 }}
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h2 className="font-display text-[2rem] leading-tight tracking-tight">{children}</h2>
      {sub && <p className="leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

/** Everything about getting in: sign in, profile, photos, review status, then joining. */
export function JoinCard() {
  const { me, loading, logout, refresh } = useAuth();
  const { next } = useSessionTheme();
  const [error, setError] = useState<string | null>(null);
  // Ticks, so the seat button opens the moment the session starts (by the server's clock).
  const now = useNow(1000);
  // Sessions can have an age range, so this is the next one this member can actually join.
  const mine = sessionFor(next, me?.age);
  const when = mine ? formatSession(mine.startsAt) : null;
  const band = mine ? ageBandLabel(mine) : null;

  async function resubmit() {
    setError(null);
    try {
      await api("/me/resubmit", { method: "POST", body: {} });
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  let body;
  const stepKey = loading
    ? "loading"
    : !me
      ? "signin"
      : !me.profileComplete
        ? "profile"
        : (me.status === "PENDING" && me.photos.length < 3) || me.status === "CHANGES_REQUESTED"
          ? "photos"
          : me.status;
  if (loading) {
    body = (
      <div className="space-y-4">
        <div className="h-8 animate-pulse rounded-[3px] bg-tint" />
        <div className="h-40 animate-pulse rounded-soft bg-tint" />
      </div>
    );
  } else if (!me) {
    body = (
      <div className="space-y-6">
        <Stepper at={0} />
        <Title sub="It takes about two minutes. A real person reviews every request.">Request an <span className="italic">invitation</span></Title>
        <ul className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
          {[
            { icon: User, label: emailSignInEnabled() ? "Google or email" : "Sign in with Google" },
            { icon: Pen, label: "First name" },
            { icon: Camera, label: "3 good photos" },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="space-y-2 rounded-[3px] border border-dashed border-ink/20 px-2 py-3 font-mono text-[10px] font-normal uppercase tracking-[0.1em]">
              <Icon className="mx-auto size-5 text-accent" />
              {label}
            </li>
          ))}
        </ul>
        <SignIn />
      </div>
    );
  } else if (!me.profileComplete) {
    body = (
      <div className="space-y-6">
        <Stepper at={1} />
        <Title sub="Your table sees your first name and age. Matches also see your @username.">A little about you</Title>
        <ProfileForm />
      </div>
    );
  } else if ((me.status === "PENDING" && me.photos.length < 3) || me.status === "CHANGES_REQUESTED") {
    const changes = me.status === "CHANGES_REQUESTED";
    body = (
      <div className="space-y-6">
        <Stepper at={2} />
        <Title sub={changes ? undefined : "Clear, recent photos of just you. These are the first thing your partner sees."}>
          {changes ? "Let's update your photos" : "Add your best three"}
        </Title>
        {changes && (
          <div className="flex gap-3 rounded-soft bg-pastel-2/70 p-4 text-sm">
            <Chat className="mt-0.5 size-5 shrink-0" />
            <p>
              <strong className="block">A note from the team</strong>
              {me.reviewNote}
            </p>
          </div>
        )}
        <PhotoManager photos={me.photos} onChange={() => refresh()} />
        {changes && (
          <button onClick={resubmit} disabled={me.photos.length < 3} className="btn-primary w-full">
            Send for review again <ArrowRight className="size-4" />
          </button>
        )}
        {error && <p className="text-sm text-like">{error}</p>}
      </div>
    );
  } else if (me.status === "PENDING") {
    body = (
      <div className="space-y-6">
        <Stepper at={3} />
        <div className="relative mx-auto h-44 w-64" aria-hidden>
          {me.photos.slice(0, 3).map((p, i) => (
            <span key={p.id} className="absolute top-2 w-28" style={{ left: `${i * 34}%`, transform: `rotate(${(i - 1) * 8}deg) translateY(${i === 1 ? -6 : 6}px)`, zIndex: i === 1 ? 2 : 1 }}>
              <Stamp>
                <img src={p.url} alt="" className="aspect-[4/5] w-full object-cover" />
              </Stamp>
            </span>
          ))}
          <span className="sticker absolute -bottom-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap">
            <span className="relative grid size-2.5 place-items-center">
              <span className="animate-radar absolute inset-0 rounded-full bg-accent" />
              <span className="relative size-2.5 rounded-full bg-accent" />
            </span>
            In review
          </span>
        </div>
        <Title
          sub={
            <>
              We're looking at your profile now. Once you're approved you can join {when ? <strong className="text-ink">{when}</strong> : "the next session"}.
            </>
          }
        >
          You're on the list, {me.firstName}.
        </Title>
        <Link to="/profile" className="btn-ghost w-full">
          Edit photos
        </Link>
      </div>
    );
  } else if (me.status === "APPROVED") {
    const s = mine;
    const live = s && now >= new Date(s.startsAt).getTime() && now < new Date(s.endsAt).getTime();
    body = (
      <div className="space-y-6">
        <div className="flex items-center gap-8">
          <div className="relative">
            {me.photos[0] ? (
              <Stamp className="w-16">
                <img src={me.photos[0].url} alt="" className="aspect-[4/5] w-full object-cover" />
              </Stamp>
            ) : (
              <span className="grid size-16 place-items-center bg-tint font-display text-2xl text-accent">{me.firstName?.[0]}</span>
            )}
            <span className="absolute -bottom-3 -right-5 rotate-[-12deg]">
              <Postmark top="Member" middle="OK" size={44} waves={false} />
            </span>
          </div>
          <div>
            <p className="eyebrow">Invitation accepted</p>
            <h2 className="font-display text-3xl leading-tight">
              You're in, <span className="italic">{me.firstName}</span>.
            </h2>
          </div>
        </div>

        <div className="space-y-4 border-y border-dashed border-ink/20 py-5">
          {live ? (
            <>
              <Countdown startsAt={s!.startsAt} endsAt={s!.endsAt} />
              <p className="text-sm text-muted">The session is on right now. Rooms fill up as people arrive.</p>
            </>
          ) : s ? (
            <>
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <Calendar className="size-4 text-accent" /> {when}
                {band && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">{band}</span>}
              </p>
              <Countdown startsAt={s.startsAt} endsAt={s.endsAt} />
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Clock className="size-4" /> The next session for your age group will be announced soon.
            </p>
          )}
        </div>

        {live ? (
          <Link to="/room" className="btn-primary w-full py-4 text-lg">
            <Mail className="size-5" /> Take your seat
          </Link>
        ) : (
          <button disabled className="btn-primary w-full py-4">
            Your seat opens at the session
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Link to="/matches" className="btn-ghost py-3 text-sm">
            <Chat className="size-4" /> Letters
          </Link>
          <Link to="/profile" className="btn-ghost py-3 text-sm">
            <User className="size-4" /> Profile
          </Link>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-3 py-4 text-center">
        <div className="flex justify-center opacity-60 grayscale">
          <WaxSeal size={52} />
        </div>
        <Title sub="We couldn't approve your request this time. Thank you for your interest.">Not this time</Title>
      </div>
    );
  }

  return (
    <motion.div layout transition={{ layout: { duration: 0.45, ease: [0.2, 0.7, 0.2, 1] } }} id="join" className="card scroll-mt-24 overflow-hidden p-6 shadow-[var(--shadow-lift)] sm:p-8">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={stepKey}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
        >
          {body}
        </motion.div>
      </AnimatePresence>
      {me && (
        <p className="mt-7 flex flex-wrap items-center gap-x-2 border-t border-line pt-4 text-xs text-muted">
          <span className="truncate">Signed in as {me.email}</span>·
          <button onClick={logout} className="font-semibold hover:text-ink">
            Sign out
          </button>
          {me.isAdmin && (
            <>
              ·
              <Link to="/admin" className="font-semibold hover:text-ink">
                Admin
              </Link>
            </>
          )}
        </p>
      )}
    </motion.div>
  );
}
