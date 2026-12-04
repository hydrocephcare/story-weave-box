import { useEffect, useMemo, useState } from "react";
import { BookOpen, Brain, CalendarClock, Check, ChevronRight, ClipboardList, ExternalLink, Image as ImageIcon, Loader2, RefreshCw, Stethoscope } from "lucide-react";
import { loadTopic, loadStoredPage, pageForPeek, slugFromName, type AiPage, type Topic } from "@/lib/topics";
import { isComprehensiveTopicPage } from "@/lib/topicQuality.js";
import { loadWebMedia, type WebMedia } from "@/lib/webMedia";
import { topicPeek, type TopicRevisionContext } from "@/lib/topicPeek";
import { askOmpathAi } from "@/lib/topicWriter";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { mdToHtml } from "@/lib/miniMarkdown";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Mode = "comprehensive" | "basics" | "clinical" | "comparison" | "cases" | "flashcards";

function TextBlock({ value }: { value: string }) {
  const html = useMemo(() => mdToHtml(value).html, [value]);
  return <div className="note-body text-[14px] leading-7 text-foreground/85" dangerouslySetInnerHTML={{ __html: html }} />;
}

export default function TopicRevisionPanel({ slug, context }: { slug: string; context: TopicRevisionContext | null }) {
  const [topic, setTopic] = useState<Topic | null>(null);
  const [page, setPage] = useState<AiPage | null>(null);
  const [media, setMedia] = useState<WebMedia | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [mode, setMode] = useState<Mode>("comprehensive");
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [questionTeaching, setQuestionTeaching] = useState("");
  const [questionTeachingBusy, setQuestionTeachingBusy] = useState(false);
  const [error, setError] = useState("");
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [cardIndex, setCardIndex] = useState(0);
  const [showCardAnswer, setShowCardAnswer] = useState(false);
  const [cardMarks, setCardMarks] = useState<Record<number, "known" | "again">>({});
  const [scheduled, setScheduled] = useState(false);
  const [selectedVisual, setSelectedVisual] = useState<{ u: string; title: string; page: string; credit: string; licence: string } | null>(null);
  const { user } = useAuth();
  const name = topic?.n ?? context?.parentTopic ?? page?.subject ?? slug.replace(/-/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
  const category = topic?.c ?? context?.category ?? "Medical revision";
  const hasMcqContext = Boolean(context?.question && ((context.options?.length ?? 0) > 0 || context.correctAnswer || context.explanation));

  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setTopic(null); setPage(null); setMedia(null);
    void (async () => {
      const [t, stored] = await Promise.all([loadTopic(slug), loadStoredPage(slug)]);
      if (!active) return;
      setTopic(t);
      const complete = isComprehensiveTopicPage(stored) ? stored : isComprehensiveTopicPage(t?.ai ?? null) ? t?.ai ?? null : null;
      const fallback = stored ?? t?.ai ?? null;
      if (complete) setPage(complete);
      else {
        if (fallback) setPage(fallback);
        setGenerating(true);
        const generated = await pageForPeek(slug, context?.parentTopic ?? t?.n ?? slug.replace(/-/g, " "), t?.c ?? context?.category ?? "", context).catch(() => null);
        if (active && generated) {
          setPage(generated);
          if (!isComprehensiveTopicPage(generated)) setError("Only partial published notes are currently available for this topic. The linked resources remain available, and Ompath AI can still teach the missing concepts in the other learning modes.");
        }
        if (active && !generated) setError("A full topic write-up is not available yet. The existing notes and resources are still shown below.");
        if (active) setGenerating(false);
      }
      if (active) setLoading(false);
      const names = [context?.testedSubtopic, context?.curriculumTopic, t?.n ?? context?.parentTopic ?? slug.replace(/-/g, " "), ...(t?.a ?? [])].filter((value): value is string => Boolean(value));
      // Load open-licence images after the notes render so a slow image lookup
      // never delays the revision pop-up itself.
      const found = await loadWebMedia(names).catch(() => null);
      if (active && found) setMedia((current) => ({
        ...found,
        hero: found.hero ?? current?.hero ?? null,
        more: [...found.more, ...(current?.more ?? [])].filter((image, index, all) => all.findIndex((x) => x.u === image.u) === index).slice(0, 10),
      }));
    })().catch(() => { if (active) { setError("Could not load the topic resources. Please try again."); setLoading(false); setGenerating(false); } });
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    const focused = context?.testedSubtopic;
    if (!focused || focused.trim().toLowerCase() === name.trim().toLowerCase()) return;
    let active = true;
    // When the background MCQ mapper identifies a narrower concept (e.g. asthma or pneumonia),
    // fetch that concept's clinical images as well as the parent topic's visuals.
    void loadWebMedia([focused]).then((found) => {
      if (!active || !found) return;
      setMedia((current) => ({
        ...found,
        hero: found.hero ?? current?.hero ?? null,
        more: [...found.more, ...(current?.more ?? [])].filter((image, index, all) => all.findIndex((x) => x.u === image.u) === index).slice(0, 10),
      }));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [context?.testedSubtopic, name]);

  useEffect(() => {
    try { setCardMarks(JSON.parse(localStorage.getItem("ompath_topic_cards_" + slug) ?? "{}") as Record<number, "known" | "again">); } catch { setCardMarks({}); }
  }, [slug]);

  useEffect(() => {
    let active = true;
    if (!hasMcqContext || !context) { setQuestionTeaching(""); setQuestionTeachingBusy(false); return () => { active = false; }; }
    setQuestionTeaching("");
    setQuestionTeachingBusy(true);
    const optionLines = (context.options ?? []).map((option, i) => String.fromCharCode(65 + i) + ". " + option).join("\n");
    const prompt = [
      "Teach the exact learning objective tested by this medical-school MCQ. This is a focused question clarification, NOT a general overview of the whole topic.",
      "Start from the key concept and explain the reasoning step by step at MBChB level. Keep every paragraph directly relevant to this stem and its answer choices.",
      "Use these headings: What the examiner is testing; The core concept from first principles; How to reason through the stem; Why the correct answer is correct; Why each other option is incorrect (address every supplied option); Exam takeaway.",
      "Do not invent clinical facts, thresholds, or drug doses. If the supplied explanation conflicts with established medicine, flag the uncertainty rather than repeating it.",
      "Question: " + context.question,
      "Answer choices:\n" + (optionLines || "Not supplied"),
      "Correct answer: " + (context.correctAnswer || "Not supplied"),
      "Existing explanation: " + (context.explanation || "Not supplied"),
      "Main topic page: " + (context.parentTopic || name),
      "Question subtopic (teach this inside the main topic): " + (context.testedSubtopic || context.curriculumTopic || "Identify from the stem and choices"),
      "Academic unit from curriculum: " + (context.curriculumUnit || category),
      "Relevant curriculum must-know: " + (context.curriculumFact || "Infer the relevant syllabus content from the question and topic."),
      "Curriculum topic tag: " + (context.curriculumTopic || name),
      "Department: " + category,
      "Limit the clarification to about 300–500 words. Do not drift into unrelated sections of the broader topic. The comprehensive topic notes below must still teach the whole topic, not just this MCQ."
    ].join("\n\n");
    void askOmpathAi(prompt, "", name, category).then((answer) => {
      if (active) setQuestionTeaching(answer || "A focused explanation is not available at the moment. The full topic notes remain below.");
    }).catch(() => {
      if (active) setQuestionTeaching("The focused explanation is temporarily unavailable. The full topic notes remain below.");
    }).finally(() => { if (active) setQuestionTeachingBusy(false); });
    return () => { active = false; };
  }, [slug, context, name, category, hasMcqContext]);

  useEffect(() => {
    let active = true;
    if (!user) {
      try { setScheduled(Boolean(localStorage.getItem(`ompath_topic_review_${slug}`))); } catch { setScheduled(false); }
      return () => { active = false; };
    }
    void (async () => {
      const { data: plan } = await supabase.from("revision_plans").select("id").eq("user_id", user.id).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!plan?.id) { if (active) setScheduled(false); return; }
      const { data } = await supabase.from("revision_plan_items").select("id").eq("plan_id", plan.id).eq("resource_type", "topic").eq("resource_title", name).eq("status", "pending").limit(1);
      if (active) setScheduled(Boolean(data?.length));
    })().catch(() => { if (active) setScheduled(false); });
    return () => { active = false; };
  }, [slug, user?.id, name]);

  const aiHtml = useMemo(() => mdToHtml(aiText).html, [aiText]);
  const sections = useMemo(() => {
    const base: AiPage["sections"] = page?.sections?.length ? page.sections : (topic?.sec ?? []).map((s) => ({ h: s.h, p: (s.b ?? []).join("\n"), b: s.b ?? [], t: undefined }));
    const seen = new Set(base.map((s) => s.h.trim().toLowerCase()));
    const deeper = (page?.deep?.sections ?? []).filter((s) => !seen.has(s.h.trim().toLowerCase()));
    return [...base, ...deeper];
  }, [page, topic]);
  const practiceQuestions = useMemo(() => {
    const all = [...(topic?.qs ?? []), ...(page?.mcqs ?? []), ...(page?.deep?.mcqs ?? [])];
    const seen = new Set<string>();
    return all.filter((q) => {
      const key = q.q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [topic, page]);
  const visuals = useMemo(() => {
    const own = (topic?.imgs ?? []).map((x) => ({ u: x.u, title: x.a || name, page: x.p || x.s || "", credit: x.s || "OmpathStudy library", licence: "See source" }));
    const checked = (page?.visuals ?? []).map((x) => ({ u: x.u, title: x.title, page: x.page, credit: x.credit, licence: x.licence }));
    const web = [media?.hero, ...(media?.more ?? [])].filter(Boolean).map((x) => ({ u: x!.u, title: x!.title, page: x!.page, credit: x!.credit, licence: x!.licence }));
    const seen = new Set<string>();
    return [...own, ...checked, ...web].filter((x) => x.u && !seen.has(x.u) && Boolean(seen.add(x.u))).slice(0, 12);
  }, [topic, page, media, name]);
  const cards = useMemo(() => {
    const deep = page?.deep?.vivas ?? [];
    if (deep.length) return deep.map((x) => ({ q: x.q, a: x.a }));
    if (page?.deep?.exam?.length) return page.deep.exam.slice(0, 20).map((line) => {
      const i = line.search(/\s[—–-]\s/);
      return i > 0 ? { q: line.slice(0, i).trim(), a: line.slice(i + 1).replace(/^[—–-]\s*/, "").trim() } : { q: line, a: "Review this point in the topic notes." };
    });
    return sections.slice(0, 12).map((s) => ({ q: s.h, a: [s.p, ...(s.b ?? [])].filter(Boolean).join("\n") }));
  }, [page, sections]);
  const cases = page?.deep?.cases ?? [];
  const related = topic?.rel?.length ? topic.rel : (page?.related ?? []).map((n) => ({ s: slugFromName(n), n }));

  const askMode = async (next: "comprehensive" | "basics" | "clinical" | "cases" | "comparison") => {
    setMode(next); setAiText(""); setAiBusy(true);
    const contextText = sections.map((s) => s.h + "\n" + (s.p ?? "") + "\n" + (s.b ?? []).join("; ")).join("\n\n").slice(0, 9000);
    const relatedNames = related.map((r) => r.n).slice(0, 5).join(", ");
    const prompt = next === "comprehensive"
      ? "Write comprehensive, structured MBChB revision notes on " + name + ". Cover definition, classification, epidemiology, aetiology, risk factors, normal physiology where needed, step-by-step pathophysiology, clinical features, diagnosis, investigations and interpretation, severity assessment, immediate and definitive management, complications, prevention, prognosis, differential diagnoses and examination traps. Explain mechanisms and clinical reasoning rather than listing facts. Include normal values and drug doses only when well established and relevant; flag recommendations that depend on local guidelines. Use clear headings and a logical teaching sequence. Incorporate the existing site material below, identify any gaps and fill them. Site material: " + contextText
      : next === "basics"
        ? "Teach me " + name + " from absolute zero to MBChB level. Define essential terms, explain normal physiology first, then build pathophysiology step by step, clinical features, investigations, management and complications. Use clear headings and clinical examples. Site material: " + contextText
        : next === "clinical"
          ? "Teach the clinical application of " + name + " to an MBChB student. Cover structured assessment, key history, examination, severity, differential diagnosis, investigations and interpretation, immediate and definitive management, complications and clinical decision points. Use a stepwise approach. Site material: " + contextText.slice(0, 7000)
          : next === "comparison"
            ? "Compare " + name + " with these related conditions: " + (relatedNames || "the most important clinical differentials") + ". Create a clinically useful MBChB comparison covering age or setting, risk factors, onset, symptoms, distinguishing examination findings, investigations and interpretation, management priorities, complications and examination clues. Explain which findings favour each diagnosis and identify common traps. Use clear side-by-side headings and concise bullet comparisons rather than a Markdown table. Do not invent thresholds or drug doses. Site material: " + contextText.slice(0, 7000)
            : "Create two educational clinical cases on " + name + " for an MBChB student. For each case provide presentation, questions on diagnosis, differentials, investigations and management, then model answers with reasoning. Do not invent drug doses or guideline claims. Site material: " + contextText.slice(0, 7000);
    try {
      const answer = await askOmpathAi(prompt, "", name, category);
      setAiText(answer || "Ompath AI did not return a response. Please try again.");
    } catch { setAiText("Ompath AI is temporarily unavailable. Your existing topic notes remain available."); }
    finally { setAiBusy(false); }
  };

  const schedule = async () => {
    const offsets = [1, 3, 7, 14, 30];
    const dates = offsets.map((offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    });
    if (!user) {
      try {
        localStorage.setItem(`ompath_topic_review_${slug}`, String(Date.now() + 24 * 60 * 60 * 1000));
        setScheduled(true);
        toast({ description: "Saved a review reminder on this device. Sign in to sync spaced reviews to your personal Revision Planner." });
      } catch { setError("This device could not save the review reminder."); }
      return;
    }
    try {
      const { data: activePlan, error: planLookupError } = await supabase.from("revision_plans").select("id,exam_date").eq("user_id", user.id).eq("active", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (planLookupError) throw planLookupError;
      let planId = activePlan?.id;
      if (!planId) {
        const { data: created, error: createError } = await supabase.from("revision_plans").insert({
          user_id: user.id, title: "My topic revision queue", unit_ids: [], rest_days: [],
          activity_types: ["read", "practice"], daily_minutes: 30, study_days: 30, active: true,
        }).select("id").single();
        if (createError || !created) throw createError || new Error("Could not create a revision plan");
        planId = created.id;
      }
      const validDates = dates.filter((date) => !activePlan?.exam_date || date <= activePlan.exam_date);
      if (!validDates.length) { setError("Your active exam plan ends before the next spaced-review date, so no future review was scheduled."); return; }
      const { data: existingItems, error: itemLookupError } = await supabase.from("revision_plan_items").select("id,scheduled_date").eq("plan_id", planId).eq("resource_type", "topic").eq("resource_title", name).eq("status", "pending");
      if (itemLookupError) throw itemLookupError;
      const existingDates = new Set((existingItems ?? []).map((item) => item.scheduled_date));
      const missingDates = validDates.filter((date) => !existingDates.has(date));
      if (missingDates.length) {
        const { error: insertError } = await supabase.from("revision_plan_items").insert(missingDates.map((date, index) => ({
          plan_id: planId, user_id: user.id, scheduled_date: date,
          resource_type: "topic", resource_title: name, activity: "review notes",
          estimated_minutes: 30, status: "pending", display_order: 999 + index,
        })));
        if (insertError) throw insertError;
      }
      const { data: syllabusTopic } = await supabase.from("syllabus_topics").select("id").eq("slug", slug).maybeSingle();
      if (syllabusTopic?.id) {
        const { data: progress } = await supabase.from("user_topic_progress").select("id").eq("user_id", user.id).eq("topic_id", syllabusTopic.id).maybeSingle();
        if (progress?.id) {
          await supabase.from("user_topic_progress").update({ status: "in_progress", last_studied_at: new Date().toISOString() }).eq("id", progress.id).eq("user_id", user.id);
        } else {
          await supabase.from("user_topic_progress").insert({ user_id: user.id, topic_id: syllabusTopic.id, status: "in_progress", confidence_level: 1, correct_answers: 0, attempted_questions: 0, last_studied_at: new Date().toISOString() });
        }
      }
      setScheduled(true);
      window.dispatchEvent(new Event("ompath:review"));
      toast({ description: missingDates.length ? "Spaced reviews added to your personal Revision Planner." : "This topic already has upcoming reviews in your Revision Planner." });
    } catch (e) {
      console.error("Could not schedule topic revision:", e);
      setError("Could not save this topic to your personal Revision Planner. Please try again.");
    }
  };

  return (
    <>
    <section className="mt-5 space-y-5" aria-label={`Comprehensive revision: ${name}`}>
      <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary"><BookOpen className="h-4 w-4" /> Comprehensive topic revision</div>
        <h2 className="mt-1 font-serif text-2xl font-bold text-foreground">{name}</h2>
        <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{category}</p>
        {context?.parentTopic && <p className="mt-2 text-sm text-muted-foreground">Main topic: <strong className="text-foreground">{context.parentTopic}</strong>{context.testedSubtopic ? <> · Tested subtopic: <strong className="text-foreground">{context.testedSubtopic}</strong></> : null}</p>}
        {hasMcqContext && context?.question && <div className="mt-3 rounded-xl border border-primary/20 bg-background/90 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-primary">Question-specific clarification</p>
          <p className="mt-1 text-sm font-semibold leading-relaxed">{context.question}</p>
          {context.options?.length ? <details className="mt-2"><summary className="cursor-pointer text-xs font-semibold text-primary">Show all answer choices</summary><ol className="mt-2 space-y-1 text-xs leading-relaxed text-muted-foreground">{context.options.map((option, i) => <li key={i}><strong>{String.fromCharCode(65 + i)}.</strong> {option}</li>)}</ol></details> : null}
          {context.correctAnswer && <p className="mt-2 text-xs font-semibold text-foreground">Correct answer: {context.correctAnswer}</p>}
          {context.explanation && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Provided rationale: {context.explanation}</p>}
        </div>}
      </div>

      {hasMcqContext && context?.question && <section className="rounded-2xl border border-primary/25 bg-primary/5 p-4" aria-label="Focused MCQ explanation">
        <h3 className="font-serif text-lg font-bold">What this MCQ is actually testing</h3>
        {questionTeachingBusy ? <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/> Analysing the stem and answer choices…</div> : <div className="mt-3"><TextBlock value={questionTeaching || "Preparing a focused explanation…"} /></div>}
      </section>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Learning mode">
        {([{id:"comprehensive",label:"Full notes",icon:BookOpen},{id:"basics",label:"Start from basics",icon:Brain},{id:"clinical",label:"Clinical application",icon:Stethoscope},{id:"comparison",label:"Compare conditions",icon:RefreshCw},{id:"cases",label:"Clinical cases",icon:ClipboardList},{id:"flashcards",label:"Flashcards",icon:BookOpen}] as const).map((item) => {
          const Icon = item.icon;
          return <button key={item.id} type="button" onClick={() => item.id === "basics" || item.id === "clinical" || item.id === "cases" || item.id === "comparison" ? void askMode(item.id) : (setMode(item.id), setAiText(""))}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition ${mode === item.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/50"}`}><Icon className="h-3.5 w-3.5"/>{item.label}</button>;
        })}
      </div>

      {(loading || generating) && <div className="flex items-center gap-2 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground" role="status"><Loader2 className="h-4 w-4 animate-spin"/>{generating ? "Preparing a comprehensive topic page with Ompath AI and the site's clinical review workflow…" : "Finding existing topic notes and resources…"}</div>}
      {error && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}

      {mode === "comprehensive" && (
        <>
          {page?.summary && <div><h3 className="mb-2 font-serif text-lg font-bold">Overview</h3><TextBlock value={page.summary}/>{page.clinicalScope && <p className="mt-2 text-xs text-muted-foreground">Clinical scope: {page.clinicalScope}</p>}{page.aka?.length ? <p className="mt-1 text-xs text-muted-foreground">Also known as: {page.aka.join(", ")}</p> : null}</div>}
          {sections.length > 0 ? sections.map((s, i) => <details key={`${s.h}-${i}`} className="rounded-xl border border-border bg-card p-4"><summary className="cursor-pointer list-none pr-6 font-serif text-lg font-bold marker:hidden">{s.h}<span className="float-right text-xs font-semibold text-primary">Expand</span></summary>{s.p && <div className="mt-3"><TextBlock value={s.p}/></div>}{s.b?.length ? <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground/85">{s.b.map((b, j) => <li key={j}>{b}</li>)}</ul> : null}{s.t?.length ? <dl className="mt-3 space-y-3">{s.t.map((t,j)=><div key={j}><dt className="font-semibold">{t.a}</dt><dd className="text-sm leading-relaxed text-muted-foreground">{t.b}</dd></div>)}</dl> : null}</details>) : !loading && <p className="text-sm text-muted-foreground">No full write-up is published yet. Use the basics or clinical teaching modes, or open the linked site resources below.</p>}
          {page?.exam?.length ? <div className="rounded-xl border border-border p-4"><h3 className="font-serif text-lg font-bold">Examination essentials</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed">{page.exam.map((x,i)=><li key={i}>{x}</li>)}</ul></div> : null}          {!isComprehensiveTopicPage(page) && <div className="rounded-xl border border-primary/25 bg-primary/5 p-4"><h3 className="font-serif text-lg font-bold">Complete this topic with Ompath AI</h3><p className="mt-1 text-sm text-muted-foreground">The published notes do not yet cover every revision section. Generate a full MBChB lesson using the available site content as context.</p><button type="button" onClick={() => void askMode("comprehensive")} disabled={aiBusy} className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">{aiBusy ? "Preparing full notes…" : "Generate comprehensive notes"}</button></div>}
          {aiText && <div className="rounded-xl border border-border p-4"><h3 className="font-serif text-lg font-bold">Ompath AI supplementary revision</h3><div className="note-body mt-2 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: aiHtml }} /></div>}{page?.whenToSeekHelp?.length ? <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4"><h3 className="font-serif text-lg font-bold text-rose-700">Red flags and urgent features</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed">{page.whenToSeekHelp.map((x,i)=><li key={i}>{x}</li>)}</ul></div> : null}
          {(page?.deep?.facts?.length || page?.deep?.mnemonics?.length || page?.deep?.mistakes?.length) ? <div className="rounded-xl border border-border p-4"><h3 className="font-serif text-lg font-bold">High-yield revision points</h3>{page.deep?.facts?.length ? <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed">{page.deep.facts.map((x,i)=><li key={"f"+i}>{x}</li>)}</ul> : null}{page.deep?.mnemonics?.map((m,i)=><p key={"m"+i} className="mt-3 text-sm"><strong>{m.n}:</strong> {m.t}</p>)}{page.deep?.mistakes?.length ? <div className="mt-3"><strong className="text-sm">Common mistakes</strong><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{page.deep.mistakes.map((x,i)=><li key={"e"+i}>{x}</li>)}</ul></div> : null}</div> : null}
        </>
      )}

      {(mode === "basics" || mode === "clinical" || mode === "cases" || mode === "comparison") && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="font-serif text-lg font-bold">{mode === "basics" ? "Teach me from the foundations" : mode === "clinical" ? "Clinical application" : mode === "comparison" ? "Differential diagnosis comparison" : "Clinical case practice"}</h3>
          {aiBusy ? <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/>Ompath AI is preparing this lesson…</div> : aiText ? <div className="note-body mt-3 text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: aiHtml }} /> : <button type="button" onClick={() => void askMode(mode)} className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Generate with Ompath AI</button>}
          {!aiBusy && aiText && <button type="button" onClick={() => void askMode(mode)} className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-primary"><RefreshCw className="h-3.5 w-3.5"/> Regenerate explanation</button>}
        </div>
      )}

      {mode === "comparison" && related.length > 0 && <div className="space-y-2"><h3 className="font-serif text-lg font-bold">Open a related topic</h3>{related.slice(0,6).map((r) => <button key={r.s} type="button" onClick={() => topicPeek.openRevision(r.s, { category, question: "Compare " + name + " with " + r.n + "." })} className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-left"><span className="text-sm font-semibold">{r.n}</span><ChevronRight className="h-4 w-4 text-muted-foreground"/></button>)}</div>}

      {mode === "cases" && cases.length > 0 && <div className="space-y-3">{cases.map((c,i)=><article key={i} className="rounded-xl border border-border p-4"><h3 className="font-semibold">Clinical case {i+1}</h3><p className="mt-2 text-sm leading-relaxed">{c.v}</p>{c.qs.map((q,j)=><details key={j} className="mt-3 rounded-lg bg-muted/50 p-3"><summary className="cursor-pointer text-sm font-semibold">{q.q}</summary><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{q.a}</p></details>)}</article>)}</div>}

      {mode === "flashcards" && <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between text-xs text-muted-foreground"><span>Card {Math.min(cardIndex+1,cards.length)} of {cards.length}</span><span>Active recall</span></div>{cards.length ? <><button type="button" onClick={() => setShowCardAnswer((v)=>!v)} className="mt-3 min-h-36 w-full rounded-xl bg-muted/60 p-5 text-left"><p className="text-xs font-bold uppercase tracking-wider text-primary">{showCardAnswer ? "Answer" : "Question"}</p><p className="mt-2 whitespace-pre-wrap text-base font-semibold leading-relaxed">{showCardAnswer ? cards[cardIndex]?.a : cards[cardIndex]?.q}</p></button><div className="mt-3 flex justify-between gap-2"><button type="button" onClick={() => {setCardIndex((i)=>Math.max(0,i-1));setShowCardAnswer(false);}} disabled={cardIndex===0} className="rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-40">Previous</button><button type="button" onClick={() => {setCardIndex((i)=>Math.min(cards.length-1,i+1));setShowCardAnswer(false);}} disabled={cardIndex>=cards.length-1} className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-40">Next</button></div>{showCardAnswer && <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { const next = { ...cardMarks, [cardIndex]: "known" as const }; setCardMarks(next); try { localStorage.setItem("ompath_topic_cards_" + slug, JSON.stringify(next)); } catch { /* best effort */ } }} className="rounded-full border border-emerald-500/40 px-3 py-2 text-xs font-bold text-emerald-700">I knew this</button><button type="button" onClick={() => { const next = { ...cardMarks, [cardIndex]: "again" as const }; setCardMarks(next); try { localStorage.setItem("ompath_topic_cards_" + slug, JSON.stringify(next)); } catch { /* best effort */ } void schedule(); }} className="rounded-full border border-amber-500/40 px-3 py-2 text-xs font-bold text-amber-700">Review again</button><span className="self-center text-[11px] text-muted-foreground">{cardMarks[cardIndex] === "known" ? "Marked as known" : cardMarks[cardIndex] === "again" ? "Added to review" : "Rate your recall"}</span></div>}</> : <p className="mt-3 text-sm text-muted-foreground">Flashcards will appear when this topic has viva or revision questions.</p>}</div>}

      {mode !== "flashcards" && visuals.length > 0 && <div><h3 className="mb-2 flex items-center gap-2 font-serif text-lg font-bold"><ImageIcon className="h-4 w-4 text-primary"/> Medical pictorials</h3><div className="grid grid-cols-2 gap-3">{visuals.slice(0,8).map((image,i)=><article key={image.u+i} className="overflow-hidden rounded-xl border border-border bg-card"><button type="button" onClick={() => setSelectedVisual(image)} className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><img src={image.u} alt={image.title} loading="lazy" className="h-32 w-full bg-white object-contain"/><span className="block p-2 text-xs font-medium leading-snug">{image.title}</span><span className="block px-2 pb-2 text-[10px] leading-snug text-muted-foreground">Tap to enlarge</span></button>{image.page && <a href={image.page} target="_blank" rel="noreferrer" className="block border-t border-border px-2 py-2 text-[10px] font-semibold text-primary">Image source and licence</a>}</article>)}</div></div>}

      {mode !== "flashcards" && practiceQuestions.length ? <div className="space-y-3"><h3 className="font-serif text-lg font-bold">Related practice questions</h3>{practiceQuestions.slice(0,12).map((q,i)=><article key={i} className="rounded-xl border border-border p-3"><p className="text-sm font-semibold">{q.q}</p><div className="mt-2 space-y-1">{q.o.map((o,j)=><p key={j} className="text-sm text-muted-foreground">{String.fromCharCode(65+j)}. {o}</p>)}</div><button type="button" onClick={()=>setRevealed((v)=>({...v,[i]:!v[i]}))} className="mt-2 text-xs font-bold text-primary">{revealed[i]?"Hide answer":"Reveal answer"}</button>{revealed[i]&&<p className="mt-2 text-sm leading-relaxed"><strong>Answer: {String.fromCharCode(65+q.a)}.</strong> {q.o[q.a]} {q.e}</p>}</article>)}</div> : null}

      

      {mode !== "flashcards" && !topic?.src?.length && topic?.snip?.length ? <div><h3 className="mb-2 font-serif text-lg font-bold">Related notes from the OmpathStudy library</h3><div className="space-y-2">{topic.snip.slice(0,8).map((n,i)=><a key={n.u+i} href={n.u} className="block rounded-xl border border-border p-3"><strong className="text-sm">{n.t}</strong><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{n.s}</p></a>)}</div></div> : null}
      {mode !== "flashcards" && topic?.src?.length ? <div><h3 className="mb-2 font-serif text-lg font-bold">Existing OmpathStudy notes and articles</h3><div className="divide-y divide-border rounded-xl border border-border">{topic.src.slice(0,12).map((s,i)=><a key={s.u+i} href={s.u} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-muted/40"><span><span className="block font-semibold">{s.t}</span><span className="text-xs text-muted-foreground">{s.n || s.k}</span></span><ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground"/></a>)}</div></div> : null}

      {mode !== "flashcards" && topic?.es?.length ? <div><h3 className="mb-2 font-serif text-lg font-bold">Related written questions</h3><div className="space-y-2">{topic.es.slice(0,10).map((e,i)=><a key={e.u+i} href={e.u} className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"><span>{e.q}<span className="block text-xs text-muted-foreground">{e.k != null ? e.k + " marks" : "Written question"}</span></span><ExternalLink className="h-4 w-4"/></a>)}</div></div> : null}
      {mode !== "flashcards" && topic?.rx && <button type="button" onClick={() => topicPeek.openDrug(topic.rx!.id)} className="flex w-full items-center justify-between rounded-xl border border-border p-3 text-left"><span><strong className="block text-sm">Related medicines: {topic.rx.name}</strong><span className="text-xs text-muted-foreground">{topic.rx.first.join(" · ")}</span></span><ChevronRight className="h-4 w-4"/></button>}
      {mode !== "flashcards" && topic?.sets?.length ? <div><h3 className="mb-2 font-serif text-lg font-bold">MCQs and written papers</h3><div className="space-y-2">{topic.sets.slice(0,10).map((s,i)=><a key={s.u+i} href={s.u} className="flex items-center justify-between rounded-xl border border-border p-3 text-sm font-semibold"><span>{s.t}<span className="block text-xs font-normal text-muted-foreground">{s.k === "mcq" ? "MCQ bank" : "Written paper"}</span></span><ChevronRight className="h-4 w-4"/></a>)}</div></div> : null}

      {mode !== "flashcards" && page?.faq?.length ? <div><h3 className="mb-2 font-serif text-lg font-bold">Frequently tested concepts</h3>{page.faq.slice(0,10).map((f,i)=><details key={i} className="rounded-xl border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">{f.q}</summary><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p></details>)}</div> : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
        <div><p className="text-sm font-semibold">Keep this topic in your revision plan</p><p className="text-xs text-muted-foreground">{user ? "Schedule spaced reviews at 1, 3, 7, 14 and 30 days." : "Sign in to sync spaced reviews across devices; guests can save a local reminder."}</p></div>
        <button type="button" onClick={schedule} className="inline-flex items-center gap-2 rounded-full border border-primary/30 px-4 py-2 text-xs font-bold text-primary">{scheduled ? <Check className="h-4 w-4"/> : <CalendarClock className="h-4 w-4"/>}{scheduled ? (user ? "Reviews scheduled" : "Reminder saved") : (user ? "Schedule spaced reviews" : "Save reminder")}</button>
      </div>
      {page?.reviewed === false && <p className="text-xs text-muted-foreground">Clinical safety: verify drug doses, thresholds and treatment recommendations against current local guidelines and your course references.</p>}
    </section>
    <Dialog open={Boolean(selectedVisual)} onOpenChange={(open) => !open && setSelectedVisual(null)}>
      <DialogContent className="max-h-[92dvh] w-[94vw] max-w-4xl overflow-y-auto">
        <DialogHeader><DialogTitle>{selectedVisual?.title ?? "Medical image"}</DialogTitle><DialogDescription>Educational visual for this topic. Check the source and licence before reuse.</DialogDescription></DialogHeader>
        {selectedVisual && <img src={selectedVisual.u} alt={selectedVisual.title} className="max-h-[68dvh] w-full rounded-xl bg-white object-contain" />}
        {selectedVisual && <p className="text-xs text-muted-foreground">{selectedVisual.credit} · {selectedVisual.licence}</p>}
        {selectedVisual?.page && <a href={selectedVisual.page} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary hover:underline">Open image source</a>}
      </DialogContent>
    </Dialog>
    </>
  );
}
