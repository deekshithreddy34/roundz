import { useEffect, useState } from "react";
import { api, type Gender, type InterestedIn } from "../api";
import { useAuth } from "../auth";
import { ArrowRight, Check } from "./Icons";

const genders: [Gender, string][] = [
  ["WOMAN", "Woman"],
  ["MAN", "Man"],
  ["NON_BINARY", "Non-binary"],
];
const interests: [InterestedIn, string][] = [
  ["WOMEN", "Women"],
  ["MEN", "Men"],
  ["EVERYONE", "Everyone"],
];

function Choice<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: [T, string][];
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2.5 text-sm font-bold">{legend}</legend>
      <div className="grid grid-cols-3 gap-2">
        {options.map(([v, label]) => {
          const on = value === v;
          return (
            <label
              key={v}
              className={`relative cursor-pointer rounded-[4px] border-[1.5px] px-2 py-3.5 text-center text-sm font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
                on ? "border-accent bg-tint text-accent" : "border-line bg-surface hover:border-accent/40"
              }`}
            >
              <input type="radio" name={name} value={v} checked={on} onChange={() => onChange(v)} className="sr-only" />
              {on && (
                <span className="bg-grad absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full text-white ring-2 ring-surface">
                  <Check className="size-3" />
                </span>
              )}
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The latest date of birth that is 18 today, as "YYYY-MM-DD" (local calendar). */
function latestAdultBirthDate(today = new Date()) {
  const d = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type NameCheck = { state: "idle" | "checking" } | { state: "ok" } | { state: "bad"; error: string };

/** Asks the server whether a username is free, a moment after typing stops. */
function useUsernameCheck(name: string, current: string | null) {
  const [check, setCheck] = useState<NameCheck>({ state: "idle" });
  useEffect(() => {
    const clean = name.trim().replace(/^@+/, "").toLowerCase();
    if (!clean || clean === current) {
      setCheck({ state: "idle" });
      return;
    }
    setCheck({ state: "checking" });
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; error: string | null }>(`/me/username-check?name=${encodeURIComponent(clean)}`);
        if (live) setCheck(r.available ? { state: "ok" } : { state: "bad", error: r.error ?? "That username is taken" });
      } catch {
        if (live) setCheck({ state: "idle" });
      }
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name, current]);
  return check;
}

export function ProfileForm() {
  const { me, refresh } = useAuth();
  const [firstName, setFirstName] = useState(me?.firstName ?? "");
  const [gender, setGender] = useState<Gender | null>(me?.gender ?? null);
  const [interestedIn, setInterestedIn] = useState<InterestedIn | null>(me?.interestedIn ?? null);
  const [bio, setBio] = useState(me?.bio ?? "");
  const [username, setUsername] = useState(me?.username ?? "");
  const [birthDate, setBirthDate] = useState(me?.birthDate ?? "");
  const nameCheck = useUsernameCheck(username, me?.username ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api("/me/profile", { method: "PUT", body: { firstName, username, birthDate, gender, interestedIn, bio } });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div>
        <label htmlFor="firstName" className="mb-2.5 block text-sm font-bold">
          First name
        </label>
        <input
          id="firstName"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          maxLength={40}
          className="field"
          autoComplete="given-name"
          placeholder="What should people call you?"
        />
      </div>
      <div>
        <label htmlFor="username" className="mb-2.5 block text-sm font-bold">
          Username
        </label>
        <div className="relative">
          <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">@</span>
          <input
            id="username"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s/g, "").replace(/^@+/, ""))}
            maxLength={31}
            className="field pl-8"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="yourname"
            aria-describedby="username-help"
            aria-invalid={nameCheck.state === "bad" || undefined}
          />
        </div>
        <p id="username-help" aria-live="polite" className={`mt-1.5 text-xs ${nameCheck.state === "bad" ? "text-accent" : "text-muted"}`}>
          {nameCheck.state === "checking" && "Checking…"}
          {nameCheck.state === "ok" && "Available"}
          {nameCheck.state === "bad" && nameCheck.error}
          {nameCheck.state === "idle" && "Letters, numbers, full stops and underscores. Only you will have it."}
        </p>
      </div>
      <div>
        <label htmlFor="birthDate" className="mb-2.5 block text-sm font-bold">
          Date of birth
        </label>
        <input
          id="birthDate"
          type="date"
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          max={latestAdultBirthDate()}
          min="1920-01-01"
          className="field"
          autoComplete="bday"
          aria-describedby="birthDate-help"
        />
        <p id="birthDate-help" className="mt-1.5 text-xs text-muted">You must be 18 or older. Others see your age, not your birthday.</p>
      </div>
      <Choice name="gender" legend="I am a" options={genders} value={gender} onChange={setGender} />
      <Choice name="interestedIn" legend="I'd like to meet" options={interests} value={interestedIn} onChange={setInterestedIn} />
      <div>
        <label htmlFor="bio" className="mb-2.5 flex items-baseline justify-between text-sm font-bold">
          A few lines about you <span className="font-normal text-muted">{bio.length}/300 · optional</span>
        </label>
        <textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} className="field resize-none" placeholder="What you love doing, what you're into lately…" />
      </div>
      {error && (
        <p role="alert" className="rounded-soft bg-tint px-4 py-3 text-sm text-accent">
          {error}
        </p>
      )}
      <button disabled={saving} className="btn-primary w-full">
        {saving ? "Saving…" : <>Continue <ArrowRight className="size-4" /></>}
      </button>
    </form>
  );
}
