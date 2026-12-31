import { describe, expect, it } from "vitest";
import { changePicture } from "../../api/_lib/newsDesk.js";
import { repicture, weakPictures } from "../../scripts/news/repicture.mjs";

const at = (n: string) => `https://upload.wikimedia.org/x/${n}`;
describe("pictures that do not fit their article", () => {
  it("finds them, and leaves the good ones alone", () => {
    const weak = weakPictures([
      { slug: "a", title: "Namibia Eliminates Trachoma", pictures: [at("Trachoma_brevirhachis_flower.jpg")] },
      { slug: "b", title: "Pneumonia in children", pictures: [at("CareFlight.jpg"), at("Chest_X-ray_pneumonia.jpg")] },
      { slug: "c", title: "Asthma in Kenya", pictures: [at("Asthma_Inhaler.jpg")] },
      { slug: "d", title: "How doctors get a licence", pictures: [at("Doctor_keeps_airmen_ready.jpg")] },
      { slug: "e", title: "Epilepsy", pictures: [at("EEG_cap.jpg")] },
    ]);
    expect(weak.map((w) => w.slug)).toEqual(["a", "b", "d"]); expect(weak[1].own).toContain("X-ray");
  });
  it("saves only a picture that names the subject", async () => {
    const saved: unknown[] = [];
    const ask = async (task: string, body?: unknown) => { if (task === "news-known") return { reports: [{ slug: "a", title: "Trachoma ends", pictures: [at("flower.jpg")] }], pictures: [] }; saved.push(body); return { saved: true }; };
    expect(await repicture({ ask, find: async () => [{ url: at("a_church.jpg"), caption: "A church" }], note: () => {} } as never)).toBe(0);
    expect(await repicture({ ask, find: async () => [{ url: at("eye.jpg"), caption: "A nurse looks for trachoma" }], note: () => {} } as never)).toBe(1); expect(saved).toHaveLength(1);
  });
  it("changes only the first picture and never repeats one", async () => {
    const calls: unknown[][] = [], tags = ["event:x", "picture:old"];
    const db = (async (s: TemplateStringsArray, ...v: unknown[]) => { calls.push([s.join("?"), ...v]); return /WHERE slug/.test(s.join("?")) ? [{ id: 1, tags }] : /SELECT id, slug/.test(s.join("?")) ? [] : []; }) as never;
    const r = await changePicture({ slug: "a", picture: { url: at("eye.jpg"), caption: "Eye", credit: "CDC, Public domain", page: "https://commons.wikimedia.org/wiki/File:Eye.jpg" } }, db);
    expect(r.data).toEqual({ saved: true }); const update = calls.find((c) => /UPDATE/.test(String(c[0])))!;
    expect(update[1]).toHaveLength(2); expect((update[1] as string[])[0]).toBe("event:x"); expect(update[2]).toBe(at("eye.jpg"));
    expect((await changePicture({ slug: "a", picture: { url: "https://example.com/x.jpg" } }, db)).status).toBe(400);
  });
});
