import { Link } from "react-router-dom";
import { iconFor } from "@/components/UnitTile";
import { cn } from "@/lib/utils";

/** A unit as a picture: the subject's photograph with its name and size on it. Units with no photograph get the subject's icon. */
export default function UnitPhotoTile({ name, detail, to, photo, className }: { name: string; /** from photosOnce(), so that no picture is repeated on the page */ photo?: string; detail: string; to: string; className?: string }) {
  const Icon = iconFor(name);
  return (
    <Link to={to} className={cn("group relative flex aspect-[4/3] min-w-0 flex-col justify-end overflow-hidden rounded-xl bg-[hsl(var(--ink-soft))] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--highlight))] focus-visible:ring-offset-2 focus-visible:ring-offset-background", className)}>
      {photo
        ? <img src={photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
        : <Icon className="absolute right-3.5 top-3.5 h-7 w-7 sm:h-10 sm:w-10 text-white/25" aria-hidden />}
      <span className="absolute inset-0 bg-gradient-to-t from-[hsl(195_45%_7%/0.95)] via-[hsl(195_45%_7%/0.6)] to-[hsl(195_45%_7%/0.15)]" aria-hidden />
      <span className="relative p-3.5 sm:p-4">
        <span className="line-clamp-2 text-[15px] font-bold leading-snug sm:text-base">{name}</span>
        <span className="mt-0.5 block text-xs text-white/80">{detail}</span>
      </span>
    </Link>
  );
}
