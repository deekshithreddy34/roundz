import { useState } from "react";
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

export function ProfileForm() {
  const { me, refresh } = useAuth();
  const [firstName, setFirstName] = useState(me?.firstName ?? "");
  const [gender, setGender] = useState<Gender | null>(me?.gender ?? null);
  const [interestedIn, setInterestedIn] = useState<InterestedIn | null>(me?.interestedIn ?? null);
  const [bio, setBio] = useState(me?.bio ?? "");
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api("/me/profile", { method: "PUT", body: { firstName, gender, interestedIn, bio, confirmAdult: adult } });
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
      <Choice name="gender" legend="I am a" options={genders} value={gender} onChange={setGender} />
      <Choice name="interestedIn" legend="I'd like to meet" options={interests} value={interestedIn} onChange={setInterestedIn} />
      <div>
        <label htmlFor="bio" className="mb-2.5 flex items-baseline justify-between text-sm font-bold">
          A few lines about you <span className="font-normal text-muted">{bio.length}/300 · optional</span>
        </label>
        <textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} className="field resize-none" placeholder="What you love doing, what you're into lately…" />
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[4px] border-[1.5px] border-line px-4 py-3.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
        <span>
          <span className="block font-bold">I'm 18 or older</span>
          <span className="text-muted">Required to join</span>
        </span>
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-accent after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
      </label>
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
