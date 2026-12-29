import { describe, expect, it } from "vitest";
import handler from "../../api/og-meta";
import { PAGE_META } from "@/lib/pageMeta";

const ORIGIN = "https://listings.kenyaadverts.co.ke";

const page = async (path: string) => {
  const response = await handler(new Request(`${ORIGIN}/api/og-meta?path=${encodeURIComponent(path)}`, {
    headers: { "user-agent": "Googlebot/2.1", host: "listings.kenyaadverts.co.ke" },
  }));
  return { status: response.status, html: await response.text() };
};

describe("crawler pages for the directory", () => {
  it.each(["/about", "/contact", "/privacy", "/terms"])(
    "renders the existing metadata, canonical and structured data for %s",
    async (path) => {
      const { status, html } = await page(path);
      expect(status).toBe(200);
      expect(html).toContain(`<title>${PAGE_META[path as keyof typeof PAGE_META].title}</title>`);
      expect(html).toContain(`<link rel="canonical" href="${ORIGIN}${path}" />`);
      expect(html).not.toContain("noindex");
      const schema = html.match(/<script type="application\\/ld\\+json">([\\s\\S]*?)<\\/script>/);
      expect(schema).not.toBeNull();
      expect(() => JSON.parse(schema![1])).not.toThrow();
    },
  );

  it("renders the existing directory homepage title and canonical", async () => {
    const { status, html } = await page("/");
    expect(status).toBe(200);
    expect(html).toContain(`<title>${PAGE_META["/"].title}</title>`);
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/" />`);
    expect(html).toContain("CollectionPage");
    expect(html).not.toContain("noindex");
  });
});
