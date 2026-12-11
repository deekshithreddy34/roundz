import { useCallback, useEffect, useState } from "react";
import { usePageMeta } from "../usePageMeta";
import { ageBandLabel } from "../ages";
import { Link } from "react-router";
import { api, placeLead, type Gender, type InterestedIn, type Photo, type Status, type Theme } from "../api";
import { useAuth } from "../auth";
import { NavBar } from "../components/NavBar";
import { SignIn } from "../components/SignIn";
import { CountUp, Stagger, StaggerItem } from "../components/motion";
import { AnimatePresence, motion } from "motion/react";
import { Reports } from "./AdminReports";

type Member = {
  id: string;
  email: string;
  firstName: string;
  username: string | null;
  age: number | null;
  bio: string | null;
  placeKind: "COLLEGE" | "WORK" | "HANGOUT" | null;
  placeName: string | null;
  gender: Gender;
  interestedIn: InterestedIn;
  status: Status;
  reviewNote: string | null;
  createdAt: string;
  photos: Photo[];
};
type Stats = Record<"signedUp" | "approved" | "pending", Record<Gender, number>>;
type SessionRow = { id: string; themeId: string; startsAt: string; endsAt: string; theme: { name: string }; rounds: number; status: "UPCOMING" | "LIVE" | "ENDED"; minAge: number | null; maxAge: number | null };

