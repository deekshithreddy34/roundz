import { useEffect, useState } from "react";
import { usePageMeta } from "../usePageMeta";
import { getSocket } from "../socket";
import { Link } from "react-router";
import { api } from "../api";
import { serverNow } from "../clock";
import { Avatar } from "../components/Avatar";
import { NavBar } from "../components/NavBar";
import { Portrait } from "../components/Art";
import { ArrowRight } from "../components/Icons";
import { Postmark, Stamp, WaxSeal } from "../components/Stationery";
import { SplitText, Stagger, StaggerItem } from "../components/motion";
import { HeartSpin3D } from "../components/three";
import { motion } from "motion/react";

type MatchRow = {
  id: string;
  createdAt: string;
  partner: { id: string; firstName: string | null; username: string | null; age: number | null; bio: string | null; photos: string[] };
  lastMessage: { body: string; senderId: string; createdAt: string } | null;
};

/** "now", "5m", "3h", "Yesterday", or a short date. */
export function shortTime(iso: string) {
  const d = new Date(iso);
  const mins = Math.round((serverNow() - d.getTime()) / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  if (mins < 60 * 48) return "Yesterday";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function Matches() {
  usePageMeta("letters");
  const [matches, setMatches] = useState<MatchRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => api<MatchRow[]>("/matches").then(setMatches).catch((e) => setError(e.message));
    load();
    const s = getSocket();
    s.on("matches:changed", load);
    return () => {
      s.off("matches:changed", load);
    };
  }, []);

  const fresh = matches?.filter((m) => !m.lastMessage) ?? [];
  const talking = matches?.filter((m) => m.lastMessage) ?? [];

  return (
    <div className="page-glow min-h-screen pb-28 md:pb-16">
      <NavBar />
      <main className="mx-auto max-w-3xl space-y-10 px-5 pt-8 sm:px-8">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="eyebrow">Correspondence</p>
            <SplitText words={["Letters"]} className="font-display text-5xl italic tracking-tight" />
          </div>
          {matches && matches.length > 0 && (
            <motion.span initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.3 }} >
              <Postmark top="Mutual" middle={String(matches.length).padStart(2, "0")} bottom={matches.length === 1 ? "seal" : "seals"} size={70} waves={false} />
            </motion.span>
          )}
        </div>

        {error && <p className="text-like">{error}</p>}
        {!matches && !error && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-[4px] bg-tint" />
            ))}
          </div>
        )}

        {matches?.length === 0 && (
          <div className="card space-y-5 p-10 text-center">
            <div className="relative mx-auto h-40 w-64" aria-hidden>
              {[2, 9].map((seed, i) => (
                <motion.div
                  key={seed}
                  initial={{ x: i ? 60 : -60, rotate: i ? 30 : -30, opacity: 0 }}
                  animate={{ x: 0, rotate: i ? 8 : -8, opacity: 1, y: [0, -6, 0] }}
                  transition={{ type: "spring", stiffness: 120, damping: 12, delay: 0.15 * i, y: { repeat: Infinity, duration: 3 + i, ease: "easeInOut" } }}
                  className={`absolute top-2 w-24 ${i ? "right-6" : "left-6"}`}
                >
                  <Stamp>
                    <Portrait seed={seed} className="aspect-[4/5] w-full" />
                  </Stamp>
                </motion.div>
              ))}
              <HeartSpin3D
                className="absolute -bottom-6 left-1/2 size-24 -translate-x-1/2"
                fallback={
                  <span className="absolute bottom-4 left-1/2 -translate-x-1/2">
                    <WaxSeal size={52} />
                  </span>
                }
              />
            </div>
            <div className="space-y-2 pt-2">
              <p className="font-display text-3xl">No letters <span className="italic">yet</span></p>
              <p className="mx-auto max-w-sm text-muted">When you and the person you wrote to both say yes, your correspondence starts here.</p>
            </div>
            <Link to="/room" className="btn-primary">
              Take a seat tonight <ArrowRight className="size-4" />
            </Link>
          </div>
        )}

        {fresh.length > 0 && (
          <section className="space-y-4">
            <h2 className="eyebrow">
              Freshly sealed · {fresh.length}
            </h2>
            <div className="no-scrollbar -mx-5 flex gap-4 overflow-x-auto px-5 pb-2 pt-2 sm:mx-0 sm:px-0">
              {fresh.map((m, i) => (
                <motion.div
                  key={m.id}
                  className="w-36 shrink-0"
                  initial={{ opacity: 0, y: 40, rotate: i % 2 ? 8 : -8, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, damping: 16, delay: 0.1 + i * 0.08 }}
                  whileHover={{ y: -6, rotate: i % 2 ? 2 : -2 }}
                  whileTap={{ scale: 0.96 }}
                >
                <Link to={`/chat/${m.id}`} className="group block">
                  <div className="relative">
                    <Stamp className="w-full">
                      {m.partner.photos[0] ? (
                        <img src={m.partner.photos[0]} alt="" className="aspect-[3/4] w-full object-cover" />
                      ) : (
                        <div className="aspect-[3/4] bg-tint" />
                      )}
                    </Stamp>
                    <span className="absolute -bottom-3 -right-3">
                      <WaxSeal size={38} />
                    </span>
                  </div>
                  <p className="hand mt-3 truncate text-center text-2xl leading-none">
                    {m.partner.firstName}
                    {m.partner.age != null && <span className="text-muted">, {m.partner.age}</span>}
                  </p>
                  <p className="mt-1 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-accent">Write first →</p>
                </Link>
                </motion.div>
              ))}
            </div>
          </section>
        )}

        {talking.length > 0 && (
          <section className="space-y-4">
            <h2 className="eyebrow">In correspondence</h2>
            <Stagger as="ul" className="space-y-2.5" gap={0.06}>
              {talking.map((m) => {
                const name = m.partner.firstName ?? "Someone";
                const theirs = m.lastMessage!.senderId === m.partner.id;
                return (
                  <StaggerItem as="li" key={m.id}>
                    <Link to={`/chat/${m.id}`} className="card group relative flex items-center gap-4 overflow-hidden px-4 py-3.5 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]">
                      {/* the envelope's flap line */}
                      <svg aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-6 w-full text-line" viewBox="0 0 100 10" preserveAspectRatio="none">
                        <path d="M0 0 L50 10 L100 0" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                      </svg>
                      <Avatar name={name} src={m.partner.photos[0]} size="size-14" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="hand truncate pr-1.5 text-2xl leading-tight">
                            {name}
                            {m.partner.age != null && <span className="text-muted">, {m.partner.age}</span>}
                          </p>
                          <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">{shortTime(m.lastMessage!.createdAt)}</span>
                        </div>
                        <p className={`truncate font-display text-[15px] ${theirs ? "text-ink" : "italic text-muted"}`}>
                          {theirs ? "" : "You: "}
                          {m.lastMessage!.body}
                        </p>
                      </div>
                      {theirs && (
                        <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-like" aria-label="Your turn to reply">
                          Your turn
                        </span>
                      )}
                    </Link>
                  </StaggerItem>
                );
              })}
            </Stagger>
          </section>
        )}
      </main>
    </div>
  );
}
