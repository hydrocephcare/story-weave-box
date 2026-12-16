import { beforeEach, describe, expect, it } from "vitest";
import { fallbackKey, recallRead, rememberRead } from "@/lib/read-fallback";

const API = "https://example.test/neondb/rest/v1";
const token = (sub: string) => `Bearer x.${btoa(JSON.stringify({ sub }))}.y`;

describe("read fallback", () => {
  beforeEach(() => localStorage.clear());

  it("keeps public catalogue reads only", () => {
    expect(fallbackKey(`${API}/units?select=id`, "")).not.toBeNull();
    expect(fallbackKey(`${API}/app_settings?select=value&key=eq.site_config`, "")).not.toBeNull();
    expect(fallbackKey(`${API}/app_settings?select=value&key=eq.something_private`, "")).toBeNull();
    expect(fallbackKey(`${API}/profiles?select=study_year`, "")).toBeNull();
    expect(fallbackKey(`${API}/user_resource_progress?select=*`, "")).toBeNull();
    expect(fallbackKey(`${API}/contests?select=id`, "")).toBeNull();
  });

  it("never shares one user's copy with another", () => {
    const url = `${API}/units?select=id`;
    expect(fallbackKey(url, token("admin"))).not.toBe(fallbackKey(url, token("student")));
    expect(fallbackKey(url, token("admin"))).not.toBe(fallbackKey(url, ""));
  });

  it("returns the last good body", async () => {
    const key = fallbackKey(`${API}/units?select=id`, "")!;
    expect(recallRead(key)).toBeNull();
    await rememberRead(key, new Response('[{"id":1}]'));
    expect(await recallRead(key)!.json()).toEqual([{ id: 1 }]);
  });

  it("ignores copies older than a week", () => {
    localStorage.setItem("k", JSON.stringify({ at: Date.now() - 8 * 86_400_000, body: "[]" }));
    expect(recallRead("k")).toBeNull();
  });
});
