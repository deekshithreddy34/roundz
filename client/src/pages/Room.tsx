import { useCallback, useEffect, useRef, useState } from "react";
import { usePageMeta } from "../usePageMeta";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { sessionFor } from "../ages";
import { useSessionTheme } from "../theme";
import { Countdown } from "../components/Countdown";
import { NavBar } from "../components/NavBar";
import { PhotoGallery } from "../components/PhotoGallery";
import { SafetyButton } from "../components/SafetyDialog";
import { HeartRain, Ring, RoomOrbit } from "../components/Art";
import { HeartBurst3D, RoomScene3D, preload3D } from "../components/three";
import { Stagger, StaggerItem, ease } from "../components/motion";
import { ArrowRight, Chat, Clock, Lock, Mail, Users } from "../components/Icons";
import { Envelope, Postmark, Stamp, WaxSeal } from "../components/Stationery";
import { send, useRoom, useServerNow, type RoomState, type RoundResult } from "../socket";

const INTRO_MAX = 500;
const ROOM_SIZE = 10;
type Round = NonNullable<RoomState["round"]>;

function mmss(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/* ---------- pieces ---------- */

/** Ring timer with the time left in the middle. */
function TimerRing({ endsAt, stageMs, now, size = 76 }: { endsAt: string; stageMs: number; now: number; size?: number }) {
  const left = new Date(endsAt).getTime() - now;
  const urgent = left < 10_000;
  return (
    <motion.div animate={urgent ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={urgent ? { duration: 1, repeat: Infinity } : {}}>
    <Ring value={left / stageMs} size={size} stroke={size > 70 ? 7 : 5} urgent={urgent}>
      <span className={`font-mono tabular-nums ${size > 70 ? "text-lg" : "text-xs"} ${urgent ? "text-like" : ""}`} aria-live={urgent ? "polite" : "off"}>
        {mmss(left)}
      </span>
    </Ring>
    </motion.div>
  );
}

/** Where you are in the round: Write → Open → Decide. */
function StageSteps({ stage }: { stage: "INTRO" | "SWIPE" }) {
  const steps = ["Write", "Open", "Decide"];
  const at = stage === "INTRO" ? 0 : 2;
  return (
    <ol className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em]" aria-label={`Stage: ${steps[at]}`}>
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span className={`border-b-2 pb-0.5 ${i === at ? "border-accent text-ink" : i < at ? "border-transparent text-muted line-through decoration-1" : "border-transparent text-muted/60"}`}>{s}</span>
          {i < steps.length - 1 && <span className="text-muted/50">—</span>}
        </li>
      ))}
    </ol>
  );
}

