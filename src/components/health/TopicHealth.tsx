import { Link } from "react-router-dom";
import { ArrowRight, HeartPulse, Pill } from "lucide-react";
import { plainPage } from "@/health/covered.js";

/** On a study topic: the page of the same subject for the public, with what to do at home and when to get care. Nothing when there is none. */
export default function TopicHealth({ slug, name, className = "" }: { slug: string; name: string; className?: string }) {
  const page = plainPage(slug, name) as { to: string; name: string; kind: string } | null | undefined;
  if (!page) return null;
  const Icon = page.kind === "medicine" ? Pill : HeartPulse;
  return (
    <Link to={page.to} className={`${className} group flex items-center gap-4 rounded-2xl bg-primary/[0.08] p-5 sm:p-6`}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Icon className="h-6 w-6" aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className="block text-lg font-bold leading-snug group-hover:underline">{page.name} in plain words</span><span className="mt-0.5 block text-base leading-snug text-muted-foreground">{page.kind === "medicine" ? "Side effects, what not to take with it, and questions patients ask." : "What it feels like, what to do at home and when to get care. Good for explaining it to a patient."}</span></span>
      <ArrowRight className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}
