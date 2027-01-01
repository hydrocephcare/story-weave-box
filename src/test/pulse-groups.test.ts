import { describe, expect, it } from "vitest";
import { cleanLink, isGroupLink, serviceOf, soundsMedical } from "@/next/links.js";
import { GROUPS } from "@/next/groups.js";
import { serverPage } from "@/next/pages.js";
import { previewOf, readHead } from "../../functions/_lib/linkPreview.js";
import { readGroup } from "../../api/_lib/nextDesk.js";

describe("a pasted link", () => {
  it("is recognised by itself", () => {
    const is = (u: string) => serviceOf(cleanLink(u))?.id;
    expect(is("chat.whatsapp.com/AbC123")).toBe("whatsapp"); expect(is("https://www.linkedin.com/company/kehss?trk=x")).toBe("linkedin"); expect(is("https://t.me/medics")).toBe("telegram");
    expect(is("https://www.instagram.com/msake_ke/?igsh=abc")).toBe("instagram"); expect(is("https://m.facebook.com/groups/1")).toBe("facebook"); expect(is("https://forms.gle/x")).toBe("form"); expect(is("https://msake.org")).toBe("site");
    expect(is("https://notlinkedin.com/x")).toBe("site"); expect(is("https://chat.whatsapp.com.bad.example/x")).toBe("site");
  });
  it("loses its tracking marks and must be a web address", () => {
    expect(cleanLink("https://www.instagram.com/a/?igsh=1&utm_source=b")).toBe("https://www.instagram.com/a/");
    for (const bad of ["", "hello", "javascript:alert(1)", "https://user:pw@x.org", "ftp://x.org"]) expect(cleanLink(bad), bad).toBe("");
  });
  it("is a group only when people can join it", () => {
    expect(isGroupLink("https://chat.whatsapp.com/Ab1")).toBe(true); expect(isGroupLink("https://www.linkedin.com/company/x/")).toBe(true);
    expect(isGroupLink("https://www.linkedin.com/jobs/view/1")).toBe(false); expect(isGroupLink("https://kma.co.ke/event")).toBe(false);
  });
  it("must be about health", () => {
    expect(soundsMedical("Nursing students in Eldoret")).toBe(true); expect(soundsMedical("MKUMSA 2027")).toBe(true); expect(soundsMedical("Forex signals daily", "Earn from home")).toBe(false);
  });
  it("fills in the name it gives itself, and never one that says nothing", async () => {
    expect(readHead('<head><meta property="og:title" content="Year 3 Medics &amp; Friends"><meta property="og:description" content="WhatsApp Group Invite"></head>')).toEqual({ title: "Year 3 Medics & Friends", text: "" });
    expect(readHead("<title>LinkedIn Login, Sign in</title>").title).toBe("");
    expect(await previewOf("https://t.me/x", async () => { throw new Error("down"); })).toMatchObject({ service: "telegram", title: "" });
    let asked = false; await previewOf("https://10.0.0.1/x", async () => { asked = true; return new Response(""); }); expect(asked).toBe(false);
  });
});
describe("groups", () => {
  it("are complete and listed once", () => {
    expect(new Set(GROUPS.map((g) => g.url)).size).toBe(GROUPS.length);
    for (const g of GROUPS) { expect(g.url).toMatch(/^https:\/\//); expect(g.about.length, g.name).toBeGreaterThan(20); }
  });
  it("sent by readers are on the page that search engines read, with their signs made harmless", () => {
    const page = serverPage("/health-groups", [], "2027-01-02", [{ name: "Medics <b>", about: "Notes for medical students.", who: "", url: "https://t.me/x" }] as never)!;
    expect(page.body).toContain("Medics &lt;b&gt;"); expect(page.body).not.toContain("undefined"); expect(serverPage("/opportunities/mine", [])).toMatchObject({ noindex: true });
  });
  it("are judged, and an unreadable answer decides nothing", async () => {
    const g = { name: "N", about: "", note: "", url: "" };
    expect(await readGroup(g, {}, async () => '{"ok":true,"name":"Nurses","about":"For nurses.","who":"Nurses","country":"Kenya","courses":["nursing","magic"]}')).toMatchObject({ ok: true, country: "", courses: ["nursing"] });
    expect(await readGroup(g, {}, async () => "sorry")).toBeNull();
  });
});
