import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BRAND } from "../brand";
import { useAuth } from "../auth";
import { ageBandLabel, sessionFor } from "../ages";
import { useSessionTheme } from "../theme";
import type { Theme } from "../api";
import { Countdown } from "../components/Countdown";
import { JoinCard, formatSession } from "../components/JoinCard";
import { NavBar } from "../components/NavBar";
import { HeroCollage } from "../components/PhoneMock";
import { RoundStory } from "../components/RoundStory";
import { Portrait, RoomOrbit } from "../components/Art";
import { RoomScene3D } from "../components/three";
import { Envelope, Postmark, Stamp, WaxSeal } from "../components/Stationery";
import { CountUp, Magnetic, Marquee, Reveal, ScrollProgress, SplitText, Stagger, StaggerItem, Tilt, ease } from "../components/motion";
import { ArrowRight, Calendar, EyeOff, Lock, Palette, Shield } from "../components/Icons";

/* ---------- content ---------- */

/** Shown as a sheet of stamps. Each has a paper colour and a slight tilt. */
const facts = [
  { to: 10, suffix: "", label: "people at the table", note: "Small enough to feel human", tone: "bg-pastel-1", rot: -3 },
  { to: 60, suffix: "s", label: "to write your letter", note: "Opened by you both at once", tone: "bg-pastel-2", rot: 2 },
  { to: 30, suffix: "s", label: "to decide, privately", note: "Nobody ever sees a pass", tone: "bg-pastel-3", rot: -1.5 },
  { to: 3, suffix: "", label: "photos, never public", note: "Seen only after you've written", tone: "bg-pastel-4", rot: 3 },
];

/** The starter weekly looks. Hovering one restyles this whole page with it. */
const looks: Theme[] = [
  look("Letters", "#ebe4d6", "#22303c", "#66707a", "#2f5d7c", "Newsreader", "Instrument Sans"),
  look("Sage Sunday", "#e6e9df", "#1f2a22", "#6c786f", "#4f8a64", "DM Serif Display", "DM Sans"),
  look("Golden Hour", "#efe3d0", "#2d1f14", "#86705c", "#e9803b", "Young Serif", "Nunito Sans"),
  look("Lavender Letters", "#e6e2ea", "#221b33", "#766d8c", "#7a5bd6", "Gloock", "Manrope"),
];
function look(name: string, bg: string, text: string, muted: string, accent: string, fontDisplay: string, fontBody: string): Theme {
  return {
    id: `look-${name}`,
    name,
    tokens: { bg, surface: "#fbf8f1", text, muted, accent, accentText: "#ffffff", like: "#e0365e", pass: "#8d8a83", radius: "6px", fontDisplay, fontBody },
    art: {},
    copy: {},
  };
}

const faqs = [
  { q: "Who can join?", a: "Anyone 18 or over. Sign in with Google or your email, tell us a little about you and add three good photos. A real person reviews every request before you can join a session." },
  { q: "Who sees my photos?", a: "Only the person you're paired with during a round, and people you match with. Photos have no public link, and we remove location data from every upload." },
  { q: "What happens if we don't match?", a: "Nothing awkward. Neither of you finds out who passed. You both stay in the room and get paired with someone new." },
  { q: "Why only once a week?", a: "Because everyone is there at the same time, you meet people who are actually present, instead of messages that sit unanswered for days." },
  { q: "Does it cost anything?", a: "No. It's free while we're getting started." },
];

/* ---------- pieces ---------- */

function SectionHead({ eyebrow, title, body, center }: { eyebrow: string; title: (string | { text: string; className?: string })[]; body?: string; center?: boolean }) {
  return (
    <div className={`mb-14 max-w-2xl space-y-4 ${center ? "mx-auto text-center" : ""}`}>
      <Reveal>
        <p className={`eyebrow ${center ? "justify-center" : ""}`}>{eyebrow}</p>
      </Reveal>
      <SplitText as="h2" words={title} className="font-display text-4xl leading-[1.06] tracking-tight sm:text-6xl" />
      {body && (
        <Reveal delay={0.2}>
          <p className="text-lg leading-relaxed text-muted">{body}</p>
        </Reveal>
      )}
    </div>
  );
}

