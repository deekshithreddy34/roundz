import { describe, expect, it } from "vitest";
import { closeness, distanceBand, distanceKm, placeKeyOf } from "../src/nearby.js";
import { isProfileComplete, readCookie, signMediaToken, signSocketToken, signToken, verifyToken } from "../src/auth.js";
import { compatible, type Profile } from "../src/live/engine.js";
import { themeInputSchema, defaultTheme } from "../src/themes.js";
import { allowedOrigins } from "../src/origins.js";
import { checkEnv } from "../src/env.js";

const BLR = { lat: 12.9716, lng: 77.5946 };
const at = (lat: number, lng: number, placeKey: string | null = null) => ({ lat, lng, placeKey });

describe("distance and closeness", () => {
  it("measures distance between two points", () => {
    expect(distanceKm(BLR, BLR)).toBe(0);
    // Bengaluru to Delhi is about 1,740 km
    expect(distanceKm(BLR, { lat: 28.6139, lng: 77.209 })).toBeGreaterThan(1700);
    expect(distanceKm(BLR, { lat: 28.6139, lng: 77.209 })).toBeLessThan(1780);
  });

  it("ranks the same place first, then by distance, then anyone", () => {
    expect(closeness(at(0, 0, "x college"), at(50, 50, "x college"))).toBe(0);
    expect(closeness(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.03))).toBe(1); // ~3 km
    expect(closeness(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.1))).toBe(2); // ~11 km
    expect(closeness(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.3))).toBe(3); // ~33 km
    expect(closeness(at(BLR.lat, BLR.lng), at(28.6, 77.2))).toBe(4);
  });

  it("treats a missing location as 'anyone'", () => {
    expect(closeness({ lat: null, lng: null, placeKey: null }, at(1, 1))).toBe(4);
    expect(closeness({ lat: null, lng: null, placeKey: "a" }, { lat: null, lng: null, placeKey: "b" })).toBe(4);
  });

  it("shows partners only a rough distance band", () => {
    expect(distanceBand(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.01))).toBe("Under 2 km away");
    expect(distanceBand(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.03))).toBe("Under 5 km away");
    expect(distanceBand(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.07))).toBe("Under 10 km away");
    expect(distanceBand(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.2))).toBe("Under 25 km away");
    expect(distanceBand(at(BLR.lat, BLR.lng), at(BLR.lat, BLR.lng + 0.6))).toBe("Under 100 km away");
    expect(distanceBand(at(BLR.lat, BLR.lng), at(28.6, 77.2))).toBe("Far away");
    expect(distanceBand({ lat: null, lng: null, placeKey: null }, at(1, 1))).toBeNull();
  });

  it("normalises place names so spellings match", () => {
    expect(placeKeyOf("  IIT   Delhi ")).toBe("iit delhi");
    expect(placeKeyOf("iit delhi")).toBe(placeKeyOf("IIT DELHI"));
  });
});

describe("login tokens", () => {
  it("round-trips a session token", () => {
    expect(verifyToken(signToken("u1"))).toBe("u1");
  });

  it("rejects garbage and tampered tokens", () => {
    expect(verifyToken("nope")).toBeNull();
    expect(verifyToken(signToken("u1") + "x")).toBeNull();
  });

  it("keeps socket and photo tokens from being used as a login", () => {
    expect(verifyToken(signSocketToken("u1"))).toBeNull();
    expect(verifyToken(signMediaToken("u1"))).toBeNull();
    expect(verifyToken(signSocketToken("u1"), ["socket"])).toBe("u1");
    expect(verifyToken(signMediaToken("u1"), ["media"])).toBe("u1");
    expect(verifyToken(signToken("u1"), ["media"])).toBeNull();
  });

  it("reads one cookie out of a header", () => {
    expect(readCookie("a=1; rz_session=abc%3D; b=2", "rz_session")).toBe("abc=");
    expect(readCookie(undefined, "rz_session")).toBeUndefined();
    expect(readCookie("other=1", "rz_session")).toBeUndefined();
  });

  it("knows when a profile is complete", () => {
    const full = { firstName: "A", username: "a.b", birthDate: new Date("2000-01-01"), gender: "MAN", interestedIn: "WOMEN", adultConfirmedAt: new Date() };
    expect(isProfileComplete(full)).toBe(true);
    expect(isProfileComplete({ ...full, username: null })).toBe(false);
    expect(isProfileComplete({ ...full, birthDate: null })).toBe(false);
    expect(isProfileComplete({ ...full, firstName: null })).toBe(false);
    expect(isProfileComplete({ ...full, adultConfirmedAt: null })).toBe(false);
  });
});

describe("who can be paired", () => {
  const p = (id: string, gender: Profile["gender"], interestedIn: Profile["interestedIn"]): Profile => ({
    id, firstName: id, gender, interestedIn, avatarUrl: null, lat: null, lng: null, placeKey: null,
  });

  it("pairs only when both want the other's gender", () => {
    expect(compatible(p("a", "MAN", "WOMEN"), p("b", "WOMAN", "MEN"))).toBe(true);
    expect(compatible(p("a", "MAN", "WOMEN"), p("b", "WOMAN", "WOMEN"))).toBe(false);
    expect(compatible(p("a", "MAN", "MEN"), p("b", "MAN", "MEN"))).toBe(true);
    expect(compatible(p("a", "NON_BINARY", "EVERYONE"), p("b", "WOMAN", "EVERYONE"))).toBe(true);
    expect(compatible(p("a", "NON_BINARY", "EVERYONE"), p("b", "WOMAN", "MEN"))).toBe(false);
  });

  it("never pairs someone with themselves", () => {
    const a = p("a", "MAN", "EVERYONE");
    expect(compatible(a, a)).toBe(false);
  });
});

