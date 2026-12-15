import { ageBandLabel, fitsAgeBand, sessionFor } from "@/lib/ages";
import { birthDateFieldProblem, cleanUsernameInput, joinBirthDate, normalizeUsername, splitBirthDate } from "@/lib/identity";
import { fitWithin } from "@/lib/image";
import { mmss, shortTime } from "@/lib/format";
import { nextSession } from "./helpers";

const today = new Date(Date.UTC(2026, 11, 15));

describe("date of birth (same rules and words as the server)", () => {
  it("accepts someone who turned 18 today", () => {
    expect(birthDateFieldProblem("2008-12-15", today)).toBeNull();
  });
  it("refuses someone a day short of 18", () => {
    expect(birthDateFieldProblem("2008-12-16", today)).toBe("You must be 18 or older to join");
  });
  it("refuses a date in the future", () => {
    expect(birthDateFieldProblem("2030-01-01", today)).toBe("Date of birth can't be in the future");
  });
  it("refuses a date that doesn't exist", () => {
    expect(birthDateFieldProblem("2001-02-30", today)).toBe("Enter a real date of birth");
  });
  it("refuses an age over 100", () => {
    expect(birthDateFieldProblem("1900-01-01", today)).toBe("Check your date of birth");
  });
  it("says nothing while the fields are empty", () => {
    expect(birthDateFieldProblem("", today)).toBeNull();
  });
  it("joins and splits the three fields", () => {
    expect(joinBirthDate("9", "4", "2001")).toBe("2001-04-09");
    expect(joinBirthDate("9", "4", "201")).toBe("");
    expect(splitBirthDate("2001-04-09")).toEqual({ day: "09", month: "04", year: "2001" });
  });
});

describe("usernames", () => {
  it("normalises like the server", () => {
    expect(normalizeUsername(" @Uppi__ ")).toBe("uppi__");
  });
  it("keeps no spaces or leading @ while typing", () => {
    expect(cleanUsernameInput("@@ab c")).toBe("abc");
  });
});

describe("age bands", () => {
  it("labels bands like the server", () => {
    expect(ageBandLabel({ minAge: 18, maxAge: 25 })).toBe("Ages 18–25");
    expect(ageBandLabel({ minAge: 30, maxAge: null })).toBe("Ages 30+");
    expect(ageBandLabel({ minAge: null, maxAge: null })).toBeNull();
    expect(fitsAgeBand(26, { minAge: 18, maxAge: 25 })).toBe(false);
  });
  it("picks the first upcoming session that fits the member's age", () => {
    const n = nextSession();
    const young = { ...n.session!, id: "young", minAge: 18, maxAge: 25 };
    const older = { ...n.session!, id: "older", minAge: 26, maxAge: null };
    const next = { ...n, upcoming: [young, older] };
    expect(sessionFor(next, 30)?.id).toBe("older");
    expect(sessionFor(next, 20)?.id).toBe("young");
    expect(sessionFor(next, null)?.id).toBe("young");
  });
});

describe("photo shrinking", () => {
  it("shrinks the long side to 1600 px", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600 });
    expect(fitWithin(3000, 4000)).toEqual({ height: 1600 });
    expect(fitWithin(1200, 900)).toBeNull();
  });
});

describe("formatting", () => {
  it("formats timers", () => {
    expect(mmss(61_000)).toBe("1:01");
    expect(mmss(-5)).toBe("0:00");
  });
  it("formats message times", () => {
    const now = Date.now();
    expect(shortTime(new Date(now - 20_000).toISOString(), now)).toBe("now");
    expect(shortTime(new Date(now - 5 * 60_000).toISOString(), now)).toBe("5m");
    expect(shortTime(new Date(now - 3 * 3600_000).toISOString(), now)).toBe("3h");
    expect(shortTime(new Date(now - 30 * 3600_000).toISOString(), now)).toBe("Yesterday");
  });
});