const em = (text: string) => ({ text, className: "display-em text-accent" });

/** Handwritten notes pinned around the 3D hero. */
function Note({ children, className, delay = 0, rotate = -3 }: { children: React.ReactNode; className: string; delay?: number; rotate?: number }) {
  return (
    <motion.div
      className={`sticker absolute z-10 ${className}`}
      initial={{ opacity: 0, y: 24, rotate: rotate * 3 }}
      animate={{ opacity: 1, y: [0, -8, 0], rotate }}
      transition={{ opacity: { delay: 0.9 + delay }, rotate: { delay: 0.9 + delay, type: "spring", stiffness: 120 }, y: { delay: 1.3 + delay, duration: 6, repeat: Infinity, ease: "easeInOut" } }}
    >
      {children}
    </motion.div>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="mx-auto max-w-3xl px-5 pb-28 sm:px-8">
      <SectionHead eyebrow="P.S." title={["A few", em("questions")]} center />
      <Stagger className="divide-y divide-line border-y border-line">
        {faqs.map((f, i) => {
          const isOpen = open === i;
          return (
            <StaggerItem key={f.q}>
              <button onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen} className="group flex w-full items-baseline gap-5 py-6 text-left">
                <span className="font-mono text-xs text-muted">P.S.{String(i + 1).padStart(2, "0")}</span>
                <span className="flex-1 font-display text-2xl leading-snug transition-colors group-hover:text-accent">{f.q}</span>
                <motion.span animate={{ rotate: isOpen ? 45 : 0 }} className="font-mono text-xl text-muted">
                  +
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease }}>
                    <p className="pb-7 pl-[4.6rem] pr-8 text-lg leading-relaxed text-muted">{f.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </StaggerItem>
          );
        })}
      </Stagger>
    </section>
  );
}

/** The closing invitation: an envelope that opens when you scroll to it. */
function Invitation({ when }: { when: string }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div onViewportEnter={() => setTimeout(() => setOpen(true), 400)} viewport={{ once: true, amount: 0.6 }} className="mx-auto w-full max-w-md pt-24">
      <Envelope
        open={open}
        letter={
          <div className="card h-full rounded-[3px] px-6 py-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">An invitation</p>
            <p className="mt-2 font-display text-2xl italic leading-tight">Dear you,</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">Ten people, one table, {when}. Bring three good photos and something to say.</p>
          </div>
        }
        front={
          <div className="flex h-full items-end justify-between p-5">
            <p className="hand text-2xl text-ink/80">to: someone worth meeting</p>
            <Stamp rotate={4} className="w-14">
              <Portrait seed={6} className="aspect-[4/5] w-full" />
            </Stamp>
          </div>
        }
      />
    </motion.div>
  );
}

/* ---------- page ---------- */

