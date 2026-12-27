import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BookOpen, Check, Star } from "lucide-react";
import PageBand from "@/components/PageBand";
import { rowGrid } from "@/components/PictureRow";
import UnitPhotoTile from "@/components/UnitPhotoTile";
import { photosOnce } from "@/components/UnitTile";
import DriveFileViewer, { thumbUrl, type DriveFile } from "@/components/DriveFileViewer";
import { startDownload } from "@/lib/driveDownload";
import { updateMetaTags } from "@/lib/seo";
import { fetchProtected } from "@/lib/protectedData";
import ShelvesLoading from "@/components/ShelvesLoading";
import { bookSizeMB, formatMB, setBookSizes } from "@/lib/bookSizes";
import { addRecentBook, toggleBookRead, toggleSavedBook, useBookShelf, type ShelfBook } from "@/lib/bookShelf";

type Book = [id: string, name: string, type: number];
interface Subject { name: string; b: number[]; units: string[]; also: number[] }
interface Shelf { key: string; label: string; blurb: string; subjects: Subject[] }
interface Data { types: string[]; books: Book[]; shelves: Shelf[]; /** Book ids with a cover rendered into public/covers. */ local?: string[]; /** Size of each book in MB, by Drive id. */ sizes?: Record<string, number> }

const slug = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const YEAR_KEY = (y: number) => `year-${y}`;
const TYPE_HINT = ["Core reading and deep reference", "Short, exam-focused summaries", "Pocket guides for the wards", "Worked patient cases", "Practice questions and OSCE prep", "Images, atlases and flashcards"];

function useBooks() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let on = true;
    fetchProtected<Data>("books.json").then((d) => { setBookSizes(d.sizes); if (on) setData(d); }).catch(() => { if (on) setError(true); });
    return () => { on = false; };
  }, []);
  return { data, error };
}

// A title cover for books Drive cannot preview: one colour per book type so a shelf still reads at a glance.
const TILE = ["from-teal-700 to-teal-900", "from-sky-600 to-indigo-800", "from-amber-600 to-orange-800", "from-rose-600 to-red-900", "from-violet-600 to-purple-900", "from-emerald-600 to-green-900"];