const genderLabel: Record<Gender, string> = { MAN: "Man", WOMAN: "Woman", NON_BINARY: "Non-binary" };
const genderPlural: Record<Gender, string> = { MAN: "Men", WOMAN: "Women", NON_BINARY: "Non-binary" };
const interestLabel: Record<InterestedIn, string> = { MEN: "men", WOMEN: "women", EVERYONE: "everyone" };
const statusLabel: Record<Status, string> = {
  PENDING: "To review",
  CHANGES_REQUESTED: "Waiting on photos",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

const chip = (active: boolean) =>
  `rounded-full px-4 py-1.5 text-sm font-semibold transition ${active ? "bg-surface text-ink shadow-[var(--shadow-soft)]" : "text-muted hover:text-ink"}`;

/* Fixed colour per gender (validated categorical palette), never re-ordered. Values are always labelled in text. */
const GENDERS: Gender[] = ["WOMAN", "MAN", "NON_BINARY"];
const genderColor: Record<Gender, string> = { WOMAN: "#257de0", MAN: "#f47230", NON_BINARY: "#00b894" };

function Kpi({ label, value, note, tone }: { label: string; value: number; note: string; tone: string }) {
  return (
    <StaggerItem className="card p-5" whileHover={{ y: -4 }}>
      <div className="flex items-center gap-2 text-sm font-semibold text-muted">
        <span className={`size-2.5 rounded-full ${tone}`} /> {label}
      </div>
      <p className="mt-2 font-display text-5xl tracking-tight tabular-nums">
        <CountUp to={value} duration={1.2} />
      </p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </StaggerItem>
  );
}

/** Headline numbers, the approved gender split, and where each group sits in review. */
function Dashboard({ stats }: { stats: Stats }) {
  const sum = (r: Record<Gender, number>) => GENDERS.reduce((n, g) => n + r[g], 0);
  const approved = sum(stats.approved);
  const pending = sum(stats.pending);
  const signedUp = sum(stats.signedUp);
  const max = Math.max(1, ...GENDERS.map((g) => stats.signedUp[g]));
  const w = stats.approved.WOMAN;
  const m = stats.approved.MAN;
  const balance =
    w + m === 0 ? "No approved members yet." : Math.abs(w - m) <= Math.max(2, (w + m) * 0.15) ? "Women and men are roughly even. Good." : w > m ? `${w - m} more women than men approved. Approve more men.` : `${m - w} more men than women approved. Approve more women.`;

  return (
    <div className="space-y-5">
      <Stagger className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Signed up" value={signedUp} note="Finished the profile step" tone="bg-line" />
        <Kpi label="Pending" value={pending} note="Includes people still adding photos" tone="bg-accent" />
        <Kpi label="Approved" value={approved} note={signedUp ? `${Math.round((approved / signedUp) * 100)}% of sign-ups` : "—"} tone="bg-grad" />
      </Stagger>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Approved split: one 100% bar, every segment labelled */}
        <section className="card space-y-4 p-6">
          <div>
            <h2 className="font-bold">Approved members by gender</h2>
            <p className="text-sm text-muted">{balance}</p>
          </div>
          <div className="flex h-10 gap-[2px] overflow-hidden rounded-xl bg-tint">
            {approved > 0 &&
              GENDERS.filter((g) => stats.approved[g] > 0).map((g, i) => (
                <motion.div
                  key={g}
                  initial={{ width: 0 }}
                  animate={{ width: `${(stats.approved[g] / approved) * 100}%` }}
                  transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1], delay: 0.2 + i * 0.12 }}
                  title={`${genderPlural[g]}: ${stats.approved[g]} (${Math.round((stats.approved[g] / approved) * 100)}%)`}
                  className="h-full first:rounded-l-xl last:rounded-r-xl"
                  style={{ background: genderColor[g] }}
                />
              ))}
          </div>
          <ul className="grid grid-cols-3 gap-2 text-sm">
            {GENDERS.map((g) => (
              <li key={g}>
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="size-2.5 rounded-full" style={{ background: genderColor[g] }} /> {genderPlural[g]}
                </span>
                <span className="font-display text-2xl">{stats.approved[g]}</span>
                <span className="ml-1 text-xs text-muted">{approved ? `${Math.round((stats.approved[g] / approved) * 100)}%` : ""}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Review funnel per gender, on one shared scale */}
        <section className="card space-y-4 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold">Where people are</h2>
            <div className="flex gap-3 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-ink" /> Approved</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-ink/35" /> Waiting</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-line" /> Other</span>
            </div>
          </div>
          <ul className="space-y-3.5">
            {GENDERS.map((g, gi) => {
              const a = stats.approved[g];
              const p = stats.pending[g];
              const o = Math.max(0, stats.signedUp[g] - a - p);
              return (
                <li key={g} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 text-sm">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <span className="size-2.5 rounded-full" style={{ background: genderColor[g] }} /> {genderPlural[g]}
                  </span>
                  <motion.div
                    className="flex h-3.5 gap-[2px] overflow-hidden"
                    initial={{ width: 0 }}
                    animate={{ width: `${(stats.signedUp[g] / max) * 100}%` }}
                    transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1], delay: 0.35 + gi * 0.12 }}
                  >
                    {a > 0 && <span title={`Approved: ${a}`} className="h-full rounded-l bg-ink first:rounded-l last:rounded-r" style={{ flex: a }} />}
                    {p > 0 && <span title={`Waiting: ${p}`} className="h-full bg-ink/35 first:rounded-l last:rounded-r" style={{ flex: p }} />}
                    {o > 0 && <span title={`Other (asked for photos or rejected): ${o}`} className="h-full bg-line first:rounded-l last:rounded-r" style={{ flex: o }} />}
                  </motion.div>
                  <span className="text-right tabular-nums text-muted">{stats.signedUp[g]}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">Bar length = everyone who signed up. Hover a segment for its count.</p>
        </section>
      </div>
    </div>
  );
}

/* ---------------- Members ---------------- */

function MemberCard({ m, onDone }: { m: Member; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("Please upload 3 clear, recent photos of just you, with your face visible.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  async function set(status: Status, withNote?: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/members/${m.id}`, { method: "PATCH", body: { status, note: withNote } });
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <article className="card space-y-4 p-3 pb-4 transition hover:shadow-[var(--shadow-lift)]">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) =>
          m.photos[i] ? (
            <button key={m.photos[i]!.id} onClick={() => setZoom(m.photos[i]!.url)} className="overflow-hidden rounded-2xl" aria-label={`Enlarge photo ${i + 1}`}>
              <img src={m.photos[i]!.url} alt="" className="aspect-[4/5] w-full object-cover transition hover:scale-105" />
            </button>
          ) : (
            <div key={i} className="grid aspect-[4/5] place-items-center rounded-soft border-2 border-dashed border-line text-xs text-muted">
              Missing
            </div>
          ),
        )}
      </div>
      <div className="flex items-start justify-between gap-3 px-2">
        <div>
          <p className="font-display text-2xl">
            {m.firstName}
            {m.age != null && <span className="text-muted">, {m.age}</span>}
          </p>
          {m.username && <p className="font-mono text-xs text-muted">@{m.username}</p>}
          <p className="text-sm text-muted">
            {genderLabel[m.gender]} · wants to meet {interestLabel[m.interestedIn]}
          </p>
          <p className="truncate text-xs text-muted">{m.email}</p>
          {m.placeName && m.placeKind && <p className="mt-1 text-sm"><span className="text-muted">{placeLead[m.placeKind]}</span> {m.placeName}</p>}
          {m.bio && <p className="mt-2 whitespace-pre-line text-sm">{m.bio}</p>}
        </div>
        <span className="shrink-0 text-xs text-muted">{new Date(m.createdAt).toLocaleDateString()}</span>
      </div>
      {m.status === "CHANGES_REQUESTED" && m.reviewNote && <p className="rounded-soft bg-tint p-3 text-xs">Asked: {m.reviewNote}</p>}

      {asking ? (
        <div className="space-y-2">
          <label className="block text-xs font-semibold" htmlFor={`note-${m.id}`}>
            Note to {m.firstName}
          </label>
          <textarea id={`note-${m.id}`} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={300} className="field text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setAsking(false)} className="btn-ghost py-2 text-sm">
              Cancel
            </button>
            <button onClick={() => set("CHANGES_REQUESTED", note)} disabled={busy} className="btn-primary py-2 text-sm">
              Send
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {m.status !== "APPROVED" && (
              <button onClick={() => set("APPROVED")} disabled={busy || m.photos.length < 3} className="btn-primary whitespace-nowrap px-3 py-2.5 text-sm">
                Approve
              </button>
            )}
            {m.status !== "CHANGES_REQUESTED" && (
              <button onClick={() => setAsking(true)} disabled={busy} className="btn-ghost whitespace-nowrap px-3 py-2.5 text-sm">
                Better photos
              </button>
            )}
          </div>
          {m.status !== "REJECTED" && (
            <button onClick={() => set("REJECTED")} disabled={busy} className="w-full py-1 text-xs text-muted underline hover:text-ink">
              Reject request
            </button>
          )}
        </div>
      )}
      {error && <p className="text-sm text-accent">{error}</p>}

      {zoom && (
        <button onClick={() => setZoom(null)} className="fixed inset-0 z-30 grid place-items-center bg-black/60 p-6" aria-label="Close photo">
          <img src={zoom} alt="" className="max-h-full max-w-full rounded-theme shadow-2xl" />
        </button>
      )}
    </article>
  );
}

