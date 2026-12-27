import type { ReactNode } from "react";
import PageBand from "@/components/PageBand";
import { Skeleton } from "@/components/ui/skeleton";

export type ContestPart = "briefing" | "register" | "lobby" | "progress" | "leaderboard";
const PARTS: { id: ContestPart; label: string }[] = [
  { id: "briefing", label: "Briefing" },
  { id: "register", label: "Registration" },
  { id: "lobby", label: "Lobby" },
  { id: "progress", label: "My progress" },
  { id: "leaderboard", label: "Leaderboard" },
];

/** The band and menu shared by every page of one contest. */
export default function ContestFrame({ slug, contest, part, title, lead, aside, children }: { slug: string; contest?: string; part: ContestPart; title: string; lead?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  const label = PARTS.find((p) => p.id === part)!.label;
  return (
    <div>
      <PageBand
        crumbs={[{ label: "Home", to: "/" }, { label: "Contests", to: "/contests" }, ...(contest && part !== "briefing" ? [{ label: contest, to: `/contests/${slug}/briefing` }] : []), { label }]}
        title={title} lead={lead} aside={aside}
        links={PARTS.map((p) => ({ to: `/contests/${slug}/${p.id}`, label: p.label }))} here={`/contests/${slug}/${part}`}
      />
      <div className="mx-auto max-w-6xl px-5 py-6 sm:py-8">{children}</div>
    </div>
  );
}

export function ContestLoading({ slug, part, title }: { slug: string; part: ContestPart; title: string }) {
  return <ContestFrame slug={slug} part={part} title={title}><div className="max-w-2xl space-y-4" aria-label="Loading"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div></ContestFrame>;
}
