import { describe, expect, it } from "vitest";
import { onRequest } from "../../functions/_middleware";
import { sortWritten } from "@/components/TopicPractice";

const ask = (url: string) => onRequest({ request: new Request(url, { headers: { host: new URL(url).host } }), next: async () => new Response("app"), env: {}, waitUntil: () => undefined } as never) as Promise<Response>;

describe("the old stories subdomain", () => {
  it.each([["/", "https://www.ompathstudy.com/stories"], ["/stories/i-wish-i-knew", "https://www.ompathstudy.com/stories/i-wish-i-knew"], ["/news/x?a=1", "https://health.ompathstudy.com/news/x?a=1"]])("sends %s to its page for good", async (from, to) => {
    const r = await ask("https://stories.ompathstudy.com" + from);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(to);
  });
});

describe("written questions under a topic", () => {
  it("calls a question an essay only when its answer is a full one", () => {
    const { essays, shorts } = sortWritten([{ q: "Discuss malaria fully", a: "word ".repeat(200), marks: 20 }, { q: "Discuss fever in detail", a: "word ".repeat(40), marks: 20 }, { q: "Name it please", a: "Too short" }]);
    expect(essays.map((e) => e.q)).toEqual(["Discuss malaria fully"]);
    expect(shorts).toMatchObject([{ q: "Discuss fever in detail", marks: null }]);
  });
});
