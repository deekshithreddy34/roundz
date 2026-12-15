import { useEffect, useRef, useState } from "react";
import { View, type TextInputInstance } from "react-native";
import { api, type Gender, type InterestedIn, type UsernameCheck } from "@/api";
import { useAuth } from "@/auth/AuthProvider";
import { birthDateFieldProblem, cleanUsernameInput, joinBirthDate, normalizeUsername, splitBirthDate } from "@/lib/identity";
import { useColors } from "@/theme/ThemeProvider";
import { ArrowRight } from "../Icons";
import { Body, Button, Choice, ErrorText, Field, Label } from "../ui";

export const genders: [Gender, string][] = [
  ["WOMAN", "Woman"],
  ["MAN", "Man"],
  ["NON_BINARY", "Non-binary"],
];
export const interests: [InterestedIn, string][] = [
  ["WOMEN", "Women"],
  ["MEN", "Men"],
  ["EVERYONE", "Everyone"],
];

export type NameCheck = { state: "idle" | "checking" | "ok" } | { state: "bad"; error: string };

/** Asks the server whether a username is free, 400 ms after typing stops (website: useUsernameCheck). */
export function useUsernameCheck(name: string, current: string | null): NameCheck {
  const [check, setCheck] = useState<NameCheck>({ state: "idle" });
  useEffect(() => {
    const clean = normalizeUsername(name);
    if (!clean || clean === current) {
      setCheck({ state: "idle" });
      return;
    }
    setCheck({ state: "checking" });
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await api<UsernameCheck>(`/me/username-check?name=${encodeURIComponent(clean)}`);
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

/** About you: first name, @username, date of birth (18+), gender, who they'd like to meet, bio (website: ProfileForm). */
export function ProfileForm() {
  const c = useColors();
  const { me, refresh } = useAuth();
  const [firstName, setFirstName] = useState(me?.firstName ?? "");
  const [username, setUsername] = useState(me?.username ?? "");
  const initialDob = splitBirthDate(me?.birthDate);
  const [day, setDay] = useState(initialDob.day);
  const [month, setMonth] = useState(initialDob.month);
  const [year, setYear] = useState(initialDob.year);
  const [gender, setGender] = useState<Gender | null>(me?.gender ?? null);
  const [interestedIn, setInterestedIn] = useState<InterestedIn | null>(me?.interestedIn ?? null);
  const [bio, setBio] = useState(me?.bio ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameCheck = useUsernameCheck(username, me?.username ?? null);
  const monthRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);

  const birthDate = joinBirthDate(day, month, year);
  const dobProblem = birthDateFieldProblem(birthDate);

  async function submit() {
    setError(null);
    if (dobProblem) {
      setError(dobProblem);
      return;
    }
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

  const digits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

  return (
    <View style={{ gap: 22 }}>
      <View>
        <Label>First name</Label>
        <Field accessibilityLabel="First name" value={firstName} onChangeText={setFirstName} maxLength={40} autoComplete="given-name" placeholder="What should people call you?" />
      </View>

      <View>
        <Label>Username</Label>
        <Field
          accessibilityLabel="Username"
          prefix="@"
          value={username}
          onChangeText={(v) => setUsername(cleanUsernameInput(v))}
          maxLength={31}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          placeholder="yourname"
        />
        <Body testID="username-help" accessibilityRole="summary" size={12} color={nameCheck.state === "bad" ? c.like : c.muted} style={{ marginTop: 6 }}>
          {nameCheck.state === "checking" && "Checking…"}
          {nameCheck.state === "ok" && "Available"}
          {nameCheck.state === "bad" && nameCheck.error}
          {nameCheck.state === "idle" && "Letters, numbers, full stops and underscores. Only you will have it."}
        </Body>
      </View>

      <View>
        <Label>Date of birth</Label>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Field
            accessibilityLabel="Day of birth"
            value={day}
            onChangeText={(v) => {
              const d = digits(v, 2);
              setDay(d);
              if (d.length === 2) monthRef.current?.focus();
            }}
            keyboardType="number-pad"
            placeholder="DD"
            maxLength={2}
            style={{ flex: 1, textAlign: "center" }}
          />
          <Field
            ref={monthRef}
            accessibilityLabel="Month of birth"
            value={month}
            onChangeText={(v) => {
              const m = digits(v, 2);
              setMonth(m);
              if (m.length === 2) yearRef.current?.focus();
            }}
            keyboardType="number-pad"
            placeholder="MM"
            maxLength={2}
            style={{ flex: 1, textAlign: "center" }}
          />
          <Field
            ref={yearRef}
            accessibilityLabel="Year of birth"
            value={year}
            onChangeText={(v) => setYear(digits(v, 4))}
            keyboardType="number-pad"
            placeholder="YYYY"
            maxLength={4}
            style={{ flex: 1.6, textAlign: "center" }}
          />
        </View>
        <Body testID="dob-help" size={12} color={dobProblem ? c.like : c.muted} style={{ marginTop: 6 }}>
          {dobProblem ?? "You must be 18 or older. Others see your age, not your birthday."}
        </Body>
      </View>

      <Choice legend="I am a" options={genders} value={gender} onChange={setGender} />
      <Choice legend="I'd like to meet" options={interests} value={interestedIn} onChange={setInterestedIn} />

      <View>
        <Label right={<Body size={13} muted>{`${bio.length}/300 · optional`}</Body>}>A few lines about you</Label>
        <Field
          accessibilityLabel="A few lines about you"
          value={bio}
          onChangeText={setBio}
          maxLength={300}
          multiline
          numberOfLines={3}
          style={{ minHeight: 88 }}
          placeholder="What you love doing, what you're into lately…"
        />
      </View>

      {error && <ErrorText>{error}</ErrorText>}
      <Button title="Continue" busy={saving} busyTitle="Saving…" onPress={submit} iconRight={!saving ? <ArrowRight size={16} color={c.accentText} /> : undefined} />
    </View>
  );
}