function Members() {
  const [filter, setFilter] = useState<Status>("PENDING");
  const [members, setMembers] = useState<Member[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [m, s] = await Promise.all([api<Member[]>(`/admin/members?status=${filter}`), api<Stats>("/admin/stats")]);
      setMembers(m);
      setStats(s);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-8">
      {stats && <Dashboard stats={stats} />}

      <div className="flex w-fit flex-wrap gap-1 rounded-full bg-tint p-1" role="tablist">
        {(Object.keys(statusLabel) as Status[]).map((s) => (
          <button key={s} role="tab" aria-selected={filter === s} onClick={() => setFilter(s)} className={chip(filter === s)}>
            {statusLabel[s]}
          </button>
        ))}
      </div>

      {error && <p className="text-accent">{error}</p>}
      {members?.length === 0 && <p className="card p-10 text-center text-muted">Nobody here right now.</p>}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {members?.map((m) => <MemberCard key={m.id} m={m} onDone={load} />)}
      </div>
    </div>
  );
}

/* ---------------- Themes ---------------- */

const themeTemplate = {
  name: "New theme",
  tokens: {
    bg: "#f4f8fb", surface: "#ffffff", text: "#1d2733", muted: "#6b7a89",
    accent: "#3b82c4", accentText: "#ffffff", like: "#3b82c4", pass: "#9aa8b5",
    radius: "24px", fontDisplay: "Fraunces", fontBody: "Plus Jakarta Sans",
  },
  art: {},
  copy: { tagline: "Write this week's line here." },
};

