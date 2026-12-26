import { describe, expect, it } from "vitest";
import { onRequest } from "../../functions/_middleware";

const run = async (url: string, ua: string) => {
  const asked: string[] = [];
  const next = async (input?: Request) => { asked.push(input?.url ?? url); return new Response("page", { status: 200 }); };
  // a plain object: the test DOM and Node disagree about AbortSignal when one Request is built from another
  const request = { url, method: "GET", headers: new Headers({ "user-agent": ua }) };
  await onRequest({ request, env: {}, next } as never);
  return asked;
};

describe("slashed addresses of prerendered pages", () => {
  it("serves a visitor the page instead of a redirect that loops with the one their browser saved", async () => {
    expect(await run("https://www.ompathstudy.com/papers/?year=4", "Mozilla/5.0 Chrome/140")).toEqual(["https://www.ompathstudy.com/papers?year=4"]);
    expect(await run("https://www.ompathstudy.com/topic/kidney/", "Mozilla/5.0 Chrome/140")).toEqual(["https://www.ompathstudy.com/topic/kidney"]);
  });
  it("leaves the plain address alone", async () => {
    expect(await run("https://www.ompathstudy.com/papers", "Mozilla/5.0 Chrome/140")).toEqual(["https://www.ompathstudy.com/papers"]);
  });
});
