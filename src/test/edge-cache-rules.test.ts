import { describe, expect, it } from "vitest";
import { isAnonymousToken, isShareableRead, readPlan } from "@/lib/edge-cache-rules";

const token = (claims: object) => "x." + btoa(JSON.stringify(claims)) + ".y";
const q = (s: string) => new URLSearchParams(s);

describe("edge cache rules", () => {
  it("shares published lists with everyone", () => {
    expect(isShareableRead("mcq_sets", q("published=eq.true&limit=160"), false)).toBe(true);
    expect(isShareableRead("mcq_sets", q("limit=160"), true)).toBe(false);
    expect(isShareableRead("stories", q("published=eq.false"), true)).toBe(false);
  });
  it("shares unfiltered catalogue tables only with anonymous callers", () => {
    expect(isShareableRead("units", q(""), true)).toBe(true);
    expect(isShareableRead("units", q(""), false)).toBe(false);
    expect(isShareableRead("rpc/exam_catalog", q(""), true)).toBe(true);
  });
  it("never shares personal or admin tables", () => {
    for (const t of ["profiles", "user_state", "user_resource_progress", "flashcard_reviews", "student_access", "user_notifications"]) {
      expect(isShareableRead(t, q("published=eq.true&status=eq.published"), true)).toBe(false);
    }
  });
  it("shares only the listed public settings", () => {
    expect(isShareableRead("app_settings", q("key=eq.site_config"), false)).toBe(true);
    expect(isShareableRead("app_settings", q("key=eq.admin_secret"), true)).toBe(false);
  });
  it("tells anonymous tokens from signed-in ones", () => {
    expect(isAnonymousToken("Bearer " + token({ role: "anon" }))).toBe(true);
    expect(isAnonymousToken("Bearer " + token({ role: "authenticated", sub: "u1" }))).toBe(false);
    expect(isAnonymousToken("")).toBe(true);
  });
});

describe("readPlan", () => {
  const jwt = (claims: object) => "Bearer a." + btoa(JSON.stringify(claims)) + ".c";
  const q = (s: string) => new URLSearchParams(s);
  it("files signed-in catalogue reads under the caller's own token", () => {
    expect(readPlan("units", q("select=id"), jwt({ role: "authenticated", sub: "u1" }))).toEqual({ scope: "token", freshSeconds: 90 });
  });
  it("shares the same read for anonymous visitors", () => {
    expect(readPlan("units", q("select=id"), jwt({ role: "anon" }))?.scope).toBe("shared");
  });
  it("keeps personal rows per token and always asks Neon first", () => {
    expect(readPlan("user_state", q("limit=1000"), jwt({ role: "authenticated", sub: "u1" }))).toEqual({ scope: "token", freshSeconds: 0 });
  });
  it("never caches personal rows for anonymous callers or unknown tables", () => {
    expect(readPlan("user_state", q("limit=1"), jwt({ role: "anon" }))).toBeNull();
    expect(readPlan("payments", q("limit=1"), jwt({ role: "authenticated", sub: "u1" }))).toBeNull();
  });
});
