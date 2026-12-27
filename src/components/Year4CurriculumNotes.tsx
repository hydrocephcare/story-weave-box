import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { resourcePath, type UnitResource } from "@/lib/academic";
import type { CourseOutline, OutlineItem } from "@/data/courseOutlines";
import { IMED_DISEASE_THEORY } from "@/data/imedDiseaseTheory";
import { YEAR4_ROTATION_THEORY, type RotationTheory } from "@/data/year4RotationTheory";
import { IMED_FOUNDATION_NOTES, type ImedFoundationNote } from "@/data/imedFoundationNotes";
import { ROTATION_FOUNDATION_NOTES, type RotationFoundationNote } from "@/data/year4FoundationNotes";

type DiseaseTheory = RotationTheory | {
  id:string; system:string; name:string; definition:string; causes:string[]; mechanism:string;
  presentation:string[]; investigations:string[]; management:string[]; complications:string[]; viva:string;
};

const norm=(v:string)=>v.toLowerCase()
  .replace(/pulmonary tuberculosis/g,"tuberculosis").replace(/acute kidney injury/g,"aki")
  .replace(/chronic kidney disease/g,"ckd").replace(/ischaemic heart disease/g,"acute coronary syndrome")
  .replace(/venous thromboembolism.*pulmonary embolism/g,"pulmonary embolism")
  .replace(/&/g," and ").replace(/[^a-z0-9]+/g," ").trim();

function rotationFor(outline: CourseOutline) {
  const id=outline.id.toLowerCase();
  if(id.includes("internal-medicine")) return "medicine";
  if(id.includes("obstetrics")) return "obgyn";
  if(id.includes("paediatrics")) return "paeds";
  if(id.includes("psychiatry")) return "psychiatry";
  if(id.includes("surgery")) return "surgery";
  return null;
}

function score(topic:string,name:string){
  const a=norm(topic), b=norm(name);
  if(!a||!b) return 0;
  if(a===b) return 100;
  if(a.includes(b)||b.includes(a)) return Math.min(a.length,b.length);
  const aw=new Set(a.split(" ").filter(x=>x.length>2)), bw=new Set(b.split(" ").filter(x=>x.length>2));
  let n=0; aw.forEach(w=>{if(bw.has(w)) n++});
  return n>=2?n:0;
}

type Foundation = ImedFoundationNote | RotationFoundationNote;

function findFoundation(item:OutlineItem, outline?:CourseOutline): Foundation|null {
  const wanted=norm(item.title);
  const rotation=outline ? rotationFor(outline) : null;
  // IMED foundations must never leak into another rotation merely because a title is similar.
  if(rotation==="medicine"){
    const imed=IMED_FOUNDATION_NOTES.find(n=>norm(n.topic)===wanted);
    if(imed) return imed;
  }
  const aliases:Record<string,Record<string,string>>={
    paeds:{"shock":"paediatric shock"},
    psychiatry:{"mental state examination":"mental state examination mse","mental status examination":"mental state examination mse","biopsychosocial formulation":"introduction to psychopathology ii and biopsychosocial formulation"},
  };
  const target=aliases[rotation || ""]?.[wanted] || wanted;
  return ROTATION_FOUNDATION_NOTES.find(n=>n.rotation===rotation && norm(n.topic)===target) || null;
}

function findTheory(outline:CourseOutline,item:OutlineItem): DiseaseTheory|null {
  const rotation=rotationFor(outline);
  const pool:DiseaseTheory[] = rotation==="medicine"
    ? [...IMED_DISEASE_THEORY, ...YEAR4_ROTATION_THEORY.filter(x=>x.rotation==="medicine")]
    : YEAR4_ROTATION_THEORY.filter(x=>x.rotation===rotation);
  let best:DiseaseTheory|null=null, bestScore=0;
  for(const t of pool){const s=score(item.title,t.name); if(s>bestScore){best=t;bestScore=s;}}
  return bestScore>=2?best:null;
}


