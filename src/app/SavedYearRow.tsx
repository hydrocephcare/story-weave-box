import { useEffect, useState } from "react";
import { DownloadCloud } from "lucide-react";
import AppList from "@/app/AppList";
import { saveForStudy } from "@/app/keepOffline";
import { savedInfo, type SavedInfo } from "@/lib/savedYear";

const when = (at: number) => { const d = Math.floor((Date.now() - at) / 86_400_000); return d < 1 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };
const SIZE: Record<number, string> = { 1: "1 MB", 2: "2 MB", 3: "4 MB", 4: "6 MB", 5: "1 MB", 6: "1 MB" };

/** Puts the student's year on the phone: every note, question set and card deck. */
export default function SavedYearRow({ year }: { year: number }) {
  const [info, setInfo] = useState<SavedInfo | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [failed, setFailed] = useState("");
  useEffect(() => {
    const read = () => void savedInfo().then(setInfo);
    read();
    window.addEventListener("ompath:saved-year", read);
    return () => window.removeEventListener("ompath:saved-year", read);
  }, []);
  const mine = info?.year === year ? info : null;
  const save = () => {
    if (percent !== null) return;
    if (navigator.onLine === false) { setFailed("Connect to the internet first."); return; }
    setFailed(""); setPercent(0);
    saveForStudy(year, setPercent).catch((e: Error) => setFailed(`Not saved. ${e.message} Tap to try again.`)).finally(() => setPercent(null));
  };
  const detail = percent !== null ? `Saving Year ${year}, ${percent}%`
    : failed || (mine ? `Year ${year} is on this phone: ${mine.articles} notes, ${mine.mcq_sets} question sets, ${mine.flashcard_sets} card decks. Updated ${when(mine.at)}.`
      : `Save Year ${year} on this phone, about ${SIZE[year]}: notes, questions and cards.`);
  return <AppList title="Without internet" rows={[{ label: "Study without internet", detail, icon: DownloadCloud, onClick: save, end: <span className="shrink-0 text-[15px] font-bold text-primary">{percent !== null ? `${percent}%` : mine ? "Update" : "Save"}</span> }]} />;
}
