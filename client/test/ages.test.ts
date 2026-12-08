import { describe, expect, it } from "vitest";
import { ageBandLabel, sessionFor } from "../src/ages";
import type { NextSession, SessionBrief } from "../src/api";

const s = (id: string, minAge: number | null, maxAge: number | null): SessionBrief => ({ id, startsAt: "2026-12-10T14:00:00Z", endsAt: "2026-12-10T15:00:00Z", minAge, maxAge });
const next = (...upcoming: SessionBrief[]) => ({ session: upcoming[0] ?? null, upcoming, theme: {} }) as unknown as NextSession;

describe("age-banded sessions", () => {
  it("labels a range the same way the server does", () => {
    expect(ageBandLabel(s("a", 18, 25))).toBe("Ages 18–25");
    expect(ageBandLabel(s("a", 30, null))).toBe("Ages 30+");
    expect(ageBandLabel(s("a", null, null))).toBeNull();
  });

  it("picks the first session that fits the member's age", () => {
    const list = next(s("young", 18, 25), s("older", 26, 35), s("open", null, null));
    expect(sessionFor(list, 22)?.id).toBe("young");
    expect(sessionFor(list, 30)?.id).toBe("older");
    expect(sessionFor(list, 50)?.id).toBe("open");
    expect(sessionFor(next(s("young", 18, 25)), 40)).toBeNull();
  });

  it("shows visitors the very next session", () => {
    expect(sessionFor(next(s("young", 18, 25), s("older", 26, 35)), undefined)?.id).toBe("young");
    expect(sessionFor(null, 22)).toBeNull();
  });
});
