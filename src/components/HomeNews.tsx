import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { NewsRow, NewsTile } from "@/components/news/NewsCard";
import { useNews } from "@/lib/news";

/** The newest health reports on the home page. Nothing is shown until there are some. */
export default function HomeNews() {
  const news = useNews(5);
  if (!news?.length) return null;
  const [a, b, ...rest] = news;
  return (
    <section className="mx-auto max-w-6xl px-5 pt-14 sm:pt-20" aria-labelledby="home-news">
      <div className="flex items-end justify-between gap-4">
        <div><h2 id="home-news" className="font-serif text-2xl font-bold sm:text-3xl">Health news</h2><p className="mt-1 text-base text-muted-foreground">What is happening in Kenya and the world, explained for students</p></div>
        <Link to="/news" className="inline-flex shrink-0 items-center gap-0.5 text-base font-bold text-primary hover:underline">All news<ChevronRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <div className="mt-6 hidden gap-8 md:grid md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.15fr]">
        <NewsTile item={a} />{b && <NewsTile item={b} />}
        <div className="divide-y divide-border md:col-span-2 lg:col-span-1 lg:-mt-4">{rest.map((n) => <NewsRow key={n.id} item={n} />)}</div>
      </div>
      <div className="mt-3 divide-y divide-border md:hidden">{news.slice(0, 4).map((n) => <NewsRow key={n.id} item={n} />)}</div>
    </section>
  );
}
