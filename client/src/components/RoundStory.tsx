/**
 * "How a round works", told by scrolling: on large screens a sheet on the desk stays pinned while
 * each scroll step plays the next moment of a round on it. On phones the steps stack.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring, useTransform } from "motion/react";
import { Portrait, Ring } from "./Art";
import { Lock } from "./Icons";
import { Envelope, Postmark, Stamp, WaxSeal } from "./Stationery";
import { Reveal, ease } from "./motion";

const steps = [
  { title: "Meet", body: "You're paired with someone at the table. You see their first name, age and three photos. Nothing else." },
  { title: "Write", body: "Sixty seconds to write them a letter. A line or a paragraph, in your own words." },
  { title: "Open", body: "Both letters are sealed until you've both written, then they open at the same moment. Nobody writes to impress the other's." },
  { title: "Decide", body: "Thirty seconds to answer. Only you know what you said." },
  { title: "Seal", body: "Both said yes? A wax seal, and your correspondence opens and stays after the evening. If not, you get fresh paper and someone new." },
];

const INTRO_THEIRS = "Weekend baker, weekday overthinker. Tell me your comfort movie.";
const INTRO_MINE = "Paddington 2, obviously. Your best bake?";

function useTyping(text: string, run: boolean, speed = 38) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    setN(0);
    const id = setInterval(() => setN((v) => (v >= text.length ? v : v + 1)), speed);
    return () => clearInterval(id);
  }, [run, text, speed]);
  return text.slice(0, n);
}

/* ---------- the five moments, on the desk ---------- */

function MeetScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
      <motion.div initial={{ y: -60, rotate: -20, opacity: 0 }} animate={{ y: 0, rotate: -3, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 13 }} className="w-[62%]">
        <Stamp label="1/3">
          <Portrait seed={1} className="aspect-[4/5] w-full" />
        </Stamp>
      </motion.div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="hand text-3xl">
        you're writing to Ananya
      </motion.p>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
        Table 03 · round 1
      </motion.p>
    </div>
  );
}

function WriteScreen() {
  const typed = useTyping(INTRO_MINE, true);
  const [left, setLeft] = useState(60);
  useEffect(() => {
    const id = setInterval(() => setLeft((v) => (v > 1 ? v - 1 : 60)), 220);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex h-full flex-col gap-4 p-6">
      <div className="flex items-center justify-between">
        <p className="font-display text-3xl italic">Dear Ananya,</p>
        <Ring value={left / 60} size={40} stroke={3}>
          <span className="font-mono text-[10px] tabular-nums">0:{String(left).padStart(2, "0")}</span>
        </Ring>
      </div>
      <div className="ruled flex-1 font-display text-lg">
        {typed}
        <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-accent" />
      </div>
      <motion.div animate={{ opacity: typed.length === INTRO_MINE.length ? 1 : 0.4 }} className="btn-primary py-2.5 text-sm">
        Seal and send
      </motion.div>
    </div>
  );
}

function RevealScreen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex h-full flex-col justify-end gap-4 p-6 pb-10">
      <Envelope
        open={open}
        className="w-full"
        letter={
          <div className="card h-full rounded-[3px] px-4 py-3">
            <p className="font-display text-base italic text-muted">Dear you,</p>
            <p className="mt-1 font-display text-[15px] leading-snug">{INTRO_THEIRS}</p>
          </div>
        }
        front={
          <div className="flex h-full items-end p-4">
            <p className="hand text-2xl leading-none">from Ananya</p>
          </div>
        }
      />
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 8 }} transition={{ type: "spring", stiffness: 260, damping: 14, delay: 1.3 }} className="self-end">
        <Postmark top="Opened" middle="Together" bottom="8:14 pm" size={64} waves={false} />
      </motion.div>
    </div>
  );
}

function DecideScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-6 text-center">
      <p className="font-display text-3xl leading-tight">
        Write back to <span className="italic">Ananya</span>?
      </p>
      <div className="flex items-center gap-6">
        <span className="btn-ghost px-4 py-2.5 text-sm">← Not for me</span>
        <motion.span animate={{ scale: [1, 1, 0.86, 1.06, 1], rotate: [0, 0, -8, 3, 0] }} transition={{ duration: 2.6, times: [0, 0.45, 0.55, 0.65, 0.75], repeat: Infinity, repeatDelay: 0.6 }}>
          <WaxSeal size={68} />
        </motion.span>
      </div>
      <p className="flex items-center justify-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
        <Lock className="size-3" /> Only you know
      </p>
    </div>
  );
}

function MatchScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 p-6 text-center">
      <div className="relative h-36 w-52">
        <motion.div initial={{ x: -90, rotate: -30, opacity: 0 }} animate={{ x: 0, rotate: -9, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 14 }} className="absolute left-1 top-0 w-24">
          <Stamp>
            <Portrait seed={12} className="aspect-[4/5] w-full" />
          </Stamp>
        </motion.div>
        <motion.div initial={{ x: 90, rotate: 30, opacity: 0 }} animate={{ x: 0, rotate: 8, opacity: 1 }} transition={{ type: "spring", stiffness: 160, damping: 14 }} className="absolute right-1 top-0 w-24">
          <Stamp>
            <Portrait seed={1} className="aspect-[4/5] w-full" />
          </Stamp>
        </motion.div>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="absolute -bottom-3 left-1/2 -ml-7">
          <WaxSeal size={56} press />
        </motion.span>
      </div>
      <motion.p initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.9 }} className="font-display text-4xl italic">
        It's <span className="text-like">mutual.</span>
      </motion.p>
      <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 1.1 }} className="btn-primary w-full py-2.5 text-sm">
        Write to Ananya
      </motion.div>
    </div>
  );
}

const screens = [MeetScreen, WriteScreen, RevealScreen, DecideScreen, MatchScreen];

/** A sheet of paper on the desk, where each moment of the round plays. */
function Desk({ step, className = "" }: { step: number; className?: string }) {
  const Screen = screens[step]!;
  return (
    <div className={`relative ${className}`}>
      {/* the sheets underneath */}
      <div className="card absolute inset-0 translate-x-2 translate-y-2 rotate-[2.5deg] opacity-70" aria-hidden />
      <div className="card relative aspect-[9/13] overflow-hidden shadow-[var(--shadow-lift)]">
        <div className="flex items-center justify-between border-b border-line px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          <span>No. {String(step + 1).padStart(2, "0")}</span>
          <span>{steps[step]!.title}</span>
        </div>
        <div className="absolute inset-x-0 bottom-0 top-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              className="h-full"
              initial={{ opacity: 0, y: 24, rotate: 1.5 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              exit={{ opacity: 0, y: -24, rotate: -1.5 }}
              transition={{ duration: 0.45, ease }}
            >
              <Screen />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export function RoundStory() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [step, setStep] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => setStep(Math.min(steps.length - 1, Math.max(0, Math.floor(v * steps.length)))));
  const rail = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });
  const rotateY = useTransform(scrollYProgress, [0, 1], [-16, 16]);
  const rotateX = useTransform(scrollYProgress, [0, 0.5, 1], [6, 0, 6]);

  return (
    <>
      {/* Large screens: pinned phone, scroll plays the round */}
      <div ref={ref} className="relative hidden lg:block" style={{ height: `${steps.length * 85}vh` }}>
        <div className="sticky top-0 flex h-screen items-center">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto] items-center gap-16 px-8">
            <div className="relative pl-10">
              <div className="absolute bottom-3 left-[11px] top-3 w-px border-l border-dashed border-ink/30">
                <motion.div className="w-0.5 -translate-x-px origin-top bg-accent" style={{ height: "100%", scaleY: rail }} />
              </div>
              <ol className="space-y-7">
                {steps.map((s, i) => (
                  <motion.li key={s.title} animate={{ opacity: i === step ? 1 : 0.35, x: i === step ? 0 : -6 }} transition={{ duration: 0.4, ease }} className="relative">
                    <motion.span
                      animate={{ scale: i === step ? 1 : 0.6 }}
                      className={`absolute -left-10 top-1 grid size-6 place-items-center bg-surface font-mono text-[10px] ${i <= step ? "text-accent outline outline-1 outline-accent" : "text-muted outline outline-1 outline-line"}`}
                    >
                      {i + 1}
                    </motion.span>
                    <h3 className="font-display text-4xl tracking-tight">{s.title}</h3>
                    <AnimatePresence initial={false}>
                      {i === step && (
                        <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease }} className="max-w-md overflow-hidden pt-2 text-lg leading-relaxed text-muted">
                          {s.body}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </motion.li>
                ))}
              </ol>
            </div>
            <div style={{ perspective: 1200 }}>
              <motion.div style={{ rotateY, rotateX }}>
                <Desk step={step} className="w-[min(360px,calc(78vh*9/13))]" />
              </motion.div>
            </div>
          </div>
        </div>
      </div>

      {/* Phones: each step with its own screen */}
      <div className="space-y-14 px-5 lg:hidden">
        {steps.map((s, i) => (
          <Reveal key={s.title} className="grid items-center gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="font-mono text-xs uppercase tracking-[0.18em] text-accent">No. {String(i + 1).padStart(2, "0")}</span>
              <h3 className="font-display text-4xl">{s.title}</h3>
              <p className="text-muted">{s.body}</p>
            </div>
            <Desk step={i} className="mx-auto w-full max-w-[280px]" />
          </Reveal>
        ))}
      </div>
    </>
  );
}