function Themes({ themes, reload }: { themes: Theme[]; reload: () => void }) {
  const [json, setJson] = useState(JSON.stringify(themeTemplate, null, 2));
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/admin/themes", { method: "POST", body: JSON.parse(json) });
      reload();
    } catch (err) {
      setError(err instanceof SyntaxError ? "That isn't valid JSON" : (err as Error).message);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        {themes.map((t) => (
          <div key={t.id} className="card flex items-center gap-4 p-4">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl ring-1 ring-line" style={{ background: t.tokens.bg, color: t.tokens.text }}>
              <span className="text-2xl" style={{ fontFamily: `"${t.tokens.fontDisplay}", Georgia, serif` }}>
                Aa
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t.name}</p>
              <p className="truncate text-xs text-muted">
                {t.tokens.fontDisplay} / {t.tokens.fontBody}
              </p>
              <div className="mt-2 flex gap-1">
                {(["accent", "like", "text", "bg"] as const).map((k) => (
                  <span key={k} title={k} className="size-4 rounded-full ring-1 ring-line" style={{ background: t.tokens[k] }} />
                ))}
              </div>
            </div>
            <Link to={`/theme-preview/${t.id}`} target="_blank" className="btn-ghost px-4 py-2 text-sm">
              Preview
            </Link>
          </div>
        ))}
      </div>
      <form onSubmit={create} className="card space-y-3 p-6">
        <h3 className="font-display text-2xl">New theme</h3>
        <p className="text-sm text-muted">Keep it light and warm: a soft background, white cards, one accent colour. Fonts are Google Fonts names.</p>
        <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={18} spellCheck={false} className="field font-mono text-xs" aria-label="Theme JSON" />
        {error && <p className="text-sm text-accent">{error}</p>}
        <button className="btn-primary">Save theme</button>
      </form>
    </div>
  );
}

/* ---------------- Sessions ---------------- */

