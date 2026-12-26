import { isTrustedBlogWorkflow } from "./blogPolishAuth.js";
import { getPolishSql } from "./neonPolishStore.js";
import { yearOf } from "./blogPolishCore.js";

const json=(res,status,body)=>res.status(status).json(body);
const hours=row=>(Date.now()-new Date(row.updated_at).getTime())/3_600_000;

/** When an article may be tried again. A held article used to come back every twelve hours and spend the quota on the same few pages. */
export function mayRun(s) {
  if(!s) return true;
  if(s.verdict==="irrelevant") return false;
  const age=hours(s),tries=Number(s.verification_count||0);
  if(s.status==="partial") return true; // half finished: cheapest to complete
  if(s.status==="working") return age>0.05;
  if(s.status==="failed") return age>24;
  if(s.status==="done"&&s.ai_review_status!=="passed") return age>(tries>=3?24*30:24*7);
  return false;
}

/** Half-finished work first, then the messiest text, then the oldest. */
export const worstFirst=(a,b)=>Number(b.started)-Number(a.started)||b.mess-a.mess||a.place-b.place;

// How messy a note looks, judged inside the database so that a thousand texts are not sent over the network.
const MESS=String.raw`(CASE WHEN content ~* 'collection\s*:' OR content ~* '(^|\n)#+ *slide +[0-9]+' THEN 40 ELSE 0 END)
  +(CASE WHEN length(content)>3000 AND content !~ '(^|\n)## ' THEN 30 ELSE 0 END)
  +(CASE WHEN content ~ '(^|\n)([^|\n]{250}){6}' THEN 20 ELSE 0 END)
  +(CASE WHEN position(chr(65533) in content)>0 THEN 20 ELSE 0 END)
  +(CASE WHEN content ~ '\\(frac|text|mathrm|rightarrow)' THEN 15 ELSE 0 END)
  +(CASE WHEN content ~ '[*]{4}|(^|\n)- #' THEN 10 ELSE 0 END)
  +(CASE WHEN length(content)<3500 THEN 10 ELSE 0 END)`;

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST") return json(res,405,{error:"POST only."});
  if(!(await isTrustedBlogWorkflow(req.headers.authorization))) return json(res,403,{error:"Trusted OmpathStudy publishing workflow required."});
  try {
    const body=typeof req.body==="string"?JSON.parse(req.body||"{}"):req.body||{};
    const count=Math.max(1,Math.min(100,Number(body.count)||40));
    const onlyYear=Math.max(0,Math.min(6,Number(body.year)||0));
    const sql=getPolishSql();
    const articles=await sql.query(`SELECT id,title,category,${MESS} AS mess
      FROM public.articles WHERE published=true AND deleted_at IS NULL AND password_protected=false
        AND (scheduled_at IS NULL OR scheduled_at<=now())
      ORDER BY created_at ASC LIMIT 4000`);
    const states=await sql.query("SELECT article_id,status,updated_at,ai_review_status,verdict,verification_count FROM public.blog_polish ORDER BY updated_at DESC LIMIT 5000");
    const state=new Map(states.map(x=>[x.article_id,x]));
    const eligible=articles
      .filter(a=>(!onlyYear||yearOf(a.category)===onlyYear)&&mayRun(state.get(a.id)))
      .map((a,place)=>({...a,place,mess:Number(a.mess||0),started:state.get(a.id)?.status==="partial"}))
      .sort(worstFirst).slice(0,count).map(a=>({id:a.id,title:a.title,category:a.category,mess:a.mess}));
    return json(res,200,{success:true,count:eligible.length,articles:eligible});
  } catch(error) {
    console.error("[blog-polish-queue]",error instanceof Error?error.message:String(error));
    return json(res,500,{error:"Could not prepare the scheduled article queue."});
  }
}
