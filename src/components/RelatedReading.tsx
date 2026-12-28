import PictureRow, { rowGrid } from "@/components/PictureRow";
import { tidyTitle } from "@/lib/examMeta";
import { usePictures, type PictureKind } from "@/lib/pictures";
import { useReadNext, type About } from "@/lib/readNext";

export type Related = { to: string; title: string; detail?: string; kind: PictureKind; id?: string };
const same = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** The reading list at the end of an article: each title in full, with its own picture and what it is. */
export default function RelatedReading({ items: linked, title = "Read next", here, about, className = "" }: { items: Related[]; title?: string; here?: string; /** the page being read: the list is then ranked for it */ about?: About; className?: string }) {
  const items = useReadNext(about, linked);
  const article = usePictures("article"), topic = usePictures("topic"), mcq = usePictures("mcq"), essay = usePictures("essay"), flashcard = usePictures("flashcard");
  const get = { article, topic, mcq, essay, flashcard };
  const seen = new Set<string>(here ? [same(here)] : []);
  const list = items.filter((x) => { const k = same(x.title); if (!x.title || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 12);
  if (!list.length) return null;
  return (
    <section id="related" aria-label={title} className={`scroll-mt-28 print:hidden ${className}`}>
      <h2 className="font-serif text-[1.75rem] font-bold leading-tight sm:text-[2.1rem]">{title}</h2>
      <ul className={`mt-3 border-t-2 border-foreground ${rowGrid}`}>
        {list.map((x) => <li key={x.to} className="min-w-0"><PictureRow to={x.to} title={tidyTitle(x.title)} detail={x.detail} picture={get[x.kind]?.(x.id) ?? null} className="[&_span.font-semibold]:text-[17px]" /></li>)}
      </ul>
    </section>
  );
}
