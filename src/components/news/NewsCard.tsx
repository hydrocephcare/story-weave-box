import { Link } from "react-router-dom";
import StoryCoverArt from "@/components/StoryCoverArt";
import { SECTIONS, labelOf, newsAge, newsPath, type News } from "@/lib/news";

/** A Commons picture at the size of the card, from our own copy (functions/api/pic.js). Other pictures are used as they are. */
export const pictureAt = (url: string, width: 330 | 500 | 960) => {
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/([0-9a-f]\/[0-9a-f]{2}\/([^/]+\.(?:jpe?g|png)))\/1280px-\2$/i.exec(url);
  return m ? `/api/pic?w=${width}&f=${encodeURIComponent(decodeURIComponent(m[1]))}` : url;
};

export function NewsPicture({ item, className = "", eager = false, width = 500 }: { item: News; className?: string; eager?: boolean; width?: 330 | 500 | 960 }) {
  return item.cover_image_url
    ? <img src={pictureAt(item.cover_image_url, width)} onError={(e) => { const full = item.cover_image_url!; if (e.currentTarget.src !== full) e.currentTarget.src = full; }} alt="" decoding="async" loading={eager ? "eager" : "lazy"} className={`bg-muted object-cover ${className}`} />
    : <StoryCoverArt title={item.title} label={SECTIONS[item.info.section]} className={className} />;
}

export function NewsMeta({ item, className = "" }: { item: News; className?: string }) {
  return <p className={`text-sm text-muted-foreground ${className}`}><span className="font-bold text-primary">{labelOf(item)}</span><span aria-hidden> · </span>{newsAge(item.created_at)}<span aria-hidden> · </span>{item.reading_time_minutes ?? 5} min read</p>;
}

/** The main story of the front page. */
export function LeadStory({ item }: { item: News }) {
  return (
    <Link to={newsPath(item)} className="group block">
      <div className="overflow-hidden rounded-xl"><NewsPicture item={item} eager width={960} className="aspect-[16/9] w-full transition-transform duration-700 group-hover:scale-[1.02]" /></div>
      <NewsMeta item={item} className="mt-4" />
      <h2 className="mt-1.5 text-balance font-serif text-[1.75rem] font-bold leading-[1.18] group-hover:text-primary sm:text-[2.25rem]">{item.title}</h2>
      <p className="mt-2.5 text-[1.0625rem] leading-relaxed text-foreground/80">{item.meta_description}</p>
    </Link>
  );
}

/** A headline with a small picture beside it. */
export function NewsRow({ item, summary = false }: { item: News; summary?: boolean }) {
  return (
    <Link to={newsPath(item)} className="group flex gap-4 py-4 sm:gap-5">
      <div className="min-w-0 flex-1">
        <h3 className="font-serif text-lg font-bold leading-snug group-hover:text-primary sm:text-xl">{item.title}</h3>
        {summary && <p className="mt-1.5 line-clamp-2 hidden text-base leading-relaxed text-foreground/75 sm:block">{item.meta_description}</p>}
        <NewsMeta item={item} className="mt-1.5" />
      </div>
      <NewsPicture item={item} width={330} className={`shrink-0 rounded-lg ${summary ? "h-24 w-28 sm:h-32 sm:w-52" : "h-20 w-24 sm:h-[5.5rem] sm:w-32"}`} />
    </Link>
  );
}

/** A picture with the headline under it, for the sections. */
export function NewsTile({ item }: { item: News }) {
  return (
    <Link to={newsPath(item)} className="group block">
      <div className="overflow-hidden rounded-xl"><NewsPicture item={item} className="aspect-[3/2] w-full transition-transform duration-500 group-hover:scale-[1.03]" /></div>
      <h3 className="mt-3 text-balance font-serif text-xl font-bold leading-snug group-hover:text-primary">{item.title}</h3>
      <NewsMeta item={item} className="mt-1.5" />
    </Link>
  );
}
