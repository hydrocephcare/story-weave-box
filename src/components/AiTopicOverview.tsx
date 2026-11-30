import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { askOmpathAi } from "@/lib/topicWriter";
import { getArticleById } from "@/lib/store";
import TopicKnowledgeCheck from "@/components/TopicKnowledgeCheck";
import { mdToHtml } from "@/lib/miniMarkdown";
import { openAI } from "@/lib/aiEvents";

const KEY = "ompath_pack_overview_v3";
const TTL = 14 * 86400_000;
const read = (k: string): { text: string; sourceText: string } | null => { try { const m = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return m[k] && Date.now() - m[k].t < TTL && typeof m[k].text === "string" ? { text: m[k].text, sourceText: String(m[k].sourceText ?? "") } : null; } catch { return null; } };
const save = (k: string, text: string, sourceText: string) => { try { const m = JSON.parse(localStorage.getItem(KEY) ?? "{}"); m[k] = { t: Date.now(), text, sourceText }; localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* storage blocked */ } };

/** The first step of a revision pack: a short overview written by Ompath AI for this topic, in this unit, from the unit's own notes. */
export default function AiTopicOverview({ topic, unit, noteTitles, noteIds = [] }: { topic: string; unit: string; noteTitles: string[]; noteIds?: string[] }) {
  const noteKey = noteIds.slice(0, 4).join("|");
  const key = `${topic.toLowerCase()}|${unit}|${noteKey}`;
  const [text, setText] = useState<string | null>(() => read(key)?.text ?? null);
  const [state, setState] = useState<"idle" | "loading" | "failed">(text ? "idle" : "loading");
  const [sourceText, setSourceText] = useState(() => read(key)?.sourceText ?? "");

  useEffect(() => {
    const cached = read(key);
    if (cached) { setText(cached.text); setSourceText(cached.sourceText); setState("idle"); return; }
    const ctl = new AbortController();
    setText(null); setState("loading");
    void (async () => {
      // Retrieve the actual published note text, not just titles, so the overview stays tied to the material students can open below.
      const articles = await Promise.all(noteIds.slice(0, 4).map((id) => getArticleById(id).catch(() => null)));
      if (ctl.signal.aborted) return;
      const source = articles.filter((a) => a?.content).map((a) => `SOURCE NOTE: ${a!.title}\n${String(a!.content).slice(0, 4200)}`).join("\n\n").slice(0, 5000);
      setSourceText(source);
      const q = `Teach "${topic}"${unit ? ` in the ${unit} unit` : ""} to an MBChB student from absolute basics. Begin with a clear one-sentence definition of what it is and what it does/means. Then explain the normal anatomy or physiology needed to understand it, define every technical term, and build the topic step by step from simple to clinical. For a disease, cover cause → pathophysiology → clinical features → investigations and interpretation → management only where relevant. For a physiological process, explain the normal sequence and the role of each step; do not force disease headings onto it. Keep every detail specific to this topic. Do not add loosely related wound healing, repair or other neighbouring topics unless they directly explain the requested topic. Use these headings: ## What this topic is about, ## Start with the basics, ## How it works (step by step), ## Why it matters clinically, ## What to remember for exams. Keep it clear and compact, around 450–600 words. Use the published notes below as the primary source; do not invent facts, timelines, thresholds or clinical claims. If the notes do not cover a detail, label it as standard additional context rather than implying it came from the notes.\n\nPUBLISHED NOTE TITLES: ${noteTitles.slice(0, 8).join("; ")}\n\nPUBLISHED NOTE CONTENT:\n${source || "No full note text was available; use standard accepted medical knowledge and say when adding context."}`;
      const t = await askOmpathAi(q, "", topic, unit);
      if (ctl.signal.aborted) return;
      const clean = t.trim();
      if (clean.length < 100) throw new Error("short");
      save(key, clean, source); setText(clean); setState("idle");
    })().catch(() => { if (!ctl.signal.aborted) setState("failed"); });
    return () => ctl.abort();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state === "loading") return <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden /> Ompath AI is writing the overview…</p>;
  if (text) return (
    <div>
      <article className="note-body text-[15px]" dangerouslySetInnerHTML={{ __html: mdToHtml(text, { skipTitle: true }).html }} />
      <p className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground"><Sparkles className="h-3 w-3 text-primary" aria-hidden /> Built from the topic and available Ompath notes. Use the linked notes below for full detail.</p>
      <TopicKnowledgeCheck topic={topic} unit={unit} overview={text} sourceText={sourceText} />
    </div>
  );
  return <button type="button" onClick={() => openAI(`Explain ${topic}${unit ? ` in ${unit}` : ""} for a medical student, then list what an examiner expects.`)} className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-bold hover:border-primary/50"><Sparkles className="h-4 w-4 text-primary" aria-hidden /> The overview did not load. Ask Ompath AI instead</button>;
}
