import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Download, RefreshCw } from "lucide-react";
import PageBand from "@/components/PageBand";
import { MoreButton, rowGrid } from "@/components/PictureRow";
import DriveFileViewer, { cleanName, downloadUrl, type DriveFile } from "@/components/DriveFileViewer";
import FileThumb, { KIND_LABEL } from "@/components/FileThumb";
import { useAuth } from "@/hooks/useAuth";
import { useMyYear, yearOfCategory } from "@/hooks/useMyYear";
import { tidyTitle } from "@/lib/examMeta";
import { startDownload } from "@/lib/driveDownload";
import { countFiles, flattenDrive, loadDriveIndex, loadDriveNotes, type DriveIndex, type DriveNotes, type DriveRow } from "@/lib/driveNotes";

const yearOf = (r: DriveRow) => (r.cat?.sorted ? yearOfCategory(r.where.join(" ")) : null);
const isNew = (r: DriveRow) => !r.cat || Date.now() - new Date(r.cat.firstSeen).getTime() < 7 * 86400000;

/** /new-notes: the notes folder on Google Drive, live. Add a file to the folder and it shows up here by itself. */
export default function NewNotes() {
  const { isAdmin } = useAuth();
  const [params] = useSearchParams();
  const [data, setData] = useState<DriveNotes | null>(null);
  const [index, setIndex] = useState<DriveIndex>({});
  const [q, setQ] = useState("");
  const { year: myYear } = useMyYear();
  /** Which year to show: the student's own by default, so a Year 1 does not wade through Year 4 notes. */
  const [pick, setPick] = useState<number | "all" | null>(null);
  const yearShown = pick ?? myYear ?? "all";
  const [full, setFull] = useState<Set<string>>(new Set());
  const [viewer, setViewer] = useState<{ items: DriveFile[]; index: number | null }>({ items: [], index: null });

  const load = (force = false) => { setData(null); void Promise.all([loadDriveNotes(force), loadDriveIndex()]).then(([d, i]) => { setIndex(i); setData(d); }); };
  useEffect(() => { load(); }, []);

  const rows = useMemo(() => (data?.ok ? flattenDrive(data.tree, [], index) : []), [data, index]);
  const term = q.trim().toLowerCase();
  const years = useMemo(() => [...new Set(rows.map(yearOf).filter((y): y is number => y !== null && (!myYear || y <= myYear)))].sort(), [rows, myYear]);
  const shown = useMemo(() => rows.filter((r) => (yearShown === "all" || term || yearOf(r) === null || yearOf(r) === yearShown) && (!term || `${r.file[1]} ${r.where.join(" ")}`.toLowerCase().includes(term))), [rows, term, yearShown]);
  const groups = useMemo(() => {
    const m = new Map<string, DriveRow[]>();
    for (const r of shown) { const k = r.cat?.sorted ? r.where.join(" · ") : r.where[0] ?? "Just added"; (m.get(k) ?? m.set(k, []).get(k)!).push(r); }
    return [...m.entries()].sort((a, b) => (a[0] === "Just added" ? -1 : b[0] === "Just added" ? 1 : a[0].localeCompare(b[0], undefined, { numeric: true })));
  }, [shown]);

  // a link like /new-notes?file=ID (from search or Ompath AI) opens that file straight away
  useEffect(() => {
    const id = params.get("file");
    if (!id || !rows.length) return;
    const i = rows.findIndex((r) => r.file[0] === id);
    if (i >= 0) setViewer({ items: rows.map((r) => r.file), index: i });
  }, [params, rows]);

  const open = (r: DriveRow) => setViewer({ items: shown.map((x) => x.file), index: Math.max(0, shown.indexOf(r)) });

  const total = data?.ok ? countFiles(data.tree) : 0;
  const reason = data && !data.ok ? (data as { reason?: string }).reason : undefined;
  return (
    <main>
      <Helmet><title>New lecture files | Ompath Study</title><meta name="description" content="The newest lecture notes and slides added to Ompath Study, by year and unit." /></Helmet>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Study notes", to: "/notes" }, { label: "New lecture files" }]}
        title="New lecture files"
        lead="Notes and slides shared by the class. New files show here a few minutes after they are added."
        search={rows.length ? { value: q, onChange: setQ, placeholder: `Search ${total} files` } : undefined}
        tabs={years.length > 1 ? [...years.map((y) => ({ value: y as number | null, label: `Year ${y}` })), { value: null, label: "All years" }] : undefined}
        tab={yearShown === "all" ? null : yearShown} onTab={(y) => setPick(y ?? "all")}
        aside={<button type="button" onClick={() => load(true)} className="inline-flex items-center gap-2 rounded-full border border-white/30 px-4 py-2 text-sm font-semibold hover:border-white hover:bg-white/10"><RefreshCw className="h-4 w-4" aria-hidden /> Refresh</button>}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">
        {data === null ? (
          <div className={rowGrid} aria-busy="true" aria-label="Loading">{Array.from({ length: 8 }, (_, i) => <div key={i} className="flex items-center gap-3.5 border-b border-border py-3"><span className="h-14 w-11 animate-pulse rounded-md bg-muted" /><span className="h-4 flex-1 animate-pulse rounded bg-muted" /></div>)}</div>
        ) : !data.ok ? (
          <section className="py-10 text-center"><h2 className="font-serif text-2xl font-bold">{reason === "private" ? "The folder is not shared yet" : "The files could not be loaded"}</h2>
            <p className="mx-auto mt-1 max-w-md text-muted-foreground">{isAdmin && reason === "private" ? "In Google Drive open the folder, choose Share, then set “Anyone with the link” to Viewer. The files appear here a minute later." : <>Please try again in a moment. Meanwhile, the <Link to="/notes" className="font-semibold text-primary hover:underline">study notes</Link> are all here.</>}</p></section>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-muted-foreground">No files yet. Read the <Link to="/notes" className="font-semibold text-primary hover:underline">study notes</Link> meanwhile.</p>
        ) : (
          <>
            {data.partial && <p className="mb-6 text-[15px] text-muted-foreground">Only the newest files are listed. Search to find an older one.</p>}
            {groups.length === 0 && <p className="py-10 text-center text-muted-foreground">Nothing matches “{q}”.</p>}
            {groups.map(([name, list]) => {
              const some = full.has(name) || term ? list : list.slice(0, 8);
              return (
                <section key={name} className="mb-10">
                  <h2 className="font-serif text-2xl font-bold">{name} <span className="font-sans text-base font-normal text-muted-foreground">{list.length}</span></h2>
                  <ul className={`mt-1 ${rowGrid}`}>
                    {some.map((r) => (
                      <li key={r.file[0]} className="flex min-w-0 items-center gap-2 border-b border-border py-3">
                        <button type="button" onClick={() => open(r)} className="group flex min-w-0 flex-1 items-center gap-3.5 text-left">
                          <FileThumb id={r.file[0]} kind={r.file[2]} className="h-14 w-11" />
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-[15px] font-semibold leading-snug group-hover:text-primary">{tidyTitle(r.cat?.title || cleanName(r.file[1]))}</span>
                            <span className="mt-0.5 block text-[13px] text-muted-foreground">{KIND_LABEL[r.file[2]]}{r.cat?.sorted ? ` · ${r.cat.type}` : r.where.length > 1 ? ` · ${r.where.slice(1).join(", ")}` : ""}{isNew(r) && <> · <span className="font-semibold text-primary">New</span></>}</span>
                          </span>
                        </button>
                        <a href={downloadUrl(r.file[0])} onClick={(e) => { e.preventDefault(); startDownload(r.file[0], r.file[1]); }} aria-label={`Download ${cleanName(r.file[1])}`} className="shrink-0 rounded-lg p-2.5 text-muted-foreground hover:bg-primary/10 hover:text-primary"><Download className="h-4 w-4" aria-hidden /></a>
                      </li>
                    ))}
                  </ul>
                  <MoreButton left={list.length - some.length} onClick={() => setFull((s) => new Set(s).add(name))} />
                </section>
              );
            })}
          </>
        )}
      </div>
      <DriveFileViewer items={viewer.items} index={viewer.index} onIndexChange={(i) => setViewer((v) => ({ ...v, index: i }))} onDownload={(f) => startDownload(f[0], f[1])} where="New lecture files" />
    </main>
  );
}
