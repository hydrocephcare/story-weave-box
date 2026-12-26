import { useState } from "react";
import type { OwnPicture } from "@/lib/pictures";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** A picture that belongs to this page only, with its caption and credit. Tap to enlarge. */
export default function OwnFigure({ picture, title, hero, className }: { picture: OwnPicture; title: string; hero?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  const caption = picture.caption || title;
  const credit = [picture.credit, picture.licence].filter(Boolean).join(", ");
  return (
    <figure className={className}>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Enlarge: ${caption}`} className="block w-full cursor-zoom-in overflow-hidden rounded-xl bg-white">
        <img src={picture.url(hero ? 500 : 960)} alt={caption} loading={hero ? "eager" : "lazy"} decoding="async" onError={() => setBroken(true)} className={cn("mx-auto w-full object-contain", hero ? "aspect-[4/3]" : "max-h-[26rem]")} />
      </button>
      <figcaption className={cn("mt-2 text-xs leading-relaxed", hero ? "text-white/60" : "text-muted-foreground")}>
        {!hero && <span className="block text-sm text-foreground/80">{caption}</span>}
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
