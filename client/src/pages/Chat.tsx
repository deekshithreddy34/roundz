import { useEffect, useRef, useState } from "react";
import { usePageMeta } from "../usePageMeta";
import { Link, useNavigate, useParams } from "react-router";
import { SafetyButton } from "../components/SafetyDialog";
import { api } from "../api";
import { serverNow } from "../clock";
import { useAuth } from "../auth";
import { Avatar } from "../components/Avatar";
import { ArrowLeft, Send } from "../components/Icons";
import { Stamp, WaxSeal } from "../components/Stationery";
import { getSocket, send } from "../socket";
import { AnimatePresence, motion } from "motion/react";

type Message = { id: string; matchId: string; senderId: string; body: string; createdAt: string };
type Partner = { id: string; firstName: string | null; username: string | null; age: number | null; bio: string | null; photos: string[] };

const icebreakers = ["What made you laugh today?", "Best thing you've eaten this week?", "Your letter made me smile.", "Coffee, tea or chaos?"];

const dayLabel = (d: Date) => {
  const today = new Date(serverNow());
  const yesterday = new Date(serverNow() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
};
const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export default function Chat() {
  usePageMeta("chat");
  const { id } = useParams();
  const { me } = useAuth();
  const [partner, setPartner] = useState<Partner | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const loadedCount = useRef(0);
  const [launches, setLaunches] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    api<{ partner: Partner; messages: Message[] }>(`/matches/${id}/messages`)
      .then((d) => {
        setPartner(d.partner);
        loadedCount.current = d.messages.length;
        setMessages(d.messages);
      })
      .catch((e) => setError(e.message));

    const s = getSocket();
    const onMessage = (m: Message) => {
      if (m.matchId === id) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
    };
    // If either person blocks, the chat closes.
    const onChanged = () =>
      api(`/matches/${id}/messages`).catch(() => navigate("/matches", { replace: true }));
    s.on("chat:message", onMessage);
    s.on("matches:changed", onChanged);
    return () => {
      s.off("chat:message", onMessage);
      s.off("matches:changed", onChanged);
    };
  }, [id]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    setLaunches((n) => n + 1);
    const res = await send("chat:send", { matchId: id, body });
    if (!res.ok) {
      setError(res.error ?? "Couldn't send");
      setText(body);
    }
  }

  const name = partner?.firstName ?? "…";

  return (
    <div className="page-glow flex h-dvh flex-col">
      <header className="glass z-10 border-x-0 border-t-0 border-b border-line">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-3 py-2.5">
          <Link to="/matches" className="grid size-10 place-items-center rounded-[4px] hover:bg-tint" aria-label="Back to letters">
            <ArrowLeft />
          </Link>
          {partner && <Avatar name={name} src={partner.photos[0]} size="size-11" />}
          <div className="leading-tight">
            <p className="hand text-3xl leading-none">
              {name}
              {partner?.age != null && <span className="text-2xl text-muted">, {partner.age}</span>}
            </p>
            {partner?.username && <p className="font-mono text-[11px] text-muted">@{partner.username}</p>}
            <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              <span className="size-2 rounded-full bg-like" /> Sealed in a round
            </p>
          </div>
          {partner && (
            <div className="ml-auto">
              <SafetyButton userId={partner.id} name={name} matchId={id} onDone={() => navigate("/matches", { replace: true })} />
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto max-w-2xl px-4 py-6">
          {partner && messages.length === 0 && !error && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5 py-10 text-center">
              <div className="relative mx-auto h-44 w-60" aria-hidden>
                {[me?.photos[0]?.url, partner.photos[0]].map((src, i) => (
                  <motion.div
                    key={i}
                    initial={{ x: i === 0 ? -120 : 120, rotate: i === 0 ? -30 : 30, opacity: 0 }}
                    animate={{ x: 0, rotate: i === 0 ? -8 : 8, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 160, damping: 13, delay: 0.1 }}
                    className={`absolute top-0 w-32 ${i === 0 ? "left-2" : "right-2"}`}
                  >
                    <Stamp>{src ? <img src={src} alt="" className="aspect-[4/5] w-full object-cover" /> : <span className="block aspect-[4/5] bg-tint" />}</Stamp>
                  </motion.div>
                ))}
                <span className="absolute -bottom-2 left-1/2 -ml-7">
                  <WaxSeal size={56} press />
                </span>
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-3xl">
                  Dear <span className="italic">{name}</span>,
                </p>
                <p className="mx-auto max-w-xs text-sm text-muted">You both said yes. Write the first line. Share your number or socials only when you want to.</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {icebreakers.map((t, i) => (
                  <motion.button
                    key={t}
                    initial={{ opacity: 0, y: 12, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.6 + i * 0.07 }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      setText(t);
                      input.current?.focus();
                    }}
                    className="chip py-2 text-ink transition hover:border-accent/40 hover:text-accent"
                  >
                    {t}
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {messages.map((m, i) => {
            const mine = m.senderId === me?.id;
            const at = new Date(m.createdAt);
            const prev = messages[i - 1];
            const nextMsg = messages[i + 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== at.toDateString();
            const lastInGroup = !nextMsg || nextMsg.senderId !== m.senderId || new Date(nextMsg.createdAt).getTime() - at.getTime() > 5 * 60_000;
            return (
              <div key={m.id}>
                {newDay && (
                  <p className="my-5 text-center">
                    <span className="eyebrow justify-center">{dayLabel(at)}</span>
                  </p>
                )}
                <motion.div
                  initial={{ opacity: 0, y: 16, x: mine ? 24 : -24, scale: 0.85 }}
                  animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 380, damping: 26, delay: i < loadedCount.current ? Math.max(0, i - loadedCount.current + 8) * 0.04 : 0 }}
                  style={{ transformOrigin: mine ? "100% 100%" : "0% 100%" }}
                  className={`flex ${mine ? "justify-end" : "justify-start"} ${lastInGroup ? "mb-3" : "mb-1"}`}
                >
                  <div className={`max-w-[78%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                    <p
                      className={`whitespace-pre-wrap break-words px-4 py-2.5 leading-relaxed ${
                        mine
                          ? `rounded-[4px] bg-accent text-accent-ink shadow-[0_2px_0_rgb(0_0_0/0.15)] ${lastInGroup ? "-rotate-[0.4deg]" : ""}`
                          : `card rounded-[4px] font-display text-[1.07rem] ${lastInGroup ? "rotate-[0.4deg]" : ""}`
                      }`}
                    >
                      {m.body}
                    </p>
                    {lastInGroup && <span className="mt-1 px-1 font-mono text-[10px] text-muted">{clock(at)}</span>}
                  </div>
                </motion.div>
              </div>
            );
          })}
          <div ref={bottom} />
        </div>
      </div>

      <div className="glass border-x-0 border-b-0 border-t border-line">
        {error && (
          <p role="alert" className="mx-auto max-w-2xl px-4 pt-2 text-sm text-like">
            {error}
          </p>
        )}
        <form onSubmit={submit} className="mx-auto flex max-w-2xl items-center gap-2 p-3">
          <label htmlFor="msg" className="sr-only">
            Message
          </label>
          <input
            ref={input}
            id="msg"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            autoComplete="off"
            placeholder={`Write to ${name}…`}
            className="field min-w-0 flex-1 bg-transparent px-1 font-display text-lg"
          />
          <motion.button
            disabled={!text.trim()}
            aria-label="Send"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            animate={{ scale: text.trim() ? 1 : 0.92 }}
            className="btn-primary relative size-12 shrink-0 overflow-hidden p-0 disabled:opacity-40"
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={launches}
                initial={{ x: -22, y: 22, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                exit={{ x: 26, y: -26, opacity: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 24 }}
                className="grid place-items-center"
              >
                <Send className="size-5" />
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </form>
      </div>
    </div>
  );
}