export default function Landing() {
  const { next, theme, setPreview } = useSessionTheme();
  const { me } = useAuth();
  const member = me?.status === "APPROVED";
  const [trying, setTrying] = useState<string | null>(null);

  // Don't leave a tried-on theme applied after leaving the page.
  useEffect(() => () => setPreview(null), [setPreview]);

  function tryLook(l: Theme | null) {
    setTrying(l?.name ?? null);
    setPreview(l);
  }

  // Signed-in members see the next session for their age; visitors see the very next one.
  const upcoming = sessionFor(next, me?.age);
  const band = upcoming ? ageBandLabel(upcoming) : null;
  const when = upcoming ? formatSession(upcoming.startsAt) : "the next session";

  return (
    <div className={`page-glow min-h-screen overflow-x-clip ${member ? "pb-24 md:pb-0" : ""}`}>
      <ScrollProgress />
      <NavBar>
        {theme && (
          <span className="chip hidden lg:inline-flex">
            <span className="size-2 rounded-[2px] bg-accent" /> This week · <span className="text-ink">{trying ?? next?.theme.name ?? theme.name}</span>
          </span>
        )}
        {!me && (
          <a href="#join" className="btn-primary px-4 py-2 text-sm">
            Request an invitation
          </a>
        )}
      </NavBar>

      <main>
        {/* ---------- Hero ---------- */}
        <section className="relative">
          <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:pt-14">
            <div className="space-y-8">
              <motion.p initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }} className="eyebrow">
                Now in Hyderabad · by invitation · one evening a week
              </motion.p>
              <SplitText
                delay={0.15}
                words={["Write first.", { text: "Look second.", className: "display-em text-accent" }]}
                className="font-display text-[3.4rem] font-normal leading-[0.98] tracking-[-0.02em] sm:text-[5.2rem] lg:text-[5.6rem]"
              />
              <Reveal delay={0.5}>
                <p className="max-w-xl text-lg leading-relaxed text-muted sm:text-xl">
                  Ten people, one table. You get sixty seconds to write to someone. Your letters travel sealed and open at the same moment. Only then do you decide, privately.
                </p>
              </Reveal>

              {!me && (
                <Reveal delay={0.65} className="flex flex-wrap items-center gap-5">
                  <Magnetic>
                    <a href="#join" className="btn-primary px-7 py-4 text-base">
                      Request an invitation <ArrowRight className="size-4" />
                    </a>
                  </Magnetic>
                  <a href="#how" className="font-semibold underline decoration-line decoration-2 underline-offset-[6px] transition hover:decoration-accent">
                    Read how it works
                  </a>
                </Reveal>
              )}

              <Reveal delay={0.8}>
                {upcoming ? (
                  <div className="flex flex-wrap items-center gap-5">
                    <Postmark top="Next session" middle={new Date(upcoming.startsAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })} bottom={new Date(upcoming.startsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} size={92} waves={false} />
                    <div className="space-y-2">
                      {band && <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">{band}</p>}
                      <Countdown startsAt={upcoming.startsAt} endsAt={upcoming.endsAt} />
                    </div>
                  </div>
                ) : (
                  next && <p className="text-sm text-muted">Next session date coming soon.</p>
                )}
              </Reveal>
            </div>

            {me ? (
              <Reveal delay={0.3}>
                <JoinCard />
              </Reveal>
            ) : (
              <div className="relative">
                <RoomScene3D className="relative -mx-5 h-[400px] sm:mx-0 sm:h-[520px] lg:h-[600px]" filled={9} pairs={3} fallback={<HeroCollage />} />
                <Note className="left-0 top-[12%] sm:left-2" rotate={-4}>
                  sealed until you both write
                </Note>
                <Note className="right-0 top-[50%] sm:right-0" delay={0.25} rotate={3}>
                  3 letters in flight <WaxSeal size={22} />
                </Note>
                <Note className="bottom-[7%] left-[10%]" delay={0.5} rotate={-2}>
                  nobody sees a pass
                </Note>
              </div>
            )}
          </div>
        </section>

        {/* ---------- Telegram strip ---------- */}
        <div className="relative z-10 my-6 -rotate-1 border-y border-dashed border-ink/25 bg-surface py-4 shadow-[var(--shadow-soft)]">
          <Marquee
            className="font-mono text-lg uppercase tracking-[0.2em] text-ink sm:text-2xl [&_svg]:text-accent"
            items={["Write first stop", "Look second stop", "Ten people one table stop", "Letters open together stop", "Passes stay private stop"]}
          />
        </div>

        {/* ---------- A sheet of stamps ---------- */}
        <section className="mx-auto max-w-6xl px-5 pt-20 sm:px-8">
          <Stagger className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-4">
            {facts.map((f) => (
              <StaggerItem key={f.label}>
                <Tilt max={10} glare={false}>
                  <Stamp rotate={f.rot} className="block w-full">
                    <span className={`flex aspect-[4/5] flex-col justify-between p-4 ${f.tone}`}>
                      <span className="flex items-start justify-between">
                        <CountUp to={f.to} suffix={f.suffix} className="font-display text-6xl leading-none tracking-tight sm:text-7xl" />
                        <span className="font-mono text-[9px] uppercase tracking-widest text-muted">Roundz post</span>
                      </span>
                      <span>
                        <span className="block font-display text-lg italic leading-tight">{f.label}</span>
                        <span className="mt-1 block text-xs text-muted">{f.note}</span>
                      </span>
                    </span>
                  </Stamp>
                </Tilt>
              </StaggerItem>
            ))}
          </Stagger>
        </section>

        {/* ---------- Scroll story ---------- */}
        <section id="how" className="scroll-mt-24 pt-28">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHead eyebrow="How a round works" title={["Ninety seconds of", em("actual"), "conversation."]} body="Scroll to play a round." />
          </div>
          <RoundStory />
        </section>

        {/* ---------- The table ---------- */}
        <section className="py-28">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 sm:px-8 lg:grid-cols-2">
            <Reveal>
              <div className="card mx-auto w-full max-w-[460px] -rotate-1 p-6">
                <div className="flex items-baseline justify-between border-b border-line pb-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">Table plan · Room 03</p>
                  <p className="hand text-xl text-accent">tonight, 8pm</p>
                </div>
                <div className="px-4 pt-4">
                  <RoomOrbit
                    filled={9}
                    pairs={3}
                    label={
                      <div className="space-y-0.5">
                        <p className="font-display text-3xl italic">Room 03</p>
                        <p className="font-mono text-[10px] uppercase tracking-widest text-muted">3 letters out · 3 waiting</p>
                      </div>
                    }
                  />
                </div>
              </div>
            </Reveal>
            <div>
              <SectionHead eyebrow="The table" title={["A small table,", em("not"), "an endless feed."]} body="At session time you take a seat at a table of up to ten people." />
              <Stagger as="ol" className="space-y-6">
                {[
                  { title: "Only people who'd want to meet you", body: "You're paired with someone whose preferences match yours, both ways." },
                  { title: "Never the same person twice", body: "Once you've written to someone in a session, you won't be paired again." },
                  { title: "Short waits", body: "Several pairs write at once. When a round ends, you're paired again as soon as someone's free." },
                ].map((r, i) => (
                  <StaggerItem as="li" key={r.title} className="flex gap-5">
                    <span className="font-display text-4xl italic leading-none text-accent">{["i", "ii", "iii"][i]}.</span>
                    <div>
                      <p className="text-lg font-semibold">{r.title}</p>
                      <p className="text-muted">{r.body}</p>
                    </div>
                  </StaggerItem>
                ))}
              </Stagger>
            </div>
          </div>
        </section>

        {/* ---------- Weekly looks: hover to restyle the page ---------- */}
        <section className="mx-auto max-w-6xl px-5 pb-28 sm:px-8">
          <SectionHead eyebrow="New stationery every week" title={["New week,", em("new ink.")]} body="Each session has its own paper, ink and type, and everyone at the table sees the same set. Hover one to try it on this page." center />
          <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4" gap={0.1}>
            {looks.map((l, i) => {
              const t = l.tokens;
              const on = trying === l.name;
              return (
                <StaggerItem key={l.name}>
                  <button
                    type="button"
                    onPointerEnter={(e) => e.pointerType !== "touch" && tryLook(l)}
                    onPointerLeave={(e) => e.pointerType !== "touch" && tryLook(null)}
                    onClick={() => tryLook(on ? null : l)}
                    className="group block w-full text-left"
                  >
                    <div className="relative h-56 transition-transform duration-500 group-hover:-translate-y-2" style={{ rotate: `${[-2, 1.5, -1, 2][i]}deg` }}>
                      {/* envelope behind */}
                      <div className="absolute inset-x-4 bottom-0 top-10 rounded-[3px] shadow-[var(--shadow-soft)]" style={{ background: t.bg, backgroundImage: "var(--grain)" }} />
                      {/* the sheet */}
                      <div className={`absolute inset-x-0 bottom-6 top-0 space-y-3 rounded-[3px] p-5 shadow-[var(--shadow-lift)] transition ${on ? "ring-2" : ""}`} style={{ background: t.surface, color: t.text, ["--tw-ring-color" as string]: t.accent }}>
                        <p className="text-5xl" style={{ fontFamily: `"${t.fontDisplay}", Georgia, serif` }}>
                          Aa
                        </p>
                        <p className="text-sm italic" style={{ fontFamily: `"${t.fontDisplay}", Georgia, serif`, color: t.muted }}>
                          Dear you, I hope this finds you well…
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <span className="h-8 flex-1 rounded-[4px] text-center font-mono text-[10px] uppercase leading-8 tracking-widest" style={{ background: t.accent, color: t.accentText }}>
                            Take a seat
                          </span>
                          <span className="wax size-8" />
                        </div>
                      </div>
                    </div>
                    <p className="mt-4 flex items-center justify-between font-display text-xl">
                      {l.name}
                      <span className="font-mono text-[10px] uppercase tracking-widest text-muted">{on ? "Trying it on" : "Try it"}</span>
                    </p>
                  </button>
                </StaggerItem>
              );
            })}
          </Stagger>
        </section>

        {/* ---------- Safety ---------- */}
        <section className="mx-auto max-w-6xl px-5 pb-28 sm:px-8">
          <SectionHead eyebrow="Kind by design" title={["Built to feel", em("safe,"), "not sold."]} />
          <div className="grid gap-6 lg:grid-cols-2">
            <Reveal>
              <div className="card relative h-full overflow-hidden p-7 sm:p-9">
                <Shield className="size-7 text-accent" />
                <h3 className="mt-5 font-display text-3xl">Every member is reviewed by a person</h3>
                <p className="mt-2 text-muted">Three clear, recent photos of just you. We check every request by hand before it can take a seat.</p>
                <div className="relative mt-8 flex items-end gap-4">
                  <Stagger className="flex gap-3" gap={0.12}>
                    {[5, 8, 11].map((s, i) => (
                      <StaggerItem key={s}>
                        <Stamp rotate={[-4, 2, -1][i]} className="w-24">
                          <Portrait seed={s} className="aspect-[4/5] w-full" />
                        </Stamp>
                      </StaggerItem>
                    ))}
                  </Stagger>
                  <motion.div
                    initial={{ scale: 2.4, opacity: 0, rotate: -30 }}
                    whileInView={{ scale: 1, opacity: 1, rotate: -12 }}
                    viewport={{ once: true }}
                    transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.9 }}
                    className="absolute -right-2 -top-4 sm:right-4"
                  >
                    <Postmark top="Reviewed" middle="Approved" bottom="by hand" size={96} waves={false} />
                  </motion.div>
                </div>
              </div>
            </Reveal>
            <Stagger className="grid gap-6 sm:grid-cols-2">
              {[
                { icon: Lock, title: "Photos are never public", body: "No public links. Only your round partner and your matches can see them." },
                { icon: EyeOff, title: "Passes stay private", body: "Nobody finds out who passed. A match only happens when you both say yes." },
                { icon: Calendar, title: "One evening a week", body: "Show up, write to a few people properly, then get on with your life." },
                { icon: Palette, title: "Warm, not addictive", body: "No endless swiping, no scores, no streaks." },
              ].map(({ icon: Icon, title, body }, i) => (
                <StaggerItem key={title} className="h-full">
                  <div className="card group flex h-full flex-col p-6" style={{ rotate: `${[0.6, -0.8, -0.4, 0.8][i]}deg` }}>
                    <span className="flex items-center justify-between">
                      <Icon className="size-5 text-accent" />
                      <span className="font-mono text-[10px] text-muted">No. {i + 1}</span>
                    </span>
                    <h3 className="mt-auto pt-8 font-display text-xl">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </section>

        <Faq />

        {/* ---------- Final invitation ---------- */}
        {!me && (
          <section className="mx-auto max-w-6xl px-5 pb-28 sm:px-8">
            <div className="grid items-start gap-12 lg:grid-cols-2">
              <div className="space-y-5">
                <p className="eyebrow">R.S.V.P.</p>
                <SplitText as="h2" words={["Save your", { text: "seat.", className: "display-em text-accent" }]} className="font-display text-5xl leading-[1.02] sm:text-7xl" />
                <p className="max-w-md text-lg text-muted">Tables are small on purpose. Request an invitation now and you'll be ready for {when}.</p>
                <Invitation when={when} />
              </div>
              <div className="relative">
                <JoinCard />
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-10 text-sm text-muted sm:px-8">
          <span className="flex items-center gap-3">
            <WaxSeal size={28} />
            <span className="font-display text-xl italic text-ink">{BRAND}</span> · Hyderabad · © {new Date().getFullYear()} · 18+ only
          </span>
          <span className="hand text-xl">sealed with care</span>
        </div>
      </footer>
    </div>
  );
}