// Outline topics whose wording differs from the full note that covers them.
const NOTE_ALIASES:Record<string,string>={
  "gi bleeding":"upper gastrointestinal bleeding","hernias and strangulation":"abdominal wall hernias",
  "haemorrhagic shock":"trauma management","abdominal trauma":"trauma management","abcde trauma assessment":"trauma management",
  "spinal injury":"spinal cord injury","renal colic":"urolithiasis","scrotal swelling":"testicular torsion","lump examination":"neck masses",
  "consent":"pre operative management","pain control":"post operative care","post operative review":"post operative care",
  "post operative bleeding":"post operative care","atelectasis and pneumonia":"post operative care","ileus":"intestinal obstruction",
  "anastomotic leak":"fistulas","sepsis":"surgical critical care","vte prophylaxis":"pre operative management",
  "antibiotic prophylaxis":"surgical site infections","nutrition":"nutritional support","perforated viscus":"peptic ulcer","peritonitis":"acute abdomen",
  "cholecystitis and cholangitis":"gallstones","surgical site infection":"surgical site infections","necrotising soft tissue infection":"necrotising fasciitis",
  "stomas and drains":"stomas","thyroid swelling":"thyroid disorders","breast lump and triple assessment":"breast lumps","breast cancer":"breast lumps",
  "haematuria and bladder cancer":"haematuria","acute abdomen examination":"acute abdomen","haemorrhoids":"anorectal","anal fissure":"anorectal",
  "fractures and neurovascular examination":"compartment syndrome","wound dehiscence":"wound healing","wound and ulcer examination":"wound healing",
  "surgical fluids and electrolytes":"surgical critical care","mesenteric ischaemia red flags":"intestinal obstruction","deep vein thrombosis and surgical vte":"varicose veins",
};
function findArticle(item:OutlineItem, articles:UnitResource[]):UnitResource|null{
  const t=norm(item.title); const w=norm(NOTE_ALIASES[t]||t);
  let best:UnitResource|null=null, bs=0;
  for(const a of articles){
    const n=norm(a.title);
    let sc=0;
    if(n.includes(w)) sc=100+w.length;
    else { const s2=score(item.title,a.title); if(s2>=2) sc=s2; }
    if(sc>bs){best=a;bs=sc;}
  }
  return bs>0?best:null;
}

function List({title,items}:{title:string;items:string[]}){
  if(!items.length)return null;
  return <div><h5 className="text-[15px] font-semibold text-foreground">{title}</h5>
    <ul className="mt-1 space-y-1 text-[15px]">{items.map((x,i)=><li key={i} className="ml-5 list-disc">{x}</li>)}</ul></div>;
}

function TheoryBody({theory}:{theory:DiseaseTheory}){
  const imed="causes" in theory;
  return <div className="mt-3 grid gap-5 sm:grid-cols-2">
    <div className="sm:col-span-2"><h5 className="text-[15px] font-semibold text-primary">Definition</h5><p className="mt-1 text-[15px] leading-relaxed">{theory.definition}</p></div>
    {imed ? <>
      <List title="Causes / risk factors" items={theory.causes}/>
      <div><h5 className="text-[15px] font-semibold text-foreground">Pathophysiology</h5><p className="mt-1.5 text-[15px] leading-relaxed">{theory.mechanism}</p></div>
      <List title="Clinical features" items={theory.presentation}/>
    </> : <>
      <List title="Core theory / mechanism" items={theory.core}/>
      <List title="Clinical features" items={theory.clinical}/>
    </>}
    <List title="Investigations" items={theory.investigations}/>
    <List title="Management principles" items={theory.management}/>
    <List title="Complications" items={theory.complications}/>
    <div className="sm:col-span-2"><p className="text-[15px] font-semibold text-primary">For the ward round and viva</p><p className="mt-1 text-sm text-foreground">{theory.viva}</p></div>
  </div>;
}

function FoundationBody({note}:{note:Foundation}){
  return <div className="mt-3 grid gap-5 sm:grid-cols-2">
    <div className="sm:col-span-2"><h5 className="text-[15px] font-semibold text-primary">Start here</h5><p className="mt-1 text-[15px] leading-relaxed">{note.definition}</p><p className="mt-2 text-[15px]"><strong>Why this matters:</strong> {note.why}</p></div>
    <List title="Foundations / physiology" items={note.foundations}/>
    <List title="History & clinical clues" items={note.clinical}/>
    <List title="Examination / bedside connection" items={note.examination}/>
    <List title="Investigations" items={note.investigations}/>
    <List title="Clinical reasoning" items={note.reasoning}/>
    <List title="Ward-round questions" items={note.viva}/>
  </div>;
}

export default function Year4CurriculumNotes({outline,articles=[]}:{outline:CourseOutline;articles?:UnitResource[]}){
  return <div className="space-y-12">
    {outline.sections.map((section)=><section key={section.id}>
      <h2 className="font-serif text-2xl font-bold">{section.title}</h2>
      {section.note&&<p className="mt-1 text-muted-foreground">{section.note}</p>}
      <div className="mt-1">
        {section.items.map((item)=>{
          const foundation=findFoundation(item,outline), theory=findTheory(outline,item), full=findArticle(item,articles);
          if(!foundation&&!theory&&!full&&!item.detail) return <p key={item.id} className="border-b border-border py-3 text-[15px] text-muted-foreground">{item.title}</p>;
          return <details key={item.id} className="group border-b border-border">
            <summary className="flex cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug group-hover:text-primary">{item.title}{full&&<span className="ml-2 text-[13px] font-normal text-muted-foreground">Full note</span>}</span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden/>
            </summary>
            <div className="max-w-4xl pb-6">
              {item.detail&&<p className="text-[15px] leading-relaxed text-muted-foreground">{item.detail}</p>}
              {full&&<Link to={resourcePath(full)} className="mt-2 inline-block font-semibold text-primary hover:underline">Read the full note: {full.title.split(":")[0]}</Link>}
              {foundation?<FoundationBody note={foundation}/>:theory?<TheoryBody theory={theory}/>:null}
            </div>
          </details>;
        })}
      </div>
    </section>)}
  </div>;
}
