import { isNeonAdmin } from "./neonAdmin.js";
import { supabaseAiEnv } from "./supabaseAiEnv.js";
import { askModel, askGeminiModel, askGrokModel, askGroqModel } from "../../supabase/functions/_shared/topicAi.js";
import { formatArticleBlueprint, getArticleBlueprint } from "./articleBlueprint.js";
import { checkContent } from "../../supabase/functions/_shared/contentCheck.js";
import { placeNewQuestions } from "../../supabase/functions/_shared/mcqPositions.js";
import { reviewEssayPaper } from "./essayReview.js";

const UNIT_CATEGORIES = [
  "Pathology","General Pathology","Basic Pharmacology II","Pharmacology","Hematopathology",
  "Research Methodology and Proposal Writing","Endocrine and Metabolic Pathology","Chemical Pathology",
  "Respiratory System Pathology","Junior Clerkship/Practicals in General Pathology I","Gastrointestinal Pathology",
  "Female Reproductive System Pathology","Cardiovascular System Pathology"
];
const bodyOf = (v) => typeof v === "string" ? JSON.parse(v || "{}") : v || {};
const cleanHeading = (v) => String(v || "").replace(/^#+\s*/,"").replace(/^\*+|\*+$/g,"").replace(/^"|"$/g,"").replace(/\s+/g," ").trim();
const compact = (v) => String(v || "").replace(/\s+/g," ").trim();
function clipNotes(notes,max=28000) {
  const value=String(notes||"").trim();
  if(value.length<=max)return value;
  const h=Math.floor(max*.5),m=Math.floor(max*.2),t=max-h-m,mid=Math.floor(value.length/2)-Math.floor(m/2);
  return value.slice(0,h)+"\n\n[... middle excerpt ...]\n\n"+value.slice(Math.max(0,mid),Math.max(0,mid)+m)+"\n\n[... ending excerpt ...]\n\n"+value.slice(-t);
}
function inferCategory(notes) {
  const n=notes.toLowerCase();
  if(/pharmacology|drug|dose|receptor/.test(n))return "Pharmacology";
  if(/hemat|blood film|anaemia|anemia/.test(n))return "Hematopathology";
  if(/gastro|liver|hepatic|intestinal/.test(n))return "Gastrointestinal Pathology";
  if(/respir|lung|bronch|asthma/.test(n))return "Respiratory System Pathology";
  if(/cardio|heart|myocard|vascular/.test(n))return "Cardiovascular System Pathology";
  if(/endocr|thyroid|adrenal|pituitary/.test(n))return "Endocrine and Metabolic Pathology";
  if(/female|ovary|uter|cervix/.test(n))return "Female Reproductive System Pathology";
  if(/pathology|histopath|lesion/.test(n))return "Pathology";
  return "Uncategorized";
}
function normalizeArticleOutput(raw) {
  const cleaned=String(raw||"").replace(/\x60{3}[\s\S]*?\x60{3}/g,"").trim();
  const lines=cleaned.split("\n");
  const firstIndex=lines.findIndex((x)=>x.trim());
  const first=lines[firstIndex]||"Study Article";
  const title=cleanHeading(first)||"Study Article";
  let body=lines.filter((_,i)=>i!==firstIndex).join("\n").trim().replace(/^#\s+/gm,"## ");
  const sections=body.split(/(?=^##\s+)/m).filter((x)=>x.trim());
  const sectionMap={};
  for(const section of sections){
    const match=section.match(/^##\s+([^\n]+)\n?([\s\S]*)$/);
    if(match)sectionMap[cleanHeading(match[1]).toLowerCase()]=String(match[2]||"").trim();
  }
  const summary=sectionMap.summary||"";
  const keyPoints=sectionMap["key points"]||"";
  const detailed=sectionMap["detailed notes"]||sections.filter((x)=>!/^##\s+(summary|key points|practice questions|exam questions)\b/i.test(x)).join("\n\n").trim()||body;
  const practice=sectionMap["practice questions"]||sectionMap["exam questions"]||"";
  if(summary&&keyPoints&&detailed&&practice)return {title,content:body};
  const paragraphs=body.split(/\n\s*\n/).map((x)=>x.trim()).filter(Boolean);
  const summaryText=summary||paragraphs[0]||"";
  const keyText=keyPoints||paragraphs.flatMap((p)=>p.split(/(?<=[.!?])\s+/)).map((x)=>x.trim()).filter((x)=>x.length>35).slice(0,8).map((x)=>"- "+x).join("\n");
  const parts=["## Summary",summaryText,"","## Key Points",keyText||"- Key points should be derived from the detailed notes.","","## Detailed Notes",detailed];
  if(practice)parts.push("","## Practice Questions",practice);
  return {title,content:parts.join("\n")};
}
function parseMcqs(raw,count) {
  const match=String(raw||"").match(/\[[\s\S]*\]/);
  if(!match)throw new Error("Could not parse the MCQ array.");
  const parsed=JSON.parse(match[0]);
  if(!Array.isArray(parsed))throw new Error("MCQ output was not an array.");
  const cleaned=parsed.map((item)=>{
    if(!item?.question||!Array.isArray(item.options)||item.options.length<2)return null;
    const question=compact(item.question),options=item.options.slice(0,6).map(compact);
    const correct=Number.isInteger(item.correct_answer)?Math.min(Math.max(item.correct_answer,0),options.length-1):0;
    return question?{question,options:options.map(x=>x.replace(/\s+—\s+related\s+(?:option|finding)$/i,"").slice(0,140)),correct_answer:correct,correct_answer_text:options[correct],explanation:compact(item.explanation)}:null;
  }).filter(Boolean);
  const seen=new Set(),unique=cleaned.filter((q)=>{const k=q.question.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();if(seen.has(k))return false;seen.add(k);return true;});
  return placeNewQuestions(unique.slice(0,count));
}
function parseEssays(raw) {
  const match=String(raw||"").match(/\{[\s\S]*\}/);
  if(!match)throw new Error("Could not parse written questions.");
  const data=JSON.parse(match[0]);
  const saqs=Array.isArray(data.saqs)?data.saqs.filter(q=>q?.question&&(q.model_answer||q.answer)).map(q=>({question:compact(q.question),answer:compact(q.model_answer||q.answer),marks:Number(q.marks)||5})):[];
  const laqs=Array.isArray(data.laqs)?data.laqs.filter(q=>q?.question&&(q.model_answer||q.answer)).map(q=>({question:compact(q.question),answer:compact(q.model_answer||q.answer),marks:Number(q.marks)||20})):[];
  return {saqs,laqs};
}
const parseJson = (raw) => { const m=String(raw||"").match(/\{[\s\S]*\}/); if(!m)throw new Error("The AI did not return valid JSON."); return JSON.parse(m[0]); };
async function callAI(messages,env,{plain=false,maxTokens=6000,timeoutMs=60000}={}) {
  const prompt=messages.map(m=>String(m.role||"user").toUpperCase()+":\n"+String(m.content||"")).join("\n\n");
  const out=await askModel(prompt,{env,plain,maxTokens,timeoutMs});
  if(!out?.text?.trim())throw new Error("Supabase AI returned an empty response.");
  return out.text;
}
function articleCoverageIssues(article, blueprint) {
  const content=String(article.content||"");
  const words=content.trim().split(/\s+/).filter(Boolean).length;
  const sections=(content.match(/^#{2,4}\s+\d+[\.)]?\s+.+/gm)||[]).length;
  const questions=(content.match(/^#{3,4}\s*(?:Question|Q)\s*\d+/gim)||[]).length;
  const questionBlocks=content.split(/^#{3,4}\s*(?:Question|Q)\s*\d+[^\n]*\n/gim).slice(1);
  const answeredQuestions=questionBlocks.filter((block)=>/\*\*Answer:?\*\*|(?:^|\n)\s*Answer:/i.test(block)&&/\*\*Explanation:?\*\*|(?:^|\n)\s*Explanation:/i.test(block)).length;
  const missing=[];
  if(words<blueprint.minimumWords)missing.push(words+" words; minimum "+blueprint.minimumWords);
  if(sections<blueprint.minimumSections)missing.push(sections+" numbered sections; minimum "+blueprint.minimumSections);
  if(questions<blueprint.minimumQuestions)missing.push(questions+" question headings; minimum "+blueprint.minimumQuestions);
  if(answeredQuestions<blueprint.minimumQuestions)missing.push(answeredQuestions+" fully answered questions; minimum "+blueprint.minimumQuestions);
  if(!missing.length)return [];
  return [{
    severity:"medium",
    where:"subject-specific article coverage",
    problem:"The "+blueprint.scope+" "+blueprint.domain+" article is incomplete: "+missing.join(", ")+".",
    fix:"Complete the subject blueprint areas: "+blueprint.requiredAreas.join("; ")+". Add "+blueprint.questionRange+" genuine, topic-specific questions with answers and explanations. Do not invent generic placeholder questions."
  }];
}

async function generateReviewedArticle(messages,customTitle,env,blueprint,initialProvider="grok") {
  const base=messages.map((m)=>String(m.role).toUpperCase()+":\n"+String(m.content||"")).join("\n\n");
  const generated=initialProvider==="grok"
    ? await askGrokModel(base,{env,plain:true,maxTokens:8500,timeoutMs:65000})
    : initialProvider==="groq"
      ? await askGroqModel(base,{env,plain:true,maxTokens:8500,timeoutMs:65000})
      : (()=>{throw new Error("Unsupported medical article draft provider.");})();
  let article=normalizeArticleOutput(generated.text);
  if(customTitle)article.title=customTitle;
  let lastReview=null;
  for(let round=0;round<=2;round++){
    const clinical=await checkContent({title:article.title,kind:"medical education article",text:article.content,env,timeoutMs:55000,coveragePlan:formatArticleBlueprint(blueprint)});
    const coverage=articleCoverageIssues(article,blueprint);
    const issues=[...(clinical.issues||[]),...coverage];
    lastReview=clinical;
    if(!issues.length){
      return {...article,aiReview:{status:"passed",generator:initialProvider==="grok"?(generated.model||"Grok (xAI)"):(generated.model||"Groq"),editor:"Gemini",reviewer:clinical.model||"Gemini",reviewedAt:clinical.at,fixRounds:round,subject:blueprint.domain,scope:blueprint.scope}};
    }
    if(round===2){
      throw new Error("Gemini review held the article after two correction rounds: "+issues.map((x)=>x.where+": "+x.problem).join(" | ").slice(0,650));
    }
    const repairPrompt=[
      "You are Gemini, the independent medical education editor and proofreader. The initial draft was written by "+(initialProvider==="grok"?"Grok (xAI)":"Groq")+". Correct and improve it.",
      "Preserve accurate material, the author's intended scope, useful tables and every Markdown image. Do not invent doses, thresholds, references, statistics or guideline recommendations.",
      "Apply this subject blueprint: "+formatArticleBlueprint(blueprint),
      "Correct these verified clinical and coverage findings:",
      ...issues.map((x,i)=>(i+1)+". ["+x.severity+"] "+x.where+": "+x.problem+" Correct/add: "+x.fix),
      "Return the complete corrected article in Markdown, not a summary or change list. Keep the title on the first line. Include Summary, Key Points, Detailed Notes and genuine Practice Questions appropriate to the topic scope. Format every question with a heading such as ### Question 1, followed by **Answer:** and **Explanation:** sections.",
      "Original Grok article:",
      article.title+"\n\n"+article.content
    ].join("\n\n");
    const revised=await askGeminiModel(repairPrompt,{env,plain:true,maxTokens:9500,timeoutMs:65000});
    article=normalizeArticleOutput(revised.text);
    if(customTitle)article.title=customTitle;
  }
  throw new Error("Gemini review did not approve this article: "+String(lastReview?.issues?.[0]?.problem||"unresolved quality gate"));
}

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if(req.method==="OPTIONS")return res.status(204).end();
  if(req.method!=="POST")return res.status(405).json({error:"POST only."});
  try {
    const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
    if(!(await isNeonAdmin(token)))return res.status(403).json({error:"Administrator access required."});
    const body=bodyOf(req.body),notes=body.notes;
    if(typeof notes!=="string"||!notes.trim())return res.status(400).json({error:"Notes must be a non-empty string."});
    const type=String(body.type||"flashcards"),customTitle=String(body.title||"").slice(0,140);
    const cardCount=Math.min(Math.max(Number(body.count)||20,5),100);
    const safe=clipNotes(notes),env=supabaseAiEnv(req);
    let messages=[],raw="";

    if(type==="review-mcqs") {
      let questions;
      try { questions = JSON.parse(safe); } catch { return res.status(400).json({ validated: false, error: "Question payload is not valid JSON." }); }
      if (!Array.isArray(questions) || questions.length < 1 || questions.length > 100) {
        return res.status(400).json({ validated: false, error: "Provide between 1 and 100 questions for review." });
      }
      const reviewText = questions.map((question, index) => "## Question " + (index + 1) + "\n" + JSON.stringify(question)).join("\n\n");
      const review = await checkContent({
        title: customTitle || "Medical question bank",
        kind: "medical examination MCQs and written questions",
        text: reviewText,
        env,
        timeoutMs: 45000,
      });
      if (!review.validated || !review.model) {
        return res.status(422).json({ validated: false, issues: review.issues || [], reviewModel: review.model || null });
      }
      return res.status(200).json({ validated: true, reviewModel: review.model, reviewedAt: review.at });
    }

    if(type==="categorize") {
      const prompt="Categorize these medical notes into ONE best unit from this exact list: "+UNIT_CATEGORIES.join("; ")+". Return only the exact category name, no explanation.\n\n"+safe.slice(0,5000);
      try { const value=(await callAI([{role:"user",content:prompt}],env,{plain:true,maxTokens:80})).trim().replace(/^"|"$/g,""); const exact=UNIT_CATEGORIES.find(c=>c.toLowerCase()===value.toLowerCase()); if(exact)return res.status(200).json({category:exact}); } catch {}
      return res.status(200).json({category:inferCategory(safe)});
    }
    if(type==="essay-qa") {
      messages=[{role:"system",content:"You are a medical examiner. Create exam-style written questions. Return ONLY JSON: {\"saqs\":[{\"question\":\"...\",\"model_answer\":\"...\",\"marks\":5}],\"laqs\":[{\"question\":\"...\",\"model_answer\":\"...\",\"marks\":20}]}. Create exactly six SAQs of 5 marks and one LAQ of 20 marks. Answers should be clinically structured and concise. No markdown."},{role:"user",content:safe}];
      const draft=await askGroqModel(messages.map(m=>String(m.role).toUpperCase()+":\n"+m.content).join("\n\n"),{env,plain:true,maxTokens:7000,timeoutMs:55000});
      const essays=parseEssays(draft.text);
      const review=await reviewEssayPaper({unit:customTitle||"Medical written examination",essays,env});
      if(!review.validated)return res.status(422).json({validated:false,error:"Written questions did not pass independent Gemini clinical review.",issues:review.issues||[]});
      return res.status(200).json({...essays,aiReview:{status:"passed",generator:draft.model,reviewer:review.model,reviewedAt:review.at}});
    }
    if(type==="publish-format") {
      messages=[{role:"system",content:"You are a fast medical publishing formatter. Return ONLY JSON: {\"title\":\"...\",\"content\":\"...\",\"tags\":[\"...\"],\"meta_title\":\"...\",\"meta_description\":\"...\",\"university\":\"Mount Kenya University\",\"school\":\"School of Medicine\",\"unit\":\"...\",\"exam_type\":\"...\",\"exam_year\":\"...\"}. Fix format only; do not rewrite academic meaning, shorten or remove questions, images or tables. Preserve MKU when present. Use clean markdown, 4-8 concise tags, and never invent exam details."},{role:"user",content:"Title: "+customTitle+"\n\nContent:\n"+safe}];
      raw=await callAI(messages,env,{maxTokens:7000});
      try { return res.status(200).json(parseJson(raw)); } catch { const n=normalizeArticleOutput(raw); return res.status(200).json({...n,tags:["mku"],university:"Mount Kenya University",school:"School of Medicine"}); }
    }
    if(type==="story-format") {
      messages=[{role:"system",content:"You are a light-touch story formatter. Return ONLY JSON: {\"title\":\"...\",\"content\":\"...\",\"category\":\"...\"}. Preserve author's voice and meaning. Fix necessary grammar, paragraph breaks, headings, spacing and punctuation. Keep safe HTML if input uses HTML; otherwise use clean markdown. Do not add plot or details."},{role:"user",content:"Title: "+(customTitle||"Untitled")+"\n\nStory:\n"+safe.slice(0,15000)}];
      raw=await callAI(messages,env,{maxTokens:5000});
      try { return res.status(200).json(parseJson(raw)); } catch { return res.status(200).json({title:customTitle||"Untitled",content:notes,category:"Stories"}); }
    }
    if(type==="direct-article"||type==="article") {
      const category=String(body.category||inferCategory(safe)||"Uncategorized");
      const titleHint=customTitle||safe.split(/\r?\n/).map((x)=>cleanHeading(x)).find((x)=>x.length>2)?.slice(0,140)||"Medical study topic";
      const blueprint=getArticleBlueprint(titleHint,category);
      const wordRange=blueprint.scope==="focused"?"350 to 700":blueprint.scope==="standard"?"600 to 1,100":"900 to 1,600";
      const rolePrompt=type==="article"
        ? "Grok (xAI) is the initial article writer. Gemini will independently check the draft and make any necessary corrections before it is returned to the administrator."
        : "You are Gemini, the editor and proofreader. Refine the supplied draft, correct inaccuracies, add missing subject-specific context and improve explanations. Do not claim to be Grok or treat this as a new initial draft.";
      const systemPrompt=[
        "You are a senior medical educator writing accurate, comprehensive study material for medical students in Kenya and comparable settings.",
        rolePrompt,
        "Use this subject-aware blueprint and adapt it to the exact topic: "+formatArticleBlueprint(blueprint),
        "Use British spelling. Put a clear title on the first line. Then include ## Summary, ## Key Points, ## Detailed Notes with numbered subsections, and ## Practice Questions.",
        "Meet the blueprint minimums. Include "+blueprint.questionRange+" genuine topic-specific exam questions with correct answers and explanations. Format each as a heading such as ### Question 1, followed by **Answer:** and **Explanation:** sections. Never generate generic placeholder questions.",
        "Aim for "+wordRange+" meaningful words, expanding only when the topic requires it. Explain mechanisms and clinical reasoning, define specialist terms, preserve supplied tables and images, and do not pad.",
        "Do not fabricate facts, references, statistics, guideline recommendations or drug doses. Qualify uncertainty and distinguish established facts from context-dependent practice.",
        "Return Markdown only, no code fences and no JSON."
      ].join("\n\n");
      messages=[{role:"system",content:systemPrompt},{role:"user",content:(customTitle?"Title: "+customTitle+"\n\n":"")+"Category: "+category+"\n\nSource notes:\n"+safe}];
      if(type==="article") {
        const result=await generateReviewedArticle(messages,customTitle,env,blueprint);
        return res.status(200).json(result);
      }
      const result=await generateReviewedArticle(messages,customTitle,env,blueprint,"groq");
      return res.status(200).json(result);
    }
    if(type==="direct-mcqs"||type==="mcqs") {
      messages=[{role:"system",content:"You are a senior medical exam writer. Create EXACTLY "+cardCount+" clinically oriented MCQs. Return ONLY a JSON array with objects {\"question\":\"...\",\"options\":[\"A\",\"B\",\"C\",\"D\"],\"correct_answer\":0,\"explanation\":\"...\"}. Use four plausible options of similar length, exactly one best answer, no all/none of the above, clear clinical explanations. Spread correct positions naturally. Use accepted medical knowledge only."},{role:"user",content:"Create "+cardCount+" MCQs from these notes:\n\n"+safe}];
      const draft=await askGroqModel(messages.map(m=>String(m.role).toUpperCase()+":\n"+m.content).join("\n\n"),{env,plain:true,maxTokens:9000,timeoutMs:60000});
      const questions=parseMcqs(draft.text,cardCount);
      if(questions.length<Math.max(5,Math.floor(cardCount*0.5)))return res.status(422).json({validated:false,error:"The Groq writer returned too few valid MCQs."});
      const reviewText=questions.map((question,index)=>"## Question "+(index+1)+"\n"+JSON.stringify(question)).join("\n\n");
      const review=await checkContent({title:customTitle||"Medical question bank",kind:"medical examination MCQs",text:reviewText,env,timeoutMs:45000});
      if(!review.validated||!review.model)return res.status(422).json({validated:false,error:"MCQs did not pass independent Gemini clinical review.",issues:review.issues||[]});
      return res.status(200).json({questions,aiReview:{status:"passed",generator:draft.model,reviewer:review.model,reviewedAt:review.at}});
    }
    if(type==="direct-flashcards"||type==="flashcards") {
      messages=[{role:"system",content:"You are a medical flashcard writer. Return ONLY a JSON array [{\"question\":\"...\",\"answer\":\"...\"}]. Create up to "+cardCount+" high-yield non-repetitive cards grounded in the supplied notes. Each answer should be concise but explanatory."},{role:"user",content:safe}];
      const draft=await askGroqModel(messages.map(m=>String(m.role).toUpperCase()+":\n"+m.content).join("\n\n"),{env,plain:true,maxTokens:8000,timeoutMs:55000});
      const match=String(draft.text||"").match(/\[[\s\S]*\]/); if(!match)throw new Error("Failed to parse flashcards.");
      const parsed=JSON.parse(match[0]); if(!Array.isArray(parsed))throw new Error("Flashcards were not an array.");
      const cards=parsed.filter(x=>x?.question&&x?.answer).map(x=>({question:compact(x.question),answer:compact(x.answer)})).slice(0,cardCount);
      if(cards.length<5)return res.status(422).json({validated:false,error:"The Groq writer returned too few usable flashcards."});
      const reviewText=cards.map((card,index)=>"## Card "+(index+1)+"\n"+JSON.stringify(card)).join("\n\n");
      const review=await checkContent({title:customTitle||"Medical revision flashcards",kind:"medical revision flashcards",text:reviewText,env,timeoutMs:45000});
      if(!review.validated||!review.model)return res.status(422).json({validated:false,error:"Flashcards did not pass independent Gemini clinical review.",issues:review.issues||[]});
      return res.status(200).json(cards);
    }
    if(type==="generate-seo-meta") {
      messages=[{role:"system",content:"You are a medical SEO editor. Return ONLY JSON {\"meta_title\":\"...\",\"meta_description\":\"...\",\"slug\":\"...\"}. Title max 60 chars, description max 155 chars, slug lowercase hyphenated 3-6 words; do not invent clinical claims."},{role:"user",content:safe.slice(0,5000)}];
      raw=await callAI(messages,env,{maxTokens:700});
      return res.status(200).json(parseJson(raw));
    }
    if(type==="categorize-timetable") {
      messages=[{role:"system",content:"You are a medical curriculum organizer. Return ONLY JSON {\"categories\":[\"Year 1: Anatomy\",...]}. Detect year, normalize unit names, preserve semester if relevant, remove duplicates, sort by year then alphabetically."},{role:"user",content:safe.slice(0,10000)}];
      try { raw=await callAI(messages,env,{maxTokens:1500}); const result=parseJson(raw); if(Array.isArray(result.categories))return res.status(200).json(result); } catch {}
      const categories=safe.split("\n").map(x=>x.trim().replace(/^[-•*\d.)\]]+\s*/,"")).filter(x=>x.length>2);
      return res.status(200).json({categories:[...new Set(categories)]});
    }
    if(type==="moderate-story"||type==="moderate-and-fix-story") {
      const fix=type==="moderate-and-fix-story";
      messages=[{role:"system",content:fix?"You are a story editor and moderator. Reject spam, gibberish, offensive or non-story content. If approved, fix grammar and punctuation while preserving the author's voice and safe HTML. Return ONLY JSON: {\"rejected\":true,\"reason\":\"...\"} or {\"approved\":true,\"category\":\"Stories\",\"title\":\"...\",\"content\":\"...\"}.":"You moderate story submissions. Reject spam, gibberish, offensive or non-story content; accept reflections, medical experiences, creative writing, poems and essays. Return ONLY JSON {\"approved\":true,\"category\":\"Stories\",\"reason\":\"\"} or {\"rejected\":true,\"reason\":\"...\"}."},{role:"user",content:"Title: "+(customTitle||"Untitled")+"\n\nContent:\n"+safe.slice(0,15000)}];
      raw=await callAI(messages,env,{maxTokens:3500});
      return res.status(200).json(parseJson(raw));
    }
    if(type==="expand-story") {
      messages=[{role:"system",content:"You are a creative writing editor. Expand the story while preserving the author's voice and core message. Add vivid descriptions and dialogue only where they fit. Output first line title, blank line, then full story. Use paragraphs and markdown; do not alter the central meaning."},{role:"user",content:(customTitle?"Title: "+customTitle+"\n\n":"")+safe}];
      raw=await callAI(messages,env,{plain:true,maxTokens:9000});
      const lines=raw.trim().split("\n");
      return res.status(200).json({title:cleanHeading(lines[0]||customTitle||"Untitled Story"),content:lines.slice(1).join("\n").trim()});
    }
    return res.status(400).json({error:"Unsupported content generation type: "+type});
  } catch(error) {
    console.error("[generate-content] failed",String(error).slice(0,240));
    return res.status(502).json({error:"Ompath AI could not complete this content task. Please retry."});
  }
}
