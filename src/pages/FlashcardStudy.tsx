import { shareCard } from "@/lib/seo";
import { useState, useEffect, useMemo } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import PageBand from "@/components/PageBand";
import { getFlashcardSetBySlugOrId, getCategoryDisplayName, buildFlashcardPath, type FlashcardSet } from "@/lib/store";
import { Button } from "@/components/ui/button";
import FlashcardDeck from "@/components/FlashcardDeck";
import ShareButtons from "@/components/ShareButtons";
import StudyControls from "@/components/StudyControls";
import HelpfulVote from "@/components/HelpfulVote";
import { KeywordLinkProvider } from "@/lib/keyword-link";
import { useHashFlash } from "@/lib/deep-link";
import { markFlashcardVisited } from "@/lib/progress-store";
import { SITE_URL, stripRichText, updateMetaTags } from "@/lib/seo";
import { useTopicThumbnail } from "@/lib/topicThumbnail";
import { resourceSeoTitle } from "@/lib/resourceSeoTitle";
import { useAccess } from "@/lib/access";
import { useAuth } from "@/hooks/useAuth";
import { Paywall } from "@/components/Paywall";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";


export default function FlashcardStudy() {
  const { id: param } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  useHashFlash();
  const [loading, setLoading] = useState(true);
  const [set, setSet] = useState<FlashcardSet | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!param) return;
    setFailed(false); setLoading(true);
    getFlashcardSetBySlugOrId(param)
      .then((s) => {
        setSet(s);
        if (s) {
          markFlashcardVisited(s.id);
          const canonical = buildFlashcardPath(s);
          if (location.pathname !== canonical) navigate(canonical, { replace: true });
          const metaTitle = resourceSeoTitle(s.meta_title?.trim() || s.title, s.slug, s.category, "Flashcards");
          const metaDesc = s.meta_description?.trim()
            || `Study ${s.title} flashcards. Interactive medical study cards for health students.`;
          updateMetaTags({
            title: metaTitle,
            description: metaDesc,
            image: s.og_image_url || shareCard(s.title, "Flashcards"),
            url: `${SITE_URL}${canonical}`,
            type: "article",
          });
        }
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
    // Deliberately keyed on `param` alone: `location.pathname` is read only to
    // decide whether a canonical-URL redirect is needed, and including it (or
    // `navigate`) here would re-run this fetch on every redirect it triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [param, tries]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!set) {
    return (
      <main className="pb-16">
        <PageBand crumbs={[{ label: "Home", to: "/" }, { label: "Flashcards", to: "/flashcards" }]} title={failed ? "This deck did not load" : "We could not find that deck"} lead={failed ? "The connection dropped. The cards are still there." : "It may have been removed, or the address may be wrong."} />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-6 sm:py-8">
          {failed && <button type="button" onClick={() => setTries((n) => n + 1)} className="rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Try again</button>}
          <Link to="/flashcards" className="font-semibold text-primary underline-offset-4 hover:underline">All decks</Link>
        </div>
      </main>
    );
  }

  return <FlashcardStudyInner set={set} />;
}

function FlashcardStudyInner({ set }: { set: FlashcardSet }) {
  const access = useAccess();
  const { user } = useAuth();
  const [unlockOpen, setUnlockOpen] = useState(false);
  const unitName = getCategoryDisplayName(set.category);
  const shareUrl = `${SITE_URL}${buildFlashcardPath(set)}`;
  const date = new Date(set.updated_at || set.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const shortTitle = set.title.replace(/\s*[:—–-]?\s*Flashcards?$/i, "");
  const aiMeta = useMemo(() => { try { return JSON.parse(set.original_notes || "{}") as { review_status?: string; reviewer_model?: string; source_path?: string }; } catch { return {}; } }, [set.original_notes]);
  const sharedAiDeck = set.source_type === "ai_generated" && aiMeta.review_status === "passed";
  const cards = useMemo(() => set.cards.map((c, idx) => ({ question: c.question, answer: c.answer, setId: set.id, idx })), [set]);
  const ownsSet = Boolean(user?.id && set.owner_id === user.id);
  const isLocked = !sharedAiDeck && !access.loading && !access.isFree && !access.hasPass && !access.isAdmin && !ownsSet;
  const previewOnly = access.loading || isLocked;
  const freeRatio = access.loading ? 0.25 : access.settings.freeRatio;
  const freeCount = Math.min(cards.length, Math.max(1, Math.ceil(cards.length * freeRatio)));
  const visibleCards = previewOnly ? cards.slice(0, freeCount) : cards;
  const lockedCount = Math.max(0, cards.length - visibleCards.length);

  return (
    <div className="mx-auto max-w-xl px-3 pb-16 pt-1 sm:px-6">
      {/* the deck is the first thing on the page: nothing to scroll past */}
      <KeywordLinkProvider currentPath={buildFlashcardPath(set)} currentTitle={set.title}>
        <FlashcardDeck cards={visibleCards} title={set.title} category={set.category} mcqSource={(set as unknown as { source_reference?: string | null }).source_reference ?? null} />
      </KeywordLinkProvider>


      {isLocked && lockedCount > 0 && (
        <section className="mt-6 rounded-2xl border border-primary/20 bg-card p-5 text-center">
          <p className="text-sm font-bold text-foreground">{lockedCount} more cards are in this deck</p>
          <p className="mt-1 text-xs text-muted-foreground">You have studied the free preview. Unlock the deck to continue with all {cards.length} flashcards.</p>
          <Button className="mt-4" onClick={() => setUnlockOpen(true)}>Unlock full deck</Button>
        </section>
      )}
      <Dialog open={unlockOpen} onOpenChange={setUnlockOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-bold">Unlock this flashcard deck</DialogTitle>
            <DialogDescription>{lockedCount} locked cards in “{set.title}”. Your progress will be preserved.</DialogDescription>
          </DialogHeader>
          <div className="p-1">
            <Paywall settings={access.settings} hiddenCount={lockedCount} label="flashcards" onUnlocked={(pass) => { access.applyPass(pass); setUnlockOpen(false); }} headline={`Unlock ${lockedCount} cards`} blurb={`Get access to all ${cards.length} flashcards in this deck.`} />
          </div>
        </DialogContent>
      </Dialog>
      <section className="mt-10 border-t border-border pt-6">
        <p className="text-sm text-muted-foreground">{unitName && unitName !== "Uncategorized" ? `${unitName}. ` : ""}Updated {date}.</p>
        {sharedAiDeck && <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">✓ Checked by AI · not clinician-reviewed · shared and free to study</p>}
        {sharedAiDeck && aiMeta.source_path && <Link to={aiMeta.source_path} className="mt-2 inline-flex text-sm font-semibold text-primary hover:underline">Open source study page</Link>}
        <div className="mt-4"><StudyControls resourceType="flashcard" resourceId={set.id} title={shortTitle} /></div>
        <ShareButtons url={shareUrl} title={shortTitle} description={`Flashcards: ${shortTitle}`} variant="full" className="mt-5" />
        <div className="mt-6"><HelpfulVote resourceType="flashcard" resourceId={set.id} /></div>
      </section>
    </div>
  );
}
