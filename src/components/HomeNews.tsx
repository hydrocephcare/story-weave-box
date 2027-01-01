import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { pictureAt } from "@/components/news/NewsCard";
import { useCountry } from "@/health/country";
import { forReader, nearness } from "@/lib/forReader.js";
import { labelOf, newsAge, newsPath, useNews, type News } from "@/lib/news";
import { cn } from "@/lib/utils";

const SHOWN = 5500, MOST = 6;
/** The newest reports that have a picture of their own. No picture is shown twice. */
export function slidesOf(news: News[]) {
  const seen = new Set<string>();
  return news.filter((n) => n.cover_image_url && !seen.has(n.cover_image_url) && seen.add(n.cover_image_url)).slice(0, MOST);
}
const calm = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Current health news as large pictures that slide past. It waits while the reader points at it, and stops for good when a button is used. */
export default function HomeNews() {
  const news = useNews(60), here = useCountry().name;
  // the reader's own country opens the row, then what matters anywhere
  const slides = slidesOf(((list: News[]) => [...list.filter((n) => nearness(n, here) === 0).slice(0, 3), ...list.filter((n) => nearness(n, here) > 0), ...list.filter((n) => nearness(n, here) === 0).slice(3)])(forReader(news ?? [], here) as News[]));
  const [at, setAt] = useState(0), [playing, setPlaying] = useState(() => !calm()), [held, setHeld] = useState(false);
  const from = useRef<number | null>(null), n = slides.length;
  useEffect(() => { if (!playing || held || n < 2) return; const t = window.setTimeout(() => setAt((i) => (i + 1) % n), SHOWN); return () => window.clearTimeout(t); }, [playing, held, n, at]);
  // the picture that comes next is fetched before its turn, so no slide opens empty
  useEffect(() => { if (n < 2) return; for (const s of [slides[(at + 1) % n], slides[(at + n - 1) % n]]) { const i = new Image(); i.src = pictureAt(s.cover_image_url!, 960); } }, [at, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!news) return <div aria-hidden className="mx-auto w-full max-w-[1280px] animate-pulse pt-14 motion-reduce:animate-none sm:px-5 sm:pt-20"><div className="mx-5 mb-6 h-10 w-64 rounded-xl bg-muted sm:mx-0 sm:w-96" /><div className="h-[34rem] bg-muted sm:h-[38rem] sm:rounded-[2rem]" /></div>;
  if (!n) return null;
  const go = (i: number) => { setPlaying(false); setAt((i + n) % n); };
  const round = "flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition-colors hover:bg-white/30";
  return (
    <section aria-labelledby="home-news" className="mx-auto w-full max-w-[1280px] pt-14 sm:px-5 sm:pt-20">
      <div className="mb-6 flex items-end justify-between gap-4 px-5 sm:px-0"><h2 id="home-news" className="hx text-[1.9rem] leading-tight sm:text-[2.75rem]">Health in the news</h2><Link to="/news" className="inline-flex shrink-0 items-center gap-1.5 pb-1 text-base font-bold text-primary sm:text-lg">All news<ArrowRight className="h-5 w-5" aria-hidden /></Link></div>
      <div role="group" aria-roledescription="carousel" aria-labelledby="home-news" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
        onTouchStart={(e) => { from.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - (from.current ?? e.changedTouches[0].clientX); from.current = null; if (Math.abs(d) > 45) go(at + (d < 0 ? 1 : -1)); }}
        className="relative h-[34rem] overflow-hidden bg-[hsl(var(--ink))] text-white sm:h-[38rem] sm:rounded-[2rem]">
        {slides.map((s, i) => (
          <div key={s.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`} aria-hidden={i !== at} className={cn("absolute inset-0 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,0.8,0.24,1)] motion-reduce:transition-none", i === at ? "opacity-100" : `pointer-events-none opacity-0 ${(i - at + n) % n <= n / 2 ? "translate-x-[18%]" : "-translate-x-[18%]"}`)}>
            <Link to={newsPath(s)} tabIndex={i === at ? 0 : -1} className="group block h-full">
              <img src={pictureAt(s.cover_image_url!, 960)} srcSet={`${pictureAt(s.cover_image_url!, 500)} 500w, ${pictureAt(s.cover_image_url!, 960)} 960w`} sizes="(min-width: 1280px) 1240px, 100vw" onError={(e) => { if (e.currentTarget.srcset) { e.currentTarget.srcset = ""; e.currentTarget.src = s.cover_image_url!; } }} alt="" loading={i ? "lazy" : "eager"} decoding="async" className={cn("h-full w-full object-cover transition-transform duration-[6500ms] ease-out motion-reduce:transition-none", i === at ? "scale-[1.06]" : "scale-100")} />
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 block px-6 pb-24 sm:px-14 sm:pb-28"><span className="block text-base font-semibold text-white/85 sm:text-lg">{labelOf(s)}, {newsAge(s.created_at)}</span><span className="hx mt-3 block max-w-4xl text-balance text-[1.9rem] leading-[1.1] underline-offset-8 group-hover:underline sm:text-[3.4rem] sm:leading-[1.05]">{s.title}</span></span>
            </Link>
          </div>
        ))}
        {n > 1 && <div className="absolute inset-x-6 bottom-7 flex items-center gap-2.5 sm:inset-x-14 sm:bottom-10">
          {slides.map((s, i) => <button key={s.id} type="button" aria-label={`Show story ${i + 1}`} aria-current={i === at ? "true" : undefined} onClick={() => go(i)} className="flex h-11 items-center"><span className={cn("h-1.5 rounded-full transition-all duration-300", i === at ? "w-10 bg-white sm:w-14" : "w-3 bg-white/40 sm:w-7")} /></button>)}
          <span className="ml-auto flex gap-2.5"><button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying((p) => !p)} className={round}>{playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}</button><button type="button" aria-label="Previous story" onClick={() => go(at - 1)} className={cn(round, "hidden sm:flex")}><ChevronLeft className="h-6 w-6" /></button><button type="button" aria-label="Next story" onClick={() => go(at + 1)} className={cn(round, "hidden sm:flex")}><ChevronRight className="h-6 w-6" /></button></span>
        </div>}
      </div>
    </section>
  );
}
