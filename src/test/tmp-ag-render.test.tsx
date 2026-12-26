import { it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import fs from "node:fs";
import { cleanNote } from "@/lib/noteClean";
import { ArticleContent } from "./tmpAgBlogPost";
vi.mock("@/lib/access", async (o) => ({ ...(await o<any>()), useAccess: () => ({ canReveal: true, settings: null, loading: false, applyPass() {} }) }));
vi.spyOn(console, "error").mockImplementation(() => {});
it("render", () => {
  const dir = "C:/HUMANLY/pictures-work/notes/"; const only = process.env.ONLY; const out: string[] = [];
  const sq = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").toLowerCase().replace(/[^a-z0-9]/g, "");
  let n = 0, bad = 0;
  for (const f of fs.readdirSync(dir)) {
    const a = JSON.parse(fs.readFileSync(dir + f, "utf8")); if (only && !a.slug.includes(only)) continue;
    if (/<\/(?:p|h[1-6]|table)>/i.test(a.content)) continue;
    const c = cleanNote(a.content, { title: a.title, kind: a.content_kind });
    let html = ""; try { html = sq(renderToString(<MemoryRouter><ArticleContent content={c} articleId={a.id || "x"} category={a.category || ""} title={a.title || ""} contentKind={a.content_kind || ""} /></MemoryRouter>)); } catch (e) { out.push("CRASH " + a.slug + " " + String(e).slice(0, 200)); continue; }
    n++; if (only) fs.writeFileSync("C:/HUMANLY/pictures-work/ag-one.txt", html);
    let hide = false; const miss: string[] = [];
    for (const l of c.split("\n")) {
      const t = l.trim(); if (!t) continue;
      if (0 && /^[#*\s_✅-]*(?:model |correct |suggested )?(?:answers?|explanation|rationale|marking scheme)\b/i.test(t) && !/^\W*answer (?:all|any|the|both|each|every|only|one|two|three|four|five)/i.test(t)) { hide = true; continue; }
      if (/^[#*\s]*(?:Q(?:uestion)?\s*)?\d+[.):]/i.test(t) || /^#/.test(t)) hide = false;
      if (hide || /^\||^!\[|^```|^\[/.test(t)) continue;
      const w = sq(t.replace(/[<>]/g, "").replace(/^(?:- )?[A-Ea-e][.)] /, "").replace(/\]\([^)]*\)/g, "").replace(/^[#*\s_✅-]*(?:model |correct |suggested )?(?:answers?|explanation|rationale|choices)\W+/i, "").replace(/^[#*\s]*(?:Q(?:uestion)?\s*)?\d+\s*[.):-]*/i, "")).slice(0, 24);
      if (w.length > 11 && !html.includes(w) && !html.includes(sq(t.replace(/[<>]/g, "")).slice(-24)) && !w.startsWith("detailednotes")) miss.push(t.slice(0, 110));
    }
    if (miss.length) { bad++; out.push(`${miss.length} ${a.slug} [${a.content_kind}]\n    ` + miss.slice(0, 4).join("\n    ")); }
  }
  fs.writeFileSync("C:/HUMANLY/pictures-work/ag-render.txt", `${n} rendered, ${bad} with missing lines\n` + out.sort((x, y) => parseInt(y) - parseInt(x)).join("\n"));
}, 900000);
