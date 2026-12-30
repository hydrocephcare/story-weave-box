import { shareCard } from "@/lib/seo";
import { DESK_CATEGORIES, newsPath } from "@/lib/news";
import { useState, useEffect, useRef } from "react";
import { useParams, Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2, ArrowLeft, Clock, BookOpen, Share2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { buildStoryPath, extractStoryIdFromParam, SITE_URL, stripRichText, updateMetaTags } from "@/lib/seo";
import ShareButtons from "@/components/ShareButtons";
import DOMPurify from "dompurify";
import { Pencil, Trash2 } from "lucide-react";
import StoryComposer from "@/components/StoryComposer";
import { useOwnerTag } from "@/lib/storyOwner";
import { isGeneratedThumb } from "@/lib/storyShare";
import { Helmet } from "react-helmet-async";
import { KeywordLinkProvider, linkifyText, useKeywordLinks } from "@/lib/keyword-link";
import { slugify, useHashFlash } from "@/lib/deep-link";
import { tidyStory } from "@/lib/tidyStory";
import FinalistBadge from "@/components/FinalistBadge";
import AuthorCard from "@/components/AuthorCard";
import StoryActions from "@/components/StoryActions";
import AuthorChip from "@/components/AuthorChip";
import { StoryComments, StoryReads } from "@/components/StorySocial";
import { authorFromContent, photoTag } from "@/lib/storyAuthor";
import { uploadStoryImage } from "@/lib/storyImage";
import { useAuth } from "@/hooks/useAuth";
import StoryMore from "@/components/StoryMore";

export default function StoryRead() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  useHashFlash();
  const [story, setStory] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [authorPhotoBusy, setAuthorPhotoBusy] = useState(false);
  const authorPhotoInput = useRef<HTMLInputElement>(null);
  const { isAdmin } = useAuth();
  const ownerTag = useOwnerTag();
  const isOwner = Boolean(ownerTag && story?.tags?.includes(ownerTag));

  const ogUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${location.pathname}${location.search}`
      : location.pathname;
  const title = story?.title
    ? `${story.title} | Stories`
    : "Stories";
  const description =
    story?.content
      ? stripRichText(story.content || "", 160) ||
        "Read original stories, experiences and ideas from writers around the world."
      : "Read original stories, experiences and ideas from writers around the world.";
  const keywords =
    "Stories, personal stories, articles, experiences, ideas, community writing, health, education, culture, technology";

  useEffect(() => {
    const handleScroll = () => {
      const el = document.documentElement;
      const scrolled = el.scrollTop;
      const total = el.scrollHeight - el.clientHeight;
      setScrollProgress(total > 0 ? (scrolled / total) * 100 : 0);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const storyId = extractStoryIdFromParam(id);
    if (!storyId && !id) {
      setStory(null);
      setLoading(false);
      return;
    }

    const pick = () => supabase
      .from("stories")
      .select("id,title,content,category,published,created_at,cover_image_url,meta_title,meta_description,og_image_url,slug,tags");
    const one = (q: ReturnType<typeof pick>) => storyId ? q.eq("id", storyId) : q.eq("slug", String(id));
    let on = true;
    // A published story comes from the copy shared by all visitors, so a slow database does not hide it. Drafts are asked for only after that.
    const load = async () => {
      for (let turn = 0; turn < 3; turn++) {
        const open = await one(pick()).eq("published", true).is("deleted_at", null).limit(1).then((r) => r, (error) => ({ data: null, error }));
        if (open.data?.length) return { data: open.data[0], failed: false };
        if (!open.error) {
          const own = await one(pick()).limit(1).then((r) => r, (error) => ({ data: null, error }));
          return { data: own.data?.[0] ?? null, failed: false };
        }
        await new Promise((r) => setTimeout(r, 1500 * (turn + 1)));
      }
      return { data: null, failed: true };
    };
    setFailed(false);
    void load().then(({ data, failed: broke }) => {
        if (!on) return;
        setFailed(broke);
        if (data?.slug && DESK_CATEGORIES.includes(data.category)) { navigate(newsPath(data as { slug: string; category: string }), { replace: true }); return; }
        setStory(data);
        setLoading(false);
        if (data) {
          const canonicalPath = buildStoryPath(data as { id: string; title: string; slug?: string | null });
          if (location.pathname !== canonicalPath) {
            navigate(canonicalPath, { replace: true });
          }
          const url = `${SITE_URL}${canonicalPath}`;
          const fallbackDesc = stripRichText(data.content || "", 160);
          const metaTitle = (data as any).meta_title || `${data.title} Stories`;
          const metaDesc = (data as any).meta_description || fallbackDesc;
          const image = (data as any).og_image_url || data.cover_image_url || shareCard(data.title, "Stories");
          updateMetaTags({ title: metaTitle, description: metaDesc, image, url, type: "article" });
        }
      });
    return () => { on = false; };
  }, [id, location.pathname, navigate, reloadKey]);

  const storyUrl = story ? `${SITE_URL}${buildStoryPath(story)}` : "";

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading story…</p>
        </div>
      </div>
    );
  }

  if (!story && failed) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-24 text-center">
        <p className="font-serif text-2xl font-bold">This story is taking too long to load</p>
        <p className="mt-2 text-base text-muted-foreground">The story is safe. The connection was slow just now.</p>
        <button type="button" onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }} className="mt-6 rounded-xl bg-primary px-5 py-2.5 font-bold text-primary-foreground hover:opacity-90">Try again</button>
      </div>
    );
  }

  if (!story) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-24 text-center">
        <p className="text-lg font-semibold text-foreground">Story not found</p>
        <p className="mt-2 text-sm text-muted-foreground">This story may have been removed or the link is broken.</p>
        <Link to="/stories" className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
          <ArrowLeft className="h-4 w-4" /> Back to stories
        </Link>
      </div>
    );
  }

  // a placeholder title such as "1.1" is shown as the writer's story instead
  const shownTitle = /[A-Za-z]{3,}/.test(String(story.title)) ? story.title : `${authorFromContent(story.content || "")?.name.split(" ")[0] ?? "A writer"}'s story`;
  // the byline is shown by the author chip, so it is not repeated in the text
  const storyContent = tidyStory((story.content || "").replace(/^\s*<p><em>By [^<]*<\/em><\/p>/i, ""));
  const descText = String((story as any).meta_description ?? "").replace(/…$/, "").replace(/\s+/g, " ").trim();
  const descDup = descText.length > 20 && stripRichText(storyContent).replace(/\s+/g, " ").trim().toLowerCase().startsWith(descText.slice(0, 50).toLowerCase());
  const isHtml = /<[a-z][\s\S]*>/i.test(storyContent);
  const plainForCount = stripRichText(storyContent);
  const wordCount = plainForCount.split(/\s+/).filter(Boolean).length || 0;
  const readTime = Math.max(1, Math.ceil(wordCount / 200));

  const renderInline = (text: string, linkCtx: ReturnType<typeof useKeywordLinks>) => {
    const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return parts.map((part, j) => {
      if (part.startsWith("**") && part.endsWith("**"))
        return <strong key={j} className="font-bold text-foreground">{linkifyText(part.slice(2, -2), linkCtx, `ss${j}`)}</strong>;
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
        return <em key={j} className="italic text-foreground/80">{linkifyText(part.slice(1, -1), linkCtx, `se${j}`)}</em>;
      return <span key={j}>{linkifyText(part, linkCtx, `st${j}`)}</span>;
    });
  };

  const renderMarkdown = (content: string, linkCtx: ReturnType<typeof useKeywordLinks>) => {
    const cleaned = content.replace(/^(\s*---\s*\n)+/, "");
    const lines = cleaned.split("\n");
    const elements: React.ReactNode[] = [];
    let listBuffer: React.ReactNode[] = [];

    const flushList = (i: number) => {
      if (listBuffer.length > 0) {
        elements.push(
          <ul key={`list-${i}`} className="my-4 space-y-1.5 pl-6">
            {listBuffer}
          </ul>
        );
        listBuffer = [];
      }
    };

    lines.forEach((line: string, i: number) => {
      const trimmed = line.trim();

      if (trimmed.startsWith("# ")) {
        flushList(i);
        elements.push(
          <h1 key={i} id={slugify(trimmed.slice(2))} className="mb-4 mt-10 scroll-mt-20 font-serif text-2xl font-bold leading-tight text-foreground sm:text-3xl">
            {renderInline(trimmed.slice(2), linkCtx)}
          </h1>
        );
        return;
      }
      if (trimmed.startsWith("## ")) {
        flushList(i);
        elements.push(
          <h2 key={i} id={slugify(trimmed.slice(3))} className="mb-3 mt-8 scroll-mt-20 border-l-4 border-primary pl-3 font-serif text-xl font-bold text-foreground sm:text-2xl">
            {renderInline(trimmed.slice(3), linkCtx)}
          </h2>
        );
        return;
      }
      if (trimmed.startsWith("### ")) {
        flushList(i);
        elements.push(
          <h3 key={i} id={slugify(trimmed.slice(4))} className="mb-2 mt-6 scroll-mt-20 font-serif text-lg font-semibold text-foreground">
            {renderInline(trimmed.slice(4), linkCtx)}
          </h3>
        );
        return;
      }
      if (/^[-*_]{3,}$/.test(trimmed)) {
        flushList(i);
        elements.push(
          <div key={i} className="my-8 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <div className="h-1.5 w-1.5 rounded-full bg-primary/40" />
            <div className="h-px flex-1 bg-border" />
          </div>
        );
        return;
      }
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        listBuffer.push(
          <li key={i} className="flex items-start gap-2 text-[15px] leading-relaxed text-foreground/85">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            <span>{renderInline(trimmed.slice(2), linkCtx)}</span>
          </li>
        );
        return;
      }
      if (trimmed.startsWith("> ")) {
        flushList(i);
        elements.push(
          <blockquote key={i} className="my-5 rounded-r-lg border-l-4 border-primary bg-primary/5 px-5 py-4 italic text-foreground/80">
            <p className="text-[15px] leading-relaxed">{renderInline(trimmed.slice(2), linkCtx)}</p>
          </blockquote>
        );
        return;
      }

      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        flushList(i);
        elements.push(
          <figure key={i} className="my-6 overflow-hidden rounded-xl border border-border">
            <img src={imgMatch[2]} alt={imgMatch[1] || "Story image"} loading="lazy" className="w-full object-cover" />
            {imgMatch[1] && <figcaption className="px-4 py-2 text-center text-xs text-muted-foreground">{imgMatch[1]}</figcaption>}
          </figure>
        );
        return;
      }

      if (!trimmed) {
        flushList(i);
        elements.push(<div key={i} className="h-2" />);
        return;
      }

      flushList(i);
      elements.push(
        <p key={i} className="mb-4 text-[15.5px] leading-[1.85] text-foreground/85 sm:text-base">
          {renderInline(line, linkCtx)}
        </p>
      );
    });

    flushList(lines.length);
    return elements;
  };

  return (
    <>
      {/* Reading progress bar */}
      <div
        className="fixed left-0 top-0 z-50 h-0.5 bg-primary transition-all duration-150"
        style={{ width: `${scrollProgress}%` }}
      />

      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content={keywords} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={ogUrl} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
      </Helmet>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="mx-auto max-w-4xl px-5 pb-16 pt-6 sm:px-6 sm:pt-10 lg:px-8"
      >
        {/* Back link */}
        <Link
          to="/stories"
          className="mb-8 inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to stories
        </Link>

        {/* Admin-only author photo override. The original owner tag remains unchanged. */}
        {isAdmin && (
          <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground">Story author photo</p>
              <p className="text-xs text-muted-foreground">Upload the writer’s profile photo shown beside the byline and in the author card. This does not transfer story ownership.</p>
            </div>
            <input
              ref={authorPhotoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                setAuthorPhotoBusy(true);
                try {
                  const url = await uploadStoryImage(file);
                  const nextTags = (story.tags ?? []).filter((tag: string) => !tag.startsWith("photo:"));
                  const tag = photoTag(url);
                  if (!tag) throw new Error("The uploaded image URL could not be saved.");
                  const { error } = await supabase.from("stories").update({ tags: [...nextTags, tag] }).eq("id", story.id);
                  if (error) throw error;
                  setStory((current: any) => current ? { ...current, tags: [...nextTags, tag] } : current);
                  window.alert("The story author photo has been updated.");
                } catch (error) {
                  window.alert(error instanceof Error ? error.message : "Could not update the author photo. Please try again.");
                } finally {
                  setAuthorPhotoBusy(false);
                }
              }}
            />
            <button type="button" disabled={authorPhotoBusy} onClick={() => authorPhotoInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-bold text-primary-foreground disabled:opacity-60">
              {authorPhotoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
              {authorPhotoBusy ? "Uploading…" : "Change author photo"}
            </button>
          </div>
        )}

        {/* Header */}
        {isOwner && (
          <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
            <p className="min-w-0 flex-1 text-sm"><strong>This is your story.</strong> <span className="text-muted-foreground">Only you see these buttons.</span></p>
            <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-bold text-primary-foreground"><Pencil className="h-4 w-4" /> Edit</button>
            <button type="button" onClick={async () => {
              if (!window.confirm("Delete this story? It will disappear from Stories.")) return;
              const { error } = await supabase.from("stories").update({ deleted_at: new Date().toISOString() }).eq("id", story.id).contains("tags", [ownerTag as string]);
              if (!error) navigate("/stories", { replace: true });
            }} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2 text-sm font-bold text-muted-foreground hover:border-destructive hover:text-destructive"><Trash2 className="h-4 w-4" /> Delete</button>
          </div>
        )}
        {isOwner && <StoryComposer open={editing} editing={story} onClose={() => setEditing(false)} onPublished={() => setReloadKey((k) => k + 1)} />}
        <header className="mb-8">
          {story.category && story.category !== "Uncategorized" && (
            <span className="mb-4 inline-block rounded-full bg-primary/10 px-3.5 py-1 text-[11px] font-bold text-primary">
              {story.category}
            </span>
          )}

          {story.tags?.includes("year-7") && <p className="mb-3"><FinalistBadge className="h-7 w-7" label /></p>}

          <h1 className="font-serif text-[1.75rem] font-bold leading-[1.25] text-foreground sm:text-[2.25rem]">{shownTitle}</h1>

          <AuthorChip storyId={story.id} content={story.content || ""} tags={story.tags} />

          {((story as any).meta_description || "") && !descDup && !String((story as any).meta_description).toLowerCase().startsWith(String(story.title).toLowerCase().slice(0, 40)) && (
            <p className="mt-3 font-serif text-[1.05rem] leading-relaxed text-muted-foreground">
              {(story as any).meta_description}
            </p>
          )}

          {/* Meta row */}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-border py-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground/70">
              {new Date(story.created_at).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              {readTime} min read
            </span>
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              {wordCount.toLocaleString()} words
            </span>
            <StoryReads storyId={story.id} />
          </div>

          {/* Reviewed badge + share */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                <svg viewBox="0 0 20 20" className="h-3 w-3" fill="currentColor">
                  <path d="M16.7 5.3a1 1 0 010 1.4l-7.5 7.5a1 1 0 01-1.4 0L3.3 9.7a1 1 0 011.4-1.4l3.8 3.8 6.8-6.8a1 1 0 011.4 0z" />
                </svg>
              </span>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-foreground">{story.tags?.includes("student") ? "Written by a student" : "Community writer"}</p>
                <p className="text-[11px] text-muted-foreground">{story.tags?.includes("student") ? "Shared in their own words" : "Shared with Stories readers"}</p>
              </div>
            </div>
            <div className="shrink-0">
              <ShareButtons url={storyUrl} title={story.title} variant="full" />
            </div>
          </div>
          <StoryActions id={story.id} title={story.title} text={plainForCount} />
        </header>

        {/* Cover image */}
        {story.cover_image_url && !isGeneratedThumb(story.cover_image_url) && (
          <figure className="mb-8 overflow-hidden rounded-2xl border border-border shadow-sm">
            <img
              src={story.cover_image_url}
              alt={story.title}
              loading="lazy"
              className="aspect-[16/9] max-h-[420px] w-full object-cover object-center"
            />
          </figure>
        )}

        {/* Article body */}
        <article className="prose-custom story-magazine-md mx-auto max-w-[44rem]">
          <KeywordLinkProvider currentPath={buildStoryPath(story)} currentTitle={story.title}>
            <StoryContentBody storyContent={storyContent} isHtml={isHtml} renderMarkdown={renderMarkdown} />
          </KeywordLinkProvider>
        </article>

        <AuthorCard storyId={story.id} content={story.content || ""} tags={story.tags} />

        <StoryComments storyId={story.id} />

        <StoryMore id={story.id} category={story.category} />

        {/* Footer share */}
        <div className="mt-12 flex flex-col items-center gap-4 border-t border-border pt-8 text-center">
          <p className="text-sm font-medium text-muted-foreground">Found this helpful? Share it.</p>
          <ShareButtons url={storyUrl} title={story.title} variant="full" />
          <Link
            to="/stories"
            className="mt-2 inline-flex items-center gap-2 text-sm text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> More stories
          </Link>
        </div>
      </motion.div>
    </>
  );
}

function StoryContentBody({ storyContent, isHtml, renderMarkdown }: { storyContent: string; isHtml: boolean; renderMarkdown: (content: string, linkCtx: ReturnType<typeof useKeywordLinks>) => React.ReactNode[] }) {
  const linkCtx = useKeywordLinks();
  if (isHtml) {
    return (
      <div
        className="story-prose story-magazine max-w-none text-[17px] leading-8 sm:text-[18px] sm:leading-9 lg:text-[19px]"
        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(storyContent, { ADD_ATTR: ["target", "rel"] }) }}
      />
    );
  }
  return <>{renderMarkdown(storyContent, linkCtx)}</>;
}
