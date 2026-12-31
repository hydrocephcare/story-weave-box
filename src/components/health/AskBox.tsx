import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";

/** The box in which a reader says what is wrong in their own words. */
export default function AskBox({ start = "", onAsk, action = "See causes", placeholder = "yellow tongue, high fever, painful gums", label = "What do you feel?", className }: { start?: string; onAsk: (text: string) => void; action?: string; placeholder?: string; label?: string; className?: string }) {
  const [text, setText] = useState(start);
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAsk(text.trim()); }} className={cn("flex w-full max-w-[46rem] items-center gap-2 rounded-xl border-2 border-primary/70 bg-background p-1.5 pl-4 shadow-[0_10px_30px_-14px_rgb(6_40_38/0.35)] focus-within:border-primary", className)}>
      <Search className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <label className="min-w-0 flex-1"><span className="sr-only">{label}</span><input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" enterKeyHint="search" placeholder={placeholder} className="h-11 w-full bg-transparent text-[1.0625rem] outline-none placeholder:text-foreground/45" /></label>
      <button type="submit" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 font-bold text-primary-foreground hover:bg-primary/90 sm:px-5"><span className="max-sm:sr-only">{action}</span><ArrowRight className="h-4 w-4" aria-hidden /></button>
    </form>
  );
}
