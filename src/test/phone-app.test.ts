import { describe, expect, it } from "vitest";
import { canPull, fullScreen, isOlder, tabOf } from "@/lib/phoneApp";
import { backToApp } from "../../functions/_lib/appReturn";

describe("the Android app", () => {
  it("knows an older version", () => {
    expect(isOlder("2.0.0", "2.0.1")).toBe(true);
    expect(isOlder("2.0.10", "2.0.9")).toBe(false);
    expect(isOlder("1.0.17.4", "2.0.0")).toBe(true);
    expect(isOlder("2.0.0", "2.0.0")).toBe(false);
  });
  it("puts pages under the right tab", () => {
    expect(["/", "/blog/x", "/topic/gout", "/mcqs/a", "/practice", "/contributed/a", "/papers", "/me", "/login"].map(tabOf)).toEqual(["home", "notes", "notes", "practice", "practice", "papers", "papers", "me", "me"]);
  });
  it("hides the tabs in an exam and never reloads a page of questions", () => {
    expect(fullScreen("/exams/a/start")).toBe(true);
    expect(fullScreen("/exams/a")).toBe(false);
    expect(canPull("/")).toBe(true);
    expect(canPull("/mcqs/a")).toBe(false);
  });
  it("hands only the one-time key back to the app", async () => {
    const html = await backToApp(new URL('https://www.ompathstudy.com/auth/callback?app_return=1&neon_auth_session_verifier=ab%22%3Cx&next=//evil.example')).text();
    expect(html).toContain("ompathstudy://auth/callback?neon_auth_session_verifier=ab%22%3Cx");
    expect(html).not.toContain("evil");
  });
});