describe("themes and origins", () => {
  it("accepts the default theme and rejects bad colours", () => {
    const { id: _id, ...t } = defaultTheme;
    expect(themeInputSchema.safeParse(t).success).toBe(true);
    expect(themeInputSchema.safeParse({ ...t, tokens: { ...t.tokens, accent: "red" } }).success).toBe(false);
  });

  it("allows the website and both apps", () => {
    const o = allowedOrigins();
    expect(o).toContain("https://roundz.test");
    expect(o).toContain("capacitor://localhost");
    expect(o).toContain("https://localhost");
  });

  it("only allows the old app schemes when testing locally", () => {
    const before = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      expect(allowedOrigins()).not.toContain("http://localhost");
      expect(allowedOrigins()).not.toContain("ionic://localhost");
      expect(allowedOrigins()).toContain("capacitor://localhost");
    } finally {
      process.env.NODE_ENV = before;
    }
    expect(allowedOrigins()).toContain("http://localhost");
  });
});

describe("settings check at startup", () => {
  const good = { NODE_ENV: "production", DATABASE_URL: "postgres://x", REDIS_URL: "redis://x", JWT_SECRET: "x".repeat(40), GOOGLE_CLIENT_ID: "g", CLIENT_ORIGIN: "https://a", ADMIN_EMAILS: "a@b", STORAGE: "s3" };

  it("passes a complete production setup", () => {
    expect(checkEnv(good)).toEqual({ problems: [], warnings: [] });
  });

  it("stops production starting without the essentials, and only warns about the rest", () => {
    const r = checkEnv({ ...good, REDIS_URL: "", JWT_SECRET: "short", ADMIN_EMAILS: "" });
    expect(r.problems.join()).toMatch(/REDIS_URL/);
    expect(r.problems.join()).toMatch(/JWT_SECRET/);
    expect(r.warnings.join()).toMatch(/ADMIN_EMAILS/);
    expect(JSON.stringify(r)).not.toContain("short"); // names only, never values
  });

  it("never stops a local server", () => {
    expect(checkEnv({ NODE_ENV: "development" }).problems).toEqual([]);
  });
});

describe("usernames and ages", () => {
  it("normalizes and checks usernames", async () => {
    const { normalizeUsername, usernameProblem } = await import("../src/identity.js");
    expect(normalizeUsername("  @Uppi__ ")).toBe("uppi__");
    expect(usernameProblem("uppi__")).toBeNull();
    expect(usernameProblem("j.doe_99")).toBeNull();
    expect(usernameProblem(".uppi")).toBe("Usernames can't start or end with a full stop");
    expect(usernameProblem("up..pi")).toBe("Usernames can't have two full stops in a row");
    expect(usernameProblem("1234")).toBe("Usernames need at least one letter");
    expect(usernameProblem("x".repeat(31))).toBe("Usernames can be at most 30 characters");
    expect(usernameProblem("ad_min")).toBe("That username isn't available");
  });

  it("works out age from a date of birth", async () => {
    const { ageOn, parseBirthDate, birthDateProblem } = await import("../src/identity.js");
    const today = new Date("2026-12-08T10:00:00Z");
    expect(ageOn(new Date("2008-12-08"), today)).toBe(18);
    expect(ageOn(new Date("2008-12-09"), today)).toBe(17);
    expect(parseBirthDate("2000-02-29")).not.toBeNull();
    expect(parseBirthDate("2001-02-29")).toBeNull();
    expect(parseBirthDate("08/12/2000")).toBeNull();
    expect(birthDateProblem(new Date("2008-12-09"), today)).toBe("You must be 18 or older to join");
    expect(birthDateProblem(new Date("1900-01-01"), today)).toBe("Check your date of birth");
    expect(birthDateProblem(new Date("1999-01-01"), today)).toBeNull();
  });
});

describe("session age ranges", () => {
  it("labels, fits and checks ranges", async () => {
    const { ageBandLabel, fitsAgeBand, ageBandProblem } = await import("../src/identity.js");
    expect(ageBandLabel({ minAge: null, maxAge: null })).toBeNull();
    expect(ageBandLabel({ minAge: 18, maxAge: 25 })).toBe("Ages 18–25");
    expect(ageBandLabel({ minAge: 30, maxAge: null })).toBe("Ages 30+");
    expect(ageBandLabel({ minAge: null, maxAge: 25 })).toBe("Ages 18–25");
    expect(fitsAgeBand(25, { minAge: 18, maxAge: 25 })).toBe(true);
    expect(fitsAgeBand(26, { minAge: 18, maxAge: 25 })).toBe(false);
    expect(fitsAgeBand(70, { minAge: 30, maxAge: null })).toBe(true);
    expect(fitsAgeBand(40, { minAge: null, maxAge: null })).toBe(true);
    expect(ageBandProblem({ minAge: 25, maxAge: 18 })).toBe("The youngest age can't be above the oldest");
    expect(ageBandProblem({ minAge: 17, maxAge: null })).toBe("Ages must be between 18 and 100");
    expect(ageBandProblem({ minAge: 25, maxAge: 25 })).toBeNull();
  });
});