/** The book's cover before you open it: our own rendered cover if we have one, else Drive's preview, else a title tile. */
function Cover({ id, title, type, local }: { id: string; title: string; type: number; local: boolean }) {
  const [failed, setFailed] = useState(false);
  const src = local ? `${import.meta.env.BASE_URL}covers/${encodeURIComponent(id)}.jpg` : thumbUrl(id, 200);
  return (
    <span className={`relative flex h-24 w-[4.2rem] shrink-0 flex-col justify-between overflow-hidden rounded-md border border-border bg-gradient-to-br p-1.5 shadow-sm ${TILE[type % TILE.length]}`}>
      <BookOpen className="h-3.5 w-3.5 text-white/70" aria-hidden />
      <span className="line-clamp-5 text-[9px] font-bold leading-tight text-white">{title}</span>
      {!failed && (
        <img src={src} alt={`Cover of ${title}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover object-top" />
      )}
    </span>
  );
}

const H2 = "font-serif text-2xl font-bold";
const HOME = { label: "Home", to: "/" };
const count = (n: number) => `${n} book${n === 1 ? "" : "s"}`;

const PATH_STEPS = [
  { type: 1, title: "1. Get the overview", hint: "A short book to see the whole subject first" },
  { type: 0, title: "2. Go deep", hint: "The main textbook, read alongside your lectures" },
  { type: 3, title: "3. See it in patients", hint: "Worked cases to join theory to practice" },
  { type: 4, title: "4. Test yourself", hint: "Questions to find what you do not know yet" },
];

/** Three or four books in a sensible order for one subject, with a tick for each one you have finished. */
function ReadingPath({ data, subject, onOpen, local }: { data: Data; subject: Subject; onOpen: (bookIndex: number) => void; local: Set<string> }) {
  const { read } = useBookShelf();
  const steps = PATH_STEPS.map((st) => ({ st, i: subject.b.find((i) => data.books[i][2] === st.type) })).filter((x): x is { st: typeof PATH_STEPS[number]; i: number } => x.i !== undefined);
  if (steps.length < 2) return null;
  const done = steps.filter((x) => read.has(data.books[x.i][0])).length;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={H2}>Where to start</h2>
        <span className="text-sm text-muted-foreground">{done} of {steps.length} done</span>
      </div>
      <p className="mt-1 text-muted-foreground">Read these in order.</p>
      <ol className={`mt-1 ${rowGrid}`}>
        {steps.map(({ st, i }) => {
          const b = data.books[i]; const isDone = read.has(b[0]);
          return (
            <li key={st.type} className="flex items-start gap-3 border-b border-border py-4">
              <button type="button" onClick={() => onOpen(subject.b.indexOf(i))} className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-label={`Open ${b[1]}`}>
                <Cover id={b[0]} title={b[1]} type={b[2]} local={local.has(b[0])} />
                <span className="min-w-0"><span className="block text-[13px] font-semibold text-primary">{st.title}</span><span className="block text-[15px] font-semibold leading-snug text-foreground">{b[1]}</span><span className="block text-[13px] text-muted-foreground">{st.hint}</span></span>
              </button>
              <button type="button" onClick={() => toggleBookRead(b[0])} aria-pressed={isDone} aria-label={isDone ? "Mark as not finished" : "Mark as finished"} className={`mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${isDone ? "border-emerald-600 bg-emerald-600 text-white" : "border-border text-transparent hover:border-primary"}`}><Check className="h-4 w-4" /></button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Saved and recently opened books, shown at the top of the Books page. */
function MyBooks({ local }: { local: Set<string> }) {
  const { saved, recent } = useBookShelf();
  const [view, setView] = useState<{ list: ShelfBook[]; index: number } | null>(null);
  const lists = [{ title: "Saved books", list: saved }, { title: "Recently opened", list: recent }].filter((l) => l.list.length);
  if (!lists.length) return null;
  return (
    <div className="mb-12 space-y-8">
      {lists.map((l) => (
        <section key={l.title}>
          <h2 className={`mb-3 ${H2}`}>{l.title}</h2>
          <ul className="-mx-5 flex gap-4 no-scrollbar overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
            {l.list.slice(0, 12).map((b, k) => (
              <li key={b.id} className="w-24 shrink-0">
                <button type="button" onClick={() => setView({ list: l.list, index: k })} className="block w-full text-left" aria-label={`Open ${b.name}`}>
                  <Cover id={b.id} title={b.name} type={b.type} local={local.has(b.id)} />
                  <span className="mt-1 block text-[13px] font-semibold leading-tight text-foreground">{b.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <DriveFileViewer items={(view?.list ?? []).map((b): DriveFile => [b.id, b.name, "pdf"])} index={view ? view.index : null} onIndexChange={(n) => setView((v) => (v && n !== null ? { ...v, index: n } : null))} onDownload={(f) => startDownload(f[0], f[1])} where="Books" />
    </div>
  );
}

/** Books shelved by year, then subject, then type. The year and subject follow the MKU timetable unit codes. */
export default function BooksPage() {
  const { shelf: shelfKey, subject: subjectKey } = useParams();
  const { data, error } = useBooks();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [viewing, setViewing] = useState<number | null>(null);
  const [q, setQ] = useState(params.get("q") ?? "");
  const { saved } = useBookShelf();
  const [shared, setShared] = useState(false);

  useEffect(() => { setViewing(null); window.scrollTo({ top: 0 }); }, [shelfKey, subjectKey]);

  const shelf = data?.shelves.find((s) => s.key === shelfKey);
  const subject = shelf?.subjects.find((s) => slug(s.name) === subjectKey);

  const localCovers = useMemo(() => new Set(data?.local ?? []), [data]);

  // Each level of the shelf has its own title and description, for browser tabs, shares and search results.
  useEffect(() => {
    const label = shelf?.label;
    const title = subject && label ? `${subject.name} Books for ${label} MBChB | Ompath Study` : label ? `${label} Medical Books: Textbooks, Handbooks & Atlases | Ompath Study` : "Medical Books by Year and Subject, MBChB Years 1–6 | Ompath Study";
    const description = subject && label ? `${subject.name} books for ${label}: ${subject.b.length} textbooks, handbooks, question banks and atlases, matched to the course timetable.` : label ? `${label} medical books shelved by subject.` : "Textbooks, handbooks, atlases and question banks shelved by MBChB year, subject and type, following the course timetable.";
    updateMetaTags({ title, description });
  }, [shelf, subject]);

  const hits = useMemo(() => {
    if (!data || q.trim().length < 2) return null;
    const needles = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out: { book: Book; where: string }[] = [];
    const seen = new Set<string>();
    for (const sh of data.shelves) for (const sub of sh.subjects) for (const i of sub.b) {
      const b = data.books[i];
      if (seen.has(b[0])) continue;
      if (needles.every((w) => `${b[1]} ${sub.name}`.toLowerCase().includes(w))) { seen.add(b[0]); out.push({ book: b, where: `${sh.label} · ${sub.name}` }); }
    }
    return out;
  }, [data, q]);

  const bookList: { book: Book; where?: string }[] = useMemo(() => {
    if (!data) return [];
    if (hits) return hits;
    if (subject) return subject.b.map((i) => ({ book: data.books[i] }));
    return [];
  }, [data, hits, subject]);
  const items: DriveFile[] = bookList.map((r) => [r.book[0], r.book[1], "pdf"]);

  if (error) return <main><PageBand crumbs={[HOME, { label: "Books" }]} title="Books" /><p role="alert" className="mx-auto max-w-6xl px-5 py-10">The book list could not load. <button type="button" onClick={() => window.location.reload()} className="font-bold text-primary underline">Try again</button></p></main>;
  if (!data) return <ShelvesLoading />;
  if (shelfKey && !shelf) return <Navigate to="/books" replace />;
  if (subjectKey && shelf && !subject) return <Navigate to={`/books/${shelf.key}`} replace />;

  const search = { value: q, onChange: (v: string) => { setQ(v); setViewing(null); }, placeholder: "Search every book, for example Kumar, atlas or ECG" };
  const tabs = [{ value: null as number | null, label: "All books" }, ...data.shelves.map((s, i) => ({ value: i as number | null, label: s.label }))];
  const years = { tabs, tab: shelf ? data.shelves.indexOf(shelf) : null, onTab: (i: number | null) => { setQ(""); navigate(i === null ? "/books" : `/books/${data.shelves[i].key}`); } };
  const viewer = <DriveFileViewer items={items} index={viewing} onIndexChange={setViewing} onDownload={(f) => startDownload(f[0], f[1])} where="Books" />;
  const open = (i: number) => { setViewing(i); const b = bookList[i]?.book; if (b) addRecentBook({ id: b[0], name: b[1], type: b[2] }); };
  const bookRow = (r: { book: Book; where?: string }, i: number, withType = true) => {
    const kept = saved.some((x) => x.id === r.book[0]), size = bookSizeMB(r.book[0]);
    return (
      <li key={r.book[0]} className="flex min-w-0 items-start gap-2 border-b border-border py-4">
        <button type="button" onClick={() => open(i)} className="group flex min-w-0 flex-1 items-start gap-4 text-left">
          <Cover id={r.book[0]} title={r.book[1]} type={r.book[2]} local={localCovers.has(r.book[0])} />
          <span className="min-w-0 flex-1 pt-0.5">
            <span className="block break-words text-[15px] font-semibold leading-snug group-hover:text-primary">{r.book[1]}</span>
            <span className="mt-1 block text-[13px] text-muted-foreground">{[withType ? data.types[r.book[2]] : "", r.where, size !== undefined ? formatMB(size) : ""].filter(Boolean).join(" · ")}</span>
          </span>
        </button>
        <button type="button" onClick={() => toggleSavedBook({ id: r.book[0], name: r.book[1], type: r.book[2] })} aria-pressed={kept} aria-label={kept ? "Remove from saved books" : "Save this book"} className="shrink-0 rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-amber-500"><Star className={`h-4 w-4 ${kept ? "fill-amber-400 text-amber-500" : ""}`} aria-hidden /></button>
      </li>
    );
  };
  const page = "mx-auto max-w-6xl px-5 py-6 sm:py-8";

  // Search takes over whichever level you are on.
  if (hits) {
    return (
      <main>
        <PageBand crumbs={[HOME, { label: "Books", to: "/books" }, { label: "Search" }]} title="Books" search={search} {...years} />
        <div className={page}>
          <h2 className={H2}>{count(hits.length)} found</h2>
          {hits.length === 0 && <p className="mt-2 text-muted-foreground">Try a shorter word or the author's surname.</p>}
          <ul className={`mt-1 ${rowGrid}`}>{bookList.map((r, i) => bookRow(r, i))}</ul>
        </div>
        {viewer}
      </main>
    );
  }

  // Level 3: one subject, books grouped by type.
  if (shelf && subject) {
    const groups = data.types.map((t, ti) => ({ t, ti, ids: subject.b.filter((i) => data.books[i][2] === ti) })).filter((g) => g.ids.length);
    const share = async () => { const url = window.location.href; const text = `${subject.name} books for ${shelf.label} on Ompath Study`; try { if (navigator.share) await navigator.share({ title: text, url }); else { await navigator.clipboard.writeText(`${text}: ${url}`); setShared(true); setTimeout(() => setShared(false), 1800); } } catch { /* share cancelled */ } };
    return (
      <main>
        <PageBand
          crumbs={[HOME, { label: "Books", to: "/books" }, { label: shelf.label, to: `/books/${shelf.key}` }, { label: subject.name }]}
          title={subject.name} lead={`${count(subject.b.length)} for ${shelf.label}${subject.units.length ? `, for ${subject.units.join(", ")}` : ""}.`} search={search} {...years}
          aside={<button type="button" onClick={() => void share()} className="rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10">{shared ? "Link copied" : "Share"}</button>}
        />
        <div className={`${page} space-y-12`}>
          {(groups.length > 1 || subject.also.length > 0) && <p className="flex flex-wrap gap-x-5 gap-y-2 text-[15px]">
            {groups.length > 1 && groups.map((g) => <a key={g.ti} href={`#type-${g.ti}`} className="font-semibold text-primary hover:underline">{g.t} <span className="font-normal text-muted-foreground">{g.ids.length}</span></a>)}
            {subject.also.map((y) => <Link key={y} to={`/books/${YEAR_KEY(y)}/${subjectKey}`} className="text-muted-foreground hover:text-primary hover:underline">Also in Year {y}</Link>)}
          </p>}
          <ReadingPath data={data} subject={subject} onOpen={open} local={localCovers} />
          {groups.map((g) => (
            <section key={g.ti} id={`type-${g.ti}`} className="scroll-mt-20">
              <h2 className={H2}>{g.t} <span className="font-sans text-base font-normal text-muted-foreground">{g.ids.length}</span></h2>
              <p className="mt-0.5 text-muted-foreground">{TYPE_HINT[g.ti]}</p>
              <ul className={`mt-1 ${rowGrid}`}>{g.ids.map((i) => bookRow({ book: data.books[i] }, subject.b.indexOf(i), false))}</ul>
            </section>
          ))}
        </div>
        {viewer}
      </main>
    );
  }

  // Levels 1 and 2: the subjects of every year, or of the year picked.
  const shelves = shelf ? [shelf] : data.shelves;
  const photos = photosOnce(shelf?.subjects.map((x) => x.name) ?? []);
  return (
    <main>
      <PageBand crumbs={shelf ? [HOME, { label: "Books", to: "/books" }, { label: shelf.label }] : [HOME, { label: "Books" }]} title={shelf ? `${shelf.label} books` : "Books"} lead={shelf ? shelf.blurb : "Textbooks, handbooks, atlases and question banks, by year and subject."} search={search} {...years} />
      <div className={page}>
        {!shelf && <MyBooks local={localCovers} />}
        {shelves.map((s) => (
          <section key={s.key} className="mb-12">
            {!shelf && <h2 className={`mb-1 ${H2}`}>{s.label} <span className="font-sans text-base font-normal text-muted-foreground">{count(new Set(s.subjects.flatMap((x) => x.b)).size)}</span></h2>}
            {shelf ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {s.subjects.map((x) => <li key={x.name} className="min-w-0"><UnitPhotoTile name={x.name} photo={photos.get(x.name)} to={`/books/${s.key}/${slug(x.name)}`} detail={count(x.b.length)} /></li>)}
            </ul>
              : <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">{s.subjects.map((x) => <li key={x.name} className="min-w-0"><Link to={`/books/${s.key}/${slug(x.name)}`} className="group flex h-full items-baseline justify-between gap-3 border-b border-border py-3"><span className="text-[15px] font-semibold leading-snug group-hover:text-primary">{x.name}</span><span className="shrink-0 text-[13px] text-muted-foreground">{x.b.length}</span></Link></li>)}</ul>}
          </section>
        ))}
      </div>
    </main>
  );
}
