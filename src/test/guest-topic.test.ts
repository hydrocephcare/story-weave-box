import { afterEach, expect, it, vi } from "vitest";
import { rememberSignedIn } from "@/lib/signedInFlag";

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: { content: { title: "From the account" }, reviewed: true }, error: null })));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { loadStoredPage } from "@/lib/topics";

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); rpc.mockClear(); });

it("gives a guest the public page without the sign-in check, and members their own", async () => {
  const get = vi.fn(async () => new Response(JSON.stringify({ rows: [{ content: { title: "Public" }, reviewed: false }] })));
  vi.stubGlobal("fetch", get);
  expect(await loadStoredPage("malaria")).toMatchObject({ title: "Public", reviewed: false });
  expect(rpc).not.toHaveBeenCalled();
  rememberSignedIn(true);
  expect(await loadStoredPage("malaria")).toMatchObject({ title: "From the account" });
  expect(get).toHaveBeenCalledTimes(1);
});
it("asks the usual way when the quick one fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  expect(await loadStoredPage("malaria")).toMatchObject({ title: "From the account" });
});
it("uses the text the page asked for before the app arrived, once", async () => {
  const get = vi.fn(async () => new Response(JSON.stringify({ rows: [{ content: { title: "Later" } }] })));
  vi.stubGlobal("fetch", get);
  (window as unknown as { __early?: unknown }).__early = { u: "/api/site-data?topic=malaria", r: Promise.resolve(new Response(JSON.stringify({ rows: [{ content: { title: "Early" } }] }))) };
  expect(await loadStoredPage("malaria")).toMatchObject({ title: "Early" });
  expect(get).not.toHaveBeenCalled();
  expect(await loadStoredPage("malaria")).toMatchObject({ title: "Later" });
});