/** A Date as the value a datetime-local input expects, in the admin's own time zone. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const sessionLabel = { UPCOMING: "Upcoming", LIVE: "Live now", ENDED: "Ended" } as const;
const sessionTone = { UPCOMING: "bg-tint text-accent", LIVE: "bg-like text-white", ENDED: "bg-line text-muted" } as const;

function Sessions({ themes }: { themes: Theme[] }) {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [editing, setEditing] = useState<SessionRow | null>(null);
  const [themeId, setThemeId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [repeatWeeks, setRepeatWeeks] = useState(1);
  // Age range: blank means no limit on that side.
  const [minAge, setMinAge] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<SessionRow[]>("/admin/sessions").then(setSessions).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  function startEdit(s: SessionRow) {
    setEditing(s);
    setThemeId(s.themeId);
    setStartsAt(toLocalInput(new Date(s.startsAt)));
    setMinutes(Math.round((new Date(s.endsAt).getTime() - new Date(s.startsAt).getTime()) / 60000));
    setRepeatWeeks(1);
    setMinAge(s.minAge?.toString() ?? "");
    setMaxAge(s.maxAge?.toString() ?? "");
    setError(null);
    setNotice(null);
  }

  function resetForm() {
    setEditing(null);
    setThemeId("");
    setStartsAt("");
    setMinutes(60);
    setRepeatWeeks(1);
    setMinAge("");
    setMaxAge("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const start = editing?.status === "LIVE" ? new Date(editing.startsAt) : new Date(startsAt);
      const end = new Date(start.getTime() + minutes * 60000);
      const ages = { minAge: minAge.trim() ? Number(minAge) : null, maxAge: maxAge.trim() ? Number(maxAge) : null };
      if (editing) {
        await api(`/admin/sessions/${editing.id}`, {
          method: "PATCH",
          body: { themeId, ...(editing.status === "LIVE" ? {} : { startsAt: start.toISOString(), ...ages }), endsAt: end.toISOString() },
        });
        setNotice("Session updated.");
      } else {
        const created = await api<SessionRow[]>("/admin/sessions", {
          method: "POST",
          body: { themeId, startsAt: start.toISOString(), endsAt: end.toISOString(), repeatWeeks, ...ages },
        });
        setNotice(created.length > 1 ? `${created.length} weekly sessions scheduled.` : "Session scheduled.");
      }
      resetForm();
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this session?")) return;
    try {
      await api(`/admin/sessions/${id}`, { method: "DELETE" });
      if (editing?.id === id) resetForm();
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const live = editing?.status === "LIVE";
  const upcoming = sessions.filter((s) => s.status !== "ENDED").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = sessions.filter((s) => s.status === "ENDED");

  const row = (s: SessionRow) => (
    <li key={s.id} className={`flex items-center gap-4 px-5 py-4 ${editing?.id === s.id ? "bg-tint" : ""}`}>
      <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-tint leading-none text-accent">
        <span className="text-[10px] font-bold uppercase">{new Date(s.startsAt).toLocaleDateString(undefined, { month: "short" })}</span>
        <span className="font-display text-2xl">{new Date(s.startsAt).getDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {new Date(s.startsAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${sessionTone[s.status]}`}>{sessionLabel[s.status]}</span>
          <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-bold text-muted">{ageBandLabel(s) ?? "All ages"}</span>
        </p>
        <p className="text-sm text-muted">
          until {new Date(s.endsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · {s.theme.name}
          {s.rounds > 0 && ` · ${s.rounds} round${s.rounds === 1 ? "" : "s"}`}
        </p>
      </div>
      {s.status !== "ENDED" && (
        <button onClick={() => startEdit(s)} className="text-sm text-muted underline hover:text-ink">
          Edit
        </button>
      )}
      {s.rounds === 0 && (
        <button onClick={() => remove(s.id)} className="text-sm text-muted underline hover:text-ink">
          Delete
        </button>
      )}
    </li>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <section className="space-y-2">
          <h3 className="eyebrow">Coming up</h3>
          <ul className="card divide-y divide-line overflow-hidden p-0">
            {upcoming.length === 0 && <li className="px-5 py-10 text-center text-muted">Nothing scheduled. Members see "Next session date coming soon."</li>}
            {upcoming.map(row)}
          </ul>
        </section>
        {past.length > 0 && (
          <section className="space-y-2">
            <h3 className="eyebrow">Past sessions</h3>
            <ul className="card divide-y divide-line overflow-hidden p-0">{past.map(row)}</ul>
          </section>
        )}
      </div>
      <form onSubmit={save} className="card h-fit space-y-4 p-6">
        <h3 className="font-display text-2xl">{editing ? "Edit session" : "Schedule a session"}</h3>
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>Theme</span>
          <select required value={themeId} onChange={(e) => setThemeId(e.target.value)} className="field font-normal">
            <option value="">Choose…</option>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>Starts</span>
          <input
            required
            type="datetime-local"
            value={startsAt}
            min={live ? undefined : toLocalInput(new Date())}
            disabled={live}
            onChange={(e) => setStartsAt(e.target.value)}
            className="field font-normal disabled:opacity-60"
          />
          {live && <span className="block text-xs font-normal text-muted">It's live, so only the length and theme can change.</span>}
        </label>
        <label className="block space-y-1.5 text-sm font-semibold">
          <span>Length (minutes)</span>
          <input type="number" min={10} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="field font-normal" />
        </label>
        <fieldset className="space-y-1.5 text-sm font-semibold" disabled={live}>
          <legend className="mb-1.5">Ages (optional)</legend>
          <div className="flex items-center gap-2">
            <input type="number" min={18} max={100} inputMode="numeric" value={minAge} onChange={(e) => setMinAge(e.target.value)} placeholder="18" aria-label="Youngest age" className="field font-normal disabled:opacity-60" />
            <span className="font-normal text-muted">to</span>
            <input type="number" min={18} max={100} inputMode="numeric" value={maxAge} onChange={(e) => setMaxAge(e.target.value)} placeholder="any" aria-label="Oldest age" className="field font-normal disabled:opacity-60" />
          </div>
          <span className="block text-xs font-normal text-muted">
            {live ? "It's live, so the ages can't change." : "Only members in this range can take a seat. Leave both blank for everyone."}
          </span>
        </fieldset>
        {!editing && (
          <label className="block space-y-1.5 text-sm font-semibold">
            <span>Repeat weekly</span>
            <select value={repeatWeeks} onChange={(e) => setRepeatWeeks(Number(e.target.value))} className="field font-normal">
              <option value={1}>Just this once</option>
              {[2, 4, 6, 8, 12].map((n) => (
                <option key={n} value={n}>
                  Same time for {n} weeks
                </option>
              ))}
            </select>
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-like">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-muted">
            {notice}
          </p>
        )}
        <button disabled={busy} className="btn-primary w-full">
          {editing ? "Save changes" : repeatWeeks > 1 ? `Schedule ${repeatWeeks} sessions` : "Schedule"}
        </button>
        {editing && (
          <button type="button" onClick={resetForm} className="btn-ghost w-full">
            Cancel
          </button>
        )}
      </form>
    </div>
  );
}

/* ---------------- Page ---------------- */

