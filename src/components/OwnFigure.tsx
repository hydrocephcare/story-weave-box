import { useState } from "react";
import type { OwnPicture } from "@/lib/pictures";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Some archives file a caption as "Title: ... Description: ... See also http://...": only the words that describe the picture are kept. */
const ENGLISH = /\b(?:the|of|and|with|from|showing|shows|is|are|by|on)\b/i, FOREIGN = /[äöüßñãõąęłńśźż]|\b(?:der|die|das|und|mit|bei|im|nach|ohne|eine?[rs]?|links|rechts|les|des|une|dans|sur|avec|del|los|las|para|con|della|di|een|het|van)\b/gi;
/** A caption in another language helps few readers; the page's own title is shown in its place. */
const readable = (t: string) => (!ENGLISH.test(t) && (t.match(FOREIGN)?.length ?? 0) >= 2 ? "" : t);
export const tidyCaption = (text: string) => readable(String(text || "").replace(/^\s*Title:.*?Description:\s*/is, "").replace(/\s*(See also:?\s*)?https?:\/\/\S+/gi, "").trim());

/** A picture that belongs to this page only, with its caption and credit. Tap to enlarge. */
export default function OwnFigure({ picture, title, hero, wide, className }: { picture: OwnPicture; title: string; hero?: boolean; wide?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  const photo = /\.jpe?g$/i.test(picture.id); // a photograph fills its frame; a labelled drawing is never cropped
  const caption = tidyCaption(picture.caption) || title;
  const credit = [picture.credit, picture.licence].filter(Boolean).join(", ");
  return (
    <figure className={className}>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Enlarge: ${caption}`} className={cn("block w-full cursor-zoom-in overflow-hidden rounded-2xl", wide ? "bg-muted" : "bg-white", !hero && "border border-border")}>
        <img src={picture.url(hero ? 500 : 960)} alt={caption} loading={hero || wide ? "eager" : "lazy"} decoding="async" onError={() => setBroken(true)} className={cn("mx-auto w-full", wide ? "max-h-[28rem] object-contain" : hero ? (photo ? "aspect-[4/3] object-cover" : "aspect-[4/3] object-contain p-3") : cn("max-h-[30rem] object-contain", !photo && "p-3"))} />
      </button>
      <figcaption className={cn("mt-2 text-[13px] leading-relaxed", hero ? "text-white/60" : "text-muted-foreground")}>
        {!hero && <span className="block text-base text-foreground/85">{caption}</span>}
        <a href={picture.page} target="_blank" rel="noreferrer" className="hover:underline">{credit || "Picture credit"}</a>
      </figcaption>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
          <DialogTitle className="pr-8 text-base">{caption}</DialogTitle>
          <DialogDescription className="text-xs">{credit}</DialogDescription>
          <img src={picture.url(960)} alt={caption} className="mx-auto max-h-[70dvh] w-auto rounded-lg bg-white" />
        </DialogContent>
      </Dialog>
    </figure>
  );
}
