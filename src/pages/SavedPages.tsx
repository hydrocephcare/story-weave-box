import { useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { BookOpen, FileText, X } from "lucide-react";
import PageBand from "@/components/PageBand";
import { useAuth } from "@/hooks/useAuth";
import { savedNotes, savedTopics, toggleSavedNote, toggleTopicSaved } from "@/lib/savedPages";
import { findStaticNote } from "@/data/staticNotes";
import { topicPath } from "@/lib/topics";
import { allMyNotes } from "@/lib/myNotes";

/** /saved: everything this student saved on this device, topics and notes together. */
export default function SavedPages() {
  const { user } = useAuth();
  const [tick, setTick] = useState(0);
  void tick;
  const topics = savedTopics(user?.id);
  const notes = savedNotes(user?.id).map((s) => findStaticNote(s)).filter((n): n is NonNullable<ReturnType<typeof findStaticNote>> => Boolean(n));
  const mine = Object.entries(allMyNotes(user?.id)).sort((a, b) => b[1].at - a[1].at);
  const empty = !topics.length && !notes.length && !mine.length;
  return (
    <div>
      <Helmet><title>Saved | Ompath Study</title><meta name="robots" content="noindex" /></Helmet>
      <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Saved" }]} title="Saved" lead={`Topics and notes you saved${user ? "" : ", kept on this device"}, with what you wrote on them.`} />
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-5 py-6 sm:py-8 lg:grid-cols-2">
      {empty && (
        <div className="lg:col-span-2">
          <p className="text-[15px] text-muted-foreground">Nothing saved yet. Press Save on a topic or a note and it waits for you here.</p>
          <p className="mt-4 flex flex-wrap gap-3"><Link to="/topics" className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Browse topics</Link><Link to="/blog" className="rounded-xl border border-border px-5 py-2.5 font-bold hover:border-primary">Browse notes</Link></p>
        </div>
      )}
      {topics.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl font-bold">Topics</h2>
          <ul className="mt-3 border-t border-border">
            {topics.map((t) => (
              <li key={t.s} className="flex items-center gap-3 border-b border-border py-3">
                <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <Link to={topicPath(t.s)} className="min-w-0 flex-1 font-semibold hover:underline">{t.n}</Link>
                <button type="button" aria-label={`Remove ${t.n}`} onClick={() => { toggleTopicSaved(user?.id, t.s, t.n); setTick((n) => n + 1); }} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {mine.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl font-bold">My notes</h2>
          <ul className="mt-3 border-t border-border">
            {mine.map(([path, n]) => (
              <li key={path} className="border-b border-border py-3"><Link to={path} className="font-semibold hover:underline">{n.t}</Link><p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">{n.text}</p></li>
            ))}
          </ul>
        </section>
      )}
      {notes.length > 0 && (
        <section>
          <h2 className="font-serif text-2xl font-bold">Notes</h2>
          <ul className="mt-3 border-t border-border">
            {notes.map((n) => (
              <li key={n.slug} className="flex items-center gap-3 border-b border-border py-3">
                <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <Link to={`/notes/${n.slug}`} className="min-w-0 flex-1"><span className="block font-semibold hover:underline">{n.title}</span><span className="block truncate text-sm text-muted-foreground">Year {n.year} · {n.unit}</span></Link>
                <button type="button" aria-label={`Remove ${n.title}`} onClick={() => { toggleSavedNote(user?.id, n.slug); setTick((x) => x + 1); }} className="rounded-full p-1.5 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
  );
}