/** Ten seats, filled for each person in the room. */
function SeatMeter({ count }: { count: number }) {
  return (
    <div className="flex gap-1" aria-label={`${count} of ${ROOM_SIZE} seats taken`}>
      {Array.from({ length: ROOM_SIZE }, (_, i) => (
        <span key={i} className={`h-2 w-3 rounded-[1px] ${i < count ? "bg-accent" : "border border-line"}`} />
      ))}
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1" aria-hidden>
      {[0, 150, 300].map((d) => (
        <span key={d} className="size-1.5 animate-bounce rounded-full bg-accent" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  );
}

const starters = (name: string) => [`Hi ${name}! `, "My perfect Sunday is ", "Ask me about ", "Two truths and a lie: ", "Right now I'm obsessed with "];

function IntroStage({ round, now }: { round: Round; now: number }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const name = round.partner.firstName;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    const res = await send("round:intro", { text });
    setSending(false);
    if (!res.ok) setError(res.error ?? "Couldn't send");
  }

  function addStarter(s: string) {
    setText((t) => (t.trim() ? `${t.trimEnd()} ${s}` : s));
    requestAnimationFrame(() => {
      const el = box.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:items-start" style={{ perspective: 1400 }}>
      {/* their photo, as a print pinned to the desk */}
      <motion.div
        initial={{ rotateY: -70, opacity: 0, x: -40, rotate: -6 }}
        animate={{ rotateY: 0, opacity: 1, x: 0, rotate: -1.5 }}
        transition={{ type: "spring", stiffness: 110, damping: 16 }}
        className="card p-3 pb-4 shadow-[var(--shadow-lift)]"
      >
        <PhotoGallery photos={round.partner.photos} name={name} age={round.partner.age} bio={round.partner.bio} place={round.partner.place} distance={round.partner.distance}>
          <p className="mt-1 text-sm text-white/85">Tap the sides for more photos</p>
        </PhotoGallery>
        <p className="hand mt-3 text-center text-2xl text-ink/80">you're writing to {name}</p>
        <div className="mt-1 flex justify-center">
          <SafetyButton userId={round.partner.id} name={name} roundId={round.id} />
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {round.myIntro ? (
          <motion.div key="sealed" initial={{ opacity: 0, y: 40, rotate: 6 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 140, damping: 16 }} className="space-y-6 pt-4">
            <div className="flex items-center justify-between gap-4">
              <StageSteps stage="INTRO" />
              <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} size={64} />
            </div>
            <Envelope
              className="mx-auto w-full max-w-md"
              front={
                <div className="flex h-full items-end justify-between p-5">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">To</p>
                    <p className="hand text-4xl leading-none">{name}</p>
                  </div>
                  <Postmark top="Sealed" middle="Room" bottom="tonight" size={58} waves={false} />
                </div>
              }
            />
            <div role="status" className="flex items-center justify-center gap-3 text-center text-sm text-muted">
              {round.partnerIntroDone ? (
                <span className="font-medium text-ink">Both letters are sealed. Opening…</span>
              ) : (
                <>
                  <TypingDots /> {name} is still writing. Both letters open at the same moment.
                </>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="write"
            onSubmit={submit}
            exit={{ opacity: 0, y: 30, scale: 0.9, rotate: -4, transition: { duration: 0.35 } }}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease, delay: 0.2 }}
            className="card relative space-y-5 p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-3">
                <StageSteps stage="INTRO" />
                <h2 className="font-display text-4xl italic leading-tight">Dear {name},</h2>
              </div>
              <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} />
            </div>
            <label htmlFor="intro" className="sr-only">
              Your letter to {name}
            </label>
            <div className="relative -mx-2">
              <textarea
                ref={box}
                id="intro"
                autoFocus
                rows={5}
                maxLength={INTRO_MAX}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="ruled w-full resize-none rounded-[3px] bg-transparent px-2 font-display text-xl outline-none placeholder:italic placeholder:text-muted/60"
                placeholder="A line or a paragraph. Be yourself."
              />
              <span className="pointer-events-none absolute -bottom-5 right-2 font-mono text-[10px] tabular-nums text-muted">
                {text.length}/{INTRO_MAX}
              </span>
            </div>
            <Stagger className="flex flex-wrap gap-2 pt-3" gap={0.06}>
              {starters(name).map((s) => (
                <StaggerItem key={s}>
                  <motion.button type="button" whileHover={{ y: -2 }} whileTap={{ scale: 0.95 }} onClick={() => addStarter(s)} className="chip text-ink transition-colors hover:border-accent hover:text-accent">
                    {s.trim()}…
                  </motion.button>
                </StaggerItem>
              ))}
            </Stagger>
            <div className="flex items-center justify-between gap-4 border-t border-line pt-5">
              <p className="flex items-center gap-2 text-xs text-muted">
                <Lock className="size-3.5 shrink-0" /> Sealed until you've both written
              </p>
              <button disabled={sending || !text.trim()} className="btn-primary shrink-0">
                {sending ? (
                  "Sealing…"
                ) : (
                  <>
                    Seal and send <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </div>
            {error && (
              <p role="alert" className="text-sm text-like">
                {error}
              </p>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Their letter: the envelope arrives sealed, opens, then the letter unfolds to full size. */
function OpenedLetter({ name, text }: { name: string; text: string | null }) {
  const [stage, setStage] = useState<"sealed" | "opening" | "read">("sealed");
  useEffect(() => {
    const a = setTimeout(() => setStage("opening"), 350);
    const b = setTimeout(() => setStage("read"), 1700);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  return (
    <div className="relative" style={{ perspective: 1000 }}>
      <AnimatePresence mode="wait" initial={false}>
        {stage !== "read" ? (
          <motion.div key="env" exit={{ opacity: 0, y: -20, transition: { duration: 0.25 } }}>
            <Envelope
              open={stage === "opening"}
              className="mx-auto w-full max-w-sm"
              letter={
                <div className="card h-full rounded-[3px] px-5 py-4">
                  <p className="font-display text-xl italic">Dear you,</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">{text}</p>
                </div>
              }
              front={
                <div className="flex h-full items-end p-5">
                  <p className="hand text-3xl leading-none">from {name}</p>
                </div>
              }
            />
          </motion.div>
        ) : (
          <motion.div
            key="letter"
            initial={{ rotateX: -75, opacity: 0, y: -10 }}
            animate={{ rotateX: 0, opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease }}
            style={{ transformOrigin: "top" }}
            className="card relative px-6 pb-6 pt-5"
          >
            <div className="absolute -right-3 -top-5 rotate-[10deg]">
              <Postmark top="Opened" middle="Together" bottom="just now" size={64} waves={false} />
            </div>
            <p className="font-display text-xl italic text-muted">Dear you,</p>
            <p className="mt-2 font-display text-[1.35rem] leading-relaxed">{text}</p>
            <p className="hand mt-4 text-right text-3xl leading-none">— {name}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SwipeStage({ round, now }: { round: Round; now: number }) {
  const [error, setError] = useState<string | null>(null);
  const [flying, setFlying] = useState<"LIKE" | "PASS" | null>(null);
  const voted = round.myVote !== null;
  const name = round.partner.firstName;

  // The card follows your finger; its tilt and the LIKE / PASS stamps follow how far it's dragged.
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], [-18, 18]);
  const likeOpacity = useTransform(x, [30, 130], [0, 1]);
  const passOpacity = useTransform(x, [-130, -30], [1, 0]);

  const choose = useCallback(
    async (choice: "LIKE" | "PASS") => {
      if (voted || flying) return;
      setFlying(choice);
      await animate(x, choice === "LIKE" ? 700 : -700, { duration: 0.45, ease: [0.4, 0, 0.6, 1] });
      const res = await send("round:vote", { choice });
      if (!res.ok) {
        setError(res.error ?? "Couldn't save your choice");
        setFlying(null);
        animate(x, 0, { type: "spring", stiffness: 300, damping: 25 });
      }
    },
    [voted, flying, x],
  );

  useEffect(() => {
    if (voted) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") choose("LIKE");
      if (e.key === "ArrowLeft") choose("PASS");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [voted, choose]);

  const theirIntro = <OpenedLetter name={name} text={round.partnerIntro} />;

  const actions = voted ? (
    <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} role="status" className="flex items-center justify-center gap-2 border-y border-line py-4 text-center text-sm">
      <Lock className="size-4 text-accent" /> Your answer is sealed. Waiting for {name}…
    </motion.p>
  ) : (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-8">
        <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.92 }} onClick={() => choose("PASS")} aria-label="Pass" className="btn-ghost px-5 py-3 text-sm">
          ← Not for me
        </motion.button>
        <motion.button
          whileHover={{ scale: 1.08, rotate: -6 }}
          whileTap={{ scale: 0.85 }}
          animate={{ rotate: [0, -3, 3, 0] }}
          transition={{ rotate: { duration: 2.4, repeat: Infinity, repeatDelay: 1.2 } }}
          onClick={() => choose("LIKE")}
          aria-label="Like"
          className="flex flex-col items-center gap-1"
        >
          <WaxSeal size={78} />
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-like">Yes →</span>
        </motion.button>
      </div>
      <p className="text-center text-xs text-muted">Drag the photo, tap, or use ← →. {name} only finds out if you both say yes.</p>
    </div>
  );

  return (
    <div className="mx-auto grid max-w-md gap-6 md:max-w-none md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] md:items-start">
      <div className="flex items-center justify-between md:hidden">
        <StageSteps stage="SWIPE" />
        <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} size={56} />
      </div>

      <div className="relative">
        {/* What's left once the card has flown: a sealed, private choice. */}
        <div className="absolute inset-0 grid place-items-center rounded-[4px] border border-dashed border-ink/25">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={voted || flying ? { scale: 1, opacity: 1 } : {}} className="w-full space-y-4 p-8 text-center">
            <Envelope className="mx-auto w-full max-w-[220px]" />
            <p className="font-display text-3xl italic">Sealed.</p>
            <p className="text-sm text-muted">Only you know what you answered.</p>
          </motion.div>
        </div>

        {!voted && (
          <motion.div
            drag={flying ? false : "x"}
            dragSnapToOrigin
            dragElastic={0.9}
            style={{ x, rotate }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 120 || info.velocity.x > 700) choose("LIKE");
              else if (info.offset.x < -120 || info.velocity.x < -700) choose("PASS");
            }}
            whileDrag={{ scale: 1.03, cursor: "grabbing" }}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card relative cursor-grab touch-pan-y select-none overflow-hidden p-3 pb-4 shadow-[var(--shadow-lift)]"
          >
            <PhotoGallery photos={round.partner.photos} name={name} age={round.partner.age} bio={round.partner.bio} place={round.partner.place} distance={round.partner.distance} />
            <div className="px-3 pb-3 pt-4 md:hidden">{theirIntro}</div>
            <motion.span style={{ opacity: likeOpacity }} className="pointer-events-none absolute left-7 top-9 -rotate-12">
              <WaxSeal size={96} />
            </motion.span>
            <motion.span style={{ opacity: passOpacity }} className="pointer-events-none absolute right-6 top-10 rotate-[10deg] rounded-[3px] border-[3px] border-double border-ink bg-surface/85 px-3 py-1.5 font-mono text-sm font-medium uppercase tracking-[0.14em] text-ink">
              Return to sender
            </motion.span>
          </motion.div>
        )}
        {voted && <div className="aspect-[4/5]" />}
        <div className="mt-2 flex justify-center">
          <SafetyButton userId={round.partner.id} name={name} roundId={round.id} />
        </div>
      </div>

      <div className="space-y-5">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease, delay: 0.1 }} className="card hidden space-y-6 p-7 md:block">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <StageSteps stage="SWIPE" />
              <h2 className="font-display text-3xl leading-tight">{voted ? "Nicely done." : <>Write back to <span className="italic">{name}</span>?</>}</h2>
            </div>
            <TimerRing endsAt={round.endsAt} stageMs={round.stageMs} now={now} />
          </div>
          {theirIntro}
          {actions}
        </motion.div>
        <div className="md:hidden">{actions}</div>

        <details className="group border-t border-line px-1 py-3.5 text-sm [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            Your letter
            <span className="text-muted transition group-open:rotate-180">⌄</span>
          </summary>
          <p className="mt-2 font-display text-lg italic leading-relaxed text-muted">{round.myIntro}</p>
        </details>

        {error && (
          <p role="alert" className="text-center text-sm text-like">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

/** When both say yes: the two photos arrive as stamps, a wax seal presses down, hearts burst. */
function MatchMoment({ result, myPhoto, theirPhoto, onClose }: { result: RoundResult; myPhoto?: string; theirPhoto?: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const words = ["It's", "mutual."];
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="page-glow fixed inset-0 z-50 grid place-items-center overflow-y-auto p-5"
    >
      <HeartBurst3D className="pointer-events-none fixed inset-0" fallback={<HeartRain />} />
      <div className="relative w-full max-w-sm text-center">
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="eyebrow justify-center">
          Signed, sealed
        </motion.p>
        <div className="relative mx-auto mb-6 mt-6 h-56 w-72">
          {[myPhoto, theirPhoto].map((src, i) => (
            <motion.div
              key={i}
              initial={{ x: i === 0 ? -260 : 260, y: -40, rotate: i === 0 ? -50 : 50, opacity: 0 }}
              animate={{ x: 0, y: 0, rotate: i === 0 ? -8 : 7, opacity: 1 }}
              transition={{ type: "spring", stiffness: 130, damping: 14, delay: 0.25 + i * 0.08 }}
              className={`absolute top-0 ${i === 0 ? "left-3" : "right-3"}`}
            >
              <Stamp className="w-36">{src ? <img src={src} alt="" className="aspect-[4/5] w-full object-cover" /> : <span className="block aspect-[4/5] bg-tint" />}</Stamp>
            </motion.div>
          ))}
          <motion.div className="absolute -bottom-2 left-1/2 -translate-x-1/2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.75 }}>
            <WaxSeal size={84} press />
          </motion.div>
        </div>
        <h2 id="match-title" className="font-display text-7xl italic leading-none" aria-label="It's mutual.">
          {words.map((w, i) => (
            <motion.span
              key={w}
              aria-hidden
              className={`inline-block ${i === 1 ? "text-like" : ""}`}
              initial={{ y: 30, opacity: 0, filter: "blur(6px)" }}
              animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
              transition={{ duration: 0.6, ease, delay: 1.15 + i * 0.15 }}
            >
              {w}&nbsp;
            </motion.span>
          ))}
        </h2>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} className="mt-3 text-lg text-muted">
          You and {result.partnerName} both said yes.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.65, duration: 0.5, ease }} className="mt-8 space-y-3">
          {result.matchId && (
            <a href={`/chat/${result.matchId}`} target="_blank" rel="noreferrer" className="btn-primary w-full py-4 text-base">
              <Chat className="size-5" /> Write to {result.partnerName}
            </a>
          )}
          <button onClick={onClose} className="btn-ghost w-full py-4 text-base">
            Back to the table
          </button>
        </motion.div>
        <p className="mt-4 text-xs text-muted">Your letters open in a new tab, so you keep your seat.</p>
      </div>
    </motion.div>
  );
}

function ResultToast({ result, onClose }: { result: RoundResult; onClose: () => void }) {
  useEffect(() => {
    const id = setTimeout(onClose, 4_000);
    return () => clearTimeout(id);
  }, [result, onClose]);

  const text =
    result.outcome === "NO_MATCH"
      ? `Not mutual with ${result.partnerName} this time.`
      : result.partnerLeft
        ? `${result.partnerName} left the room.`
        : `Time ran out with ${result.partnerName}.`;

  return (
    <motion.div
      role="status"
      initial={{ y: 80, opacity: 0, scale: 0.9 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 80, opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 22 }}
      className="card fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-sm items-center gap-3 px-5 py-3 text-sm shadow-[var(--shadow-lift)] md:bottom-6"
    >
      <Mail className="size-5 shrink-0 text-accent" />
      <span>
        {text} <span className="text-muted">Finding someone new…</span>
      </span>
    </motion.div>
  );
}

/* ---------- page ---------- */

export default function Room() {
  usePageMeta("tonight");
  const { me, loading } = useAuth();
  const { state, result, clearResult, connected, connError } = useRoom();
  const now = useServerNow();
  // The schedule comes from a plain request the site has already made, so Tonight can show it
  // straight away instead of waiting for the live connection.
  const { next } = useSessionTheme();
  const scheduled = sessionFor(next, me?.age);
  const [joinError, setJoinError] = useState<string | null>(null);
  // "Someone in mind": the @username typed in, and whether we're waiting for a chair at their table.
  const [near, setNear] = useState("");
  const [seeking, setSeeking] = useState<string | null>(null);
  const phase = state?.phase;
  useEffect(() => {
    if (phase && phase !== "OUTSIDE") setSeeking(null);
  }, [phase]);
  // While waiting, ask again every few seconds. Stops once seated, or if the session moves on.
  useEffect(() => {
    if (!seeking || phase !== "OUTSIDE") return;
    let live = true;
    const t = setInterval(async () => {
      const res = await send("room:join", { near: seeking });
      if (!live) return;
      if (!res.ok) {
        setJoinError(res.error ?? "Couldn't join");
        setSeeking(null);
      } else if (!res.waiting) setSeeking(null);
    }, 4000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [seeking, phase]);
  // Remember the partner's main photo by round, so the match screen can show it after the round ends.
  const partnerPhotos = useRef(new Map<string, string>());
  if (state?.round?.partner.photos[0]) partnerPhotos.current.set(state.round.id, state.round.partner.photos[0]);
  // Fetch the 3D code during a round so the match burst appears instantly.
  useEffect(() => {
    if (state?.phase === "ROUND") preload3D();
  }, [state?.phase]);

  if (loading) return null;
  if (!me || me.status !== "APPROVED" || me.photos.length < 3) {
    const approved = me?.status === "APPROVED";
    return (
      <div className="page-glow min-h-screen">
        <NavBar />
        <Panel>
          <Lock className="mx-auto size-8 text-accent" />
          <h1 className="font-display text-4xl">Members only</h1>
          <p className="text-muted">{approved ? "Add 3 photos to join a room." : "Rooms are open to approved members."}</p>
          <Link to={approved ? "/profile" : "/"} className="btn-primary w-full">
            {approved ? "Add photos" : "Back home"}
          </Link>
        </Panel>
      </div>
    );
  }

  /** Take a seat: anywhere, or at the table of the person typed under "someone in mind". */
  async function join(anywhere = false) {
    setJoinError(null);
    const who = anywhere ? "" : near.trim().replace(/^@+/, "");
    if (anywhere) setSeeking(null);
    const res = await send("room:join", who ? { near: who } : {});
    if (!res.ok) setJoinError(res.error ?? "Couldn't join");
    else if (res.waiting) setSeeking(who);
  }

  const s = state;
  const sessionStart = s?.session ? new Date(s.session.startsAt).getTime() : 0;
  const sessionEnd = s?.session ? new Date(s.session.endsAt).getTime() : 0;
  const endsIn = sessionEnd - now;
  const inRoom = s?.room && (s.phase === "WAITING" || s.phase === "ROUND");

  const noSession = (
    <Panel>
      <h1 className="font-display text-4xl">No session scheduled</h1>
      <p className="text-muted">Check back soon. We'll be here.</p>
    </Panel>
  );
  const upcoming = (startsAt: string, endsAt: string) => (
    <Panel wide>
      <p className="eyebrow">Almost time</p>
      <h1 className="font-display text-5xl">Doors open in</h1>
      <div className="flex justify-center">
        <Countdown startsAt={startsAt} endsAt={endsAt} size="lg" />
      </div>
      <p className="text-muted">Keep this page open. You'll be able to join the moment it starts.</p>
    </Panel>
  );

  let body;
  if (!s && next && !scheduled) {
    body = noSession;
  } else if (!s && scheduled && new Date(scheduled.startsAt).getTime() > now) {
    body = upcoming(scheduled.startsAt, scheduled.endsAt);
  } else if (connError && !s) {
    body = (
      <Panel>
        <p className="text-like">{connError}</p>
      </Panel>
    );
  } else if (!s) {
    body = (
      <Panel>
        <div className="mx-auto size-12 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label="Connecting" />
        <p className="text-muted">Finding your table…</p>
      </Panel>
    );
  } else if (s.phase === "NO_SESSION") {
    body = noSession;
  } else if (s.phase === "NOT_STARTED") {
    body = upcoming(s.session!.startsAt, s.session!.endsAt);
  } else if (s.phase === "OUTSIDE" && seeking) {
    body = (
      <Panel>
        <div className="mx-auto size-12 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden />
        <div role="status" className="space-y-2">
          <p className="eyebrow justify-center">Someone in mind</p>
          <h1 className="font-display text-4xl">Saving you a <span className="italic">chair</span></h1>
          <p className="mx-auto max-w-sm text-muted">
            You'll sit at <span className="font-mono text-ink">@{seeking}</span>'s table as soon as a chair is free there. If they're not here yet, we'll wait for them. They won't know you asked.
          </p>
        </div>
        <button onClick={() => join(true)} className="btn-primary w-full">
          Take any seat instead
        </button>
        <button onClick={() => setSeeking(null)} className="btn-ghost w-full">
          Stop waiting
        </button>
      </Panel>
    );
  } else if (s.phase === "OUTSIDE") {
    body = (
      <Panel wide>
        <RoomScene3D
          className="-mx-8 -mt-8 h-[300px] sm:-mx-10 sm:-mt-10 sm:h-[340px]"
          filled={6}
          pairs={2}
          fallback={
            <div className="mx-auto w-full max-w-[280px]">
              <RoomOrbit filled={6} label={<Users className="size-8 text-accent" />} />
            </div>
          }
        />
        <div className="space-y-2">
          <p className="eyebrow justify-center">The table is set</p>
          <h1 className="font-display text-5xl">Take a <span className="italic">seat</span></h1>
          <p className="mx-auto max-w-sm text-muted">You'll sit at a table of up to ten people. Your first letter starts as soon as there's someone for you to write to.</p>
        </div>
        <details className="group rounded-[4px] border border-dashed border-ink/20 px-4 py-3 text-left open:pb-4" open={near !== ""}>
          <summary className="cursor-pointer list-none text-sm font-semibold marker:hidden">
            Have someone in mind? <span className="font-normal text-muted">Optional</span>
          </summary>
          <label htmlFor="near" className="mt-3 block text-sm text-muted">
            Type their username and we'll seat you at their table when a chair is free. It looks like any other seat; they're never told.
          </label>
          <div className="relative mt-2">
            <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">@</span>
            <input
              id="near"
              value={near}
              onChange={(e) => setNear(e.target.value.replace(/\s/g, "").replace(/^@+/, ""))}
              maxLength={31}
              className="field pl-8"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="their.username"
            />
          </div>
        </details>
        <button onClick={() => join()} className="btn-primary w-full py-4 text-lg">
          <Mail className="size-5" /> {near.trim() ? "Sit at their table" : "Take your seat"}
        </button>
        {joinError && (
          <p role="alert" className="text-sm text-like">
            {joinError}
          </p>
        )}
      </Panel>
    );
  } else if (s.phase === "WAITING") {
    body = (
      <Panel wide>
        <RoomScene3D
          className="-mx-8 -mt-8 h-[320px] sm:-mx-10 sm:-mt-10 sm:h-[360px]"
          filled={s.room?.memberCount ?? 1}
          pairs={Math.floor(((s.room?.memberCount ?? 1) - 1) / 2)}
          you
          fallback={
        <div className="mx-auto w-full max-w-[300px]">
          <RoomOrbit
            filled={s.room?.memberCount ?? 1}
            you
            label={
              <span className="relative grid size-20 place-items-center">
                <span className="animate-radar absolute inset-0 rounded-full bg-like/25" />
                <WaxSeal size={56} />
              </span>
            }
          />
        </div>
          }
        />
        <div role="status" className="space-y-2">
          <p className="eyebrow justify-center">Fresh paper</p>
          <h1 className="font-display text-4xl">Finding someone to <span className="italic">write to</span></h1>
          <p className="mx-auto max-w-sm text-muted">You'll be paired as soon as someone who fits is free. Stay on this page.</p>
        </div>
      </Panel>
    );
  } else if (s.phase === "ROUND" && s.round) {
    body = s.round.stage === "INTRO" ? <IntroStage key={s.round.id} round={s.round} now={now} /> : <SwipeStage key={s.round.id} round={s.round} now={now} />;
  } else {
    body = (
      <Panel>
        <div className="flex justify-center">
          <WaxSeal size={64} />
        </div>
        <h1 className="font-display text-4xl">That's the <span className="italic">last post</span></h1>
        <p className="text-muted">Thanks for coming. Your letters stay open after the session.</p>
        <Link to="/matches" className="btn-primary w-full">
          Read your letters
        </Link>
      </Panel>
    );
  }

  return (
    <div className="page-glow min-h-screen">
      <NavBar>
        {inRoom && (
          <button onClick={() => send("room:leave")} className="rounded-[4px] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-muted hover:bg-tint hover:text-ink">
            Leave
          </button>
        )}
      </NavBar>

      {/* Session status: room seats and time left in the session */}
      {s?.session && s.phase !== "NOT_STARTED" && s.phase !== "NO_SESSION" && endsIn > 0 && (
        <div className="mx-auto mt-4 max-w-5xl px-5 sm:px-8">
          <div className="card flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 text-sm">
            {s.room ? (
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs uppercase tracking-[0.16em]">Table {s.room.id.padStart(2, "0")}</span>
                <SeatMeter count={s.room.memberCount} />
                <span className="text-muted">{s.room.memberCount} here</span>
              </div>
            ) : (
              <span className="font-mono text-xs uppercase tracking-[0.16em]">Not seated yet</span>
            )}
            <div className="flex min-w-48 flex-1 items-center gap-3">
              <Clock className="size-4 shrink-0 text-muted" />
              <div className="h-1 flex-1 overflow-hidden bg-tint">
                <div className="h-full bg-accent" style={{ width: `${Math.min(100, ((now - sessionStart) / (sessionEnd - sessionStart)) * 100)}%` }} />
              </div>
              <span className="font-mono text-xs tabular-nums text-muted">{mmss(endsIn)} left</span>
            </div>
          </div>
        </div>
      )}

      {!connected && s && (
        <p role="status" className="mx-auto mt-4 w-fit rounded-[3px] bg-pastel-2 px-4 py-1.5 text-center text-xs font-semibold">
          Reconnecting… your place in the room is kept.
        </p>
      )}

      <main className="mx-auto max-w-5xl px-5 pb-32 pt-6 sm:px-8 md:pb-16">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${s?.phase}-${s?.round?.id ?? ""}-${s?.round?.stage ?? ""}`}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16, scale: 0.98 }}
            transition={{ duration: 0.4, ease }}
          >
            {body}
          </motion.div>
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {result?.outcome === "MATCH" && (
          <MatchMoment key={result.roundId} result={result} myPhoto={me.photos[0]?.url} theirPhoto={partnerPhotos.current.get(result.roundId)} onClose={clearResult} />
        )}
        {result && result.outcome !== "MATCH" && <ResultToast key={result.roundId} result={result} onClose={clearResult} />}
      </AnimatePresence>
    </div>
  );
}

function Panel({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={`card mx-auto mt-2 space-y-6 overflow-hidden p-8 text-center sm:p-10 ${wide ? "max-w-lg" : "max-w-md"}`}>{children}</div>;
}
