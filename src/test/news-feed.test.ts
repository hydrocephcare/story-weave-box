import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { labelOf, newsAge, placeOf } from "@/lib/news";
import { pictureAt } from "@/components/news/NewsCard";
import { onRequestGet } from "../../functions/api/pic.js";

const item = (title: string, section: string) => ({ title, info: { section } }) as never;
describe("news feed", () => {
  it("tags a report with its country, or else its section", () => {
    expect(placeOf(item("South Sudan opens a clinic", "africa"))).toBe("South Sudan");
    expect(labelOf(item("New ward in Kwale", "kenya"))).toBe("Kenya");
    expect(labelOf(item("World Malaria Report 2026", "world"))).toBe("World");
    expect(labelOf(item("Internship pay", "training"))).toBe("Careers");
  });
  it("gives minutes in the first hour, so the order can be seen", () => {
    const now = Date.parse("2026-12-27T12:00:00Z");
    expect(newsAge("2026-12-27T11:35:00Z", now)).toBe("25 minutes ago");
    expect(newsAge("2026-12-27T09:00:00Z", now)).toBe("3 hours ago");
  });
  it("asks for a card-sized picture and leaves other addresses alone", () => {
    expect(pictureAt("https://upload.wikimedia.org/wikipedia/commons/thumb/4/49/U%2C_2025_%2801%29.jpg/1280px-U%2C_2025_%2801%29.jpg", 500)).toBe("/api/pic?w=500&f=4%2F49%2FU%2C_2025_(01).jpg");
    expect(pictureAt("https://x.org/a.jpg", 500)).toBe("https://x.org/a.jpg");
    expect(pictureAt("https://upload.wikimedia.org/wikipedia/commons/8/8f/India_%281%29.jpg", 500)).toBe("/api/pic?w=500&f=8%2F8f%2FIndia_(1).jpg");
  });
  it("refuses anything that is not a Commons picture", async () => {
    for (const q of ["w=500&f=../../etc/passwd", "w=9999&f=4/49/a.jpg", "w=500&f=http://x/a.jpg"]) expect((await onRequestGet({ request: new Request("https://s.test/api/pic?" + q), waitUntil: () => undefined } as never)).status).toBe(404);
  });
});
