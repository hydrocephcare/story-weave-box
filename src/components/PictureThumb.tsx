import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { Picture } from "@/lib/pictures";
import { iconFor } from "@/components/UnitTile";
import { cn } from "@/lib/utils";

/** The small picture beside a row. An item without its own picture shows its subject's icon, never a borrowed photo. */
export default function PictureThumb({ picture, title, icon, size = 250, className }: { picture: Picture | null; title: string; icon?: LucideIcon; size?: 250 | 500; className?: string }) {
  const [broken, setBroken] = useState(false);
  const Icon = icon ?? iconFor(title);
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/10 text-primary", picture && !broken && "bg-white ring-1 ring-border", className)}>
      {picture && !broken
        ? <img src={picture.url(size)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className="h-full w-full object-cover" />
        : <Icon className="h-5 w-5" aria-hidden />}
    </span>
  );
}
