import { describe, expect, it } from "vitest";
import { closeness, distanceBand, distanceKm, placeKeyOf } from "../src/nearby.js";
import { isProfileComplete, readCookie, signMediaToken, signSocketToken, signToken, verifyToken } from "../src/auth.js";
import { compatible, type Profile } from "../src/live/engine.js";
import { themeInputSchema, defaultTheme } from "../src/themes.js";
import { allowedOrigins } from "../src/origins.js";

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
    const full = { firstName: "A", gender: "MAN", interestedIn: "WOMEN", adultConfirmedAt: new Date() };
    expect(isProfileComplete(full)).toBe(true);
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
});