type Tab = "members" | "reports" | "themes" | "sessions";

export default function Admin() {
  usePageMeta("admin");
  const { me, loading } = useAuth();
  const [tab, setTab] = useState<Tab>("members");
  const [themes, setThemes] = useState<Theme[]>([]);
  const [openReports, setOpenReports] = useState(0);
  useEffect(() => {
    if (me?.isAdmin) api<{ open: number }>("/admin/reports/count").then((d) => setOpenReports(d.open)).catch(() => {});
  }, [me, tab]);

  const loadThemes = useCallback(() => {
    api<Theme[]>("/admin/themes").then(setThemes).catch(() => {});
  }, []);
  useEffect(() => {
    if (me?.isAdmin) loadThemes();
  }, [me, loadThemes]);

  if (loading) return null;

  if (!me || !me.isAdmin) {
    return (
      <div className="page-glow min-h-screen">
        <NavBar />
        <div className="card mx-auto mt-10 max-w-sm space-y-4 p-8">
          <h1 className="font-display text-3xl">{me ? "Admins only" : "Admin sign in"}</h1>
          {me ? <p className="text-muted">{me.email} isn't an admin account.</p> : <SignIn />}
        </div>
      </div>
    );
  }

  return (
    <div className="page-glow min-h-screen">
      <NavBar>
        <span className="chip">Admin</span>
      </NavBar>
      <main className="mx-auto max-w-6xl space-y-6 px-5 pb-28 pt-8 sm:px-8 md:pb-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="eyebrow">Admin</p>
            <h1 className="font-display text-5xl tracking-tight">{tab === "members" ? "Members" : tab === "reports" ? "Reports" : tab === "themes" ? "Weekly themes" : "Sessions"}</h1>
          </div>
          <div className="flex gap-1 rounded-full bg-tint p-1" role="tablist" aria-label="Admin sections">
            {(["members", "reports", "themes", "sessions"] as Tab[]).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`${chip(tab === t)} capitalize`}>
                {t}
                {t === "reports" && openReports > 0 && (
                  <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[11px] text-accent-ink" aria-label={`${openReports} to review`}>{openReports}</span>
                )}
              </button>
            ))}
          </div>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {tab === "members" && <Members />}
            {tab === "reports" && <Reports />}
            {tab === "themes" && <Themes themes={themes} reload={loadThemes} />}
            {tab === "sessions" && <Sessions themes={themes} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
