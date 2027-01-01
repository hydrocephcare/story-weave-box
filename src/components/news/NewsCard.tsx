import { Link } from "react-router-dom";
import StoryCoverArt from "@/components/StoryCoverArt";
import { labelOf, newsAge, newsPath, type News } from "@/lib/news";

/** A Commons picture at the size of the card, from our own copy (functions/api/pic.js). Other pictures are used as they are. */
export const pictureAt = (url: string, width: 330 | 500 | 960) => {
  const m = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/([0-9a-f]\/[0-9a-f]{2}\/([^/]+\.(?:jpe?g|png)))\/1280px-\2$/i.exec(url);
  // a picture that is narrower than 1280 comes as the original file, which can be ten times larger than what the page needs
  const whole = m ?? /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2}\/[^/]+\.(?:jpe?g|png))$/i.exec(url);
  return whole ? `/api/pic?w=${width}&f=${encodeURIComponent(decodeURIComponent(whole[1]))}` : url;
};

/** Small cards take the 330 wide copy on a computer, and a sharp phone screen takes the larger one. */
export const sizesOf = (url: string, width: 330 | 500 | 960) => {
  const small = pictureAt(url, 330);
  return small === url || width !== 500 ? {} : { srcSet: `${small} 330w, ${pictureAt(url, 500)} 500w`, sizes: "(min-width: 1024px) 300px, (min-width: 640px) 45vw, 92vw" };
};

export function NewsPicture({ item, className = "", eager = false, width = 500 }: { item: News; className?: string; eager?: boolean; width?: 330 | 500 | 960 }) {
  return item.cover_image_url
    ? <img src={pictureAt(item.cover_image_url, width)} {...sizesOf(item.cover_image_url, width)} onError={(e) => { const full = item.cover_image_url!; e.currentTarget.removeAttribute("srcset"); if (e.currentTarget.src !== full) e.currentTarget.src = full; }} alt="" decoding="async" loading={eager ? "eager" : "lazy"} className={`bg-muted object-cover ${className}`} />
    : <StoryCoverArt title={item.title} label={labelOf(item)} className={className} />;
}

export function NewsMeta({ item, className = "" }: { item: News; className?: string }) {
  return <p className={`text-[0.875rem] text-foreground/60 ${className}`}><span className="font-bold text-primary">{labelOf(item)}</span><span aria-hidden> · </span>{newsAge(item.created_at)}</p>;
}

/** The main story of a page. */
export function LeadStory({ item }: { item: News }) {
  return (
    <Link to={newsPath(item)} className="group block">
      <div className="overflow-hidden rounded-xl"><NewsPicture item={item} eager width={960} className="aspect-[16/9] w-full transition-transform duration-700 group-hover:scale-[1.02]" /></div>
      <NewsMeta item={item} className="mt-4" />
      <h2 className="hx mt-1.5 text-balance text-[1.6rem] leading-[1.15] group-hover:underline sm:text-[2.1rem]">{item.title}</h2>
      <p className="mt-2.5 line-clamp-3 text-[1.0625rem] leading-relaxed text-foreground/75">{item.meta_description}</p>
    </Link>
  );
}

/** A headline with a small picture beside it. */
export function NewsRow({ item, summary = false }: { item: News; summary?: boolean }) {
  return (
    <Link to={newsPath(item)} className="group flex gap-4 py-4">
      <div className="min-w-0 flex-1">
        <h3 className="hx text-[1.0625rem] leading-snug group-hover:underline sm:text-[1.125rem]">{item.title}</h3>
        {summary && <p className="mt-1.5 line-clamp-2 hidden text-base leading-relaxed text-foreground/75 sm:block">{item.meta_description}</p>}
        <NewsMeta item={item} className="mt-1.5" />
      </div>
      <NewsPicture item={item} width={330} className={`shrink-0 rounded-lg ${summary ? "h-20 w-24 sm:h-28 sm:w-44" : "h-[4.75rem] w-24 sm:w-28"}`} />
    </Link>
  );
}

/** A picture with the headline under it, for the sections. */
export function NewsTile({ item }: { item: News }) {
  return (
    <Link to={newsPath(item)} className="group block">
      <div className="overflow-hidden rounded-xl"><NewsPicture item={item} className="aspect-[3/2] w-full transition-transform duration-500 group-hover:scale-[1.03]" /></div>
      <h3 className="hx mt-3 text-[1.125rem] leading-snug group-hover:underline sm:text-[1.2rem]">{item.title}</h3>
      <NewsMeta item={item} className="mt-1.5" />
    </Link>
  );
}

/** A headline alone, for the columns. */
export function NewsLine({ item }: { item: News }) {
  return <Link to={newsPath(item)} className="group block py-3.5"><h3 className="text-[1.0625rem] font-bold leading-snug group-hover:underline">{item.title}</h3><NewsMeta item={item} className="mt-1" /></Link>;
}
