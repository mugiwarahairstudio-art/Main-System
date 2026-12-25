import Image from "next/image";
import type { SitePhoto } from "@/content/photos";
import { cn } from "@/lib/cn";

/** Fills its box. Shows a labelled placeholder until the photo exists. */
export function Photo({ photo, sizes, className }: { photo: SitePhoto; sizes: string; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-xl bg-ink", className)}>
      {photo.src ? (
        <Image src={photo.src} alt={photo.alt} fill sizes={sizes} className="object-cover" />
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- static decorative SVG */}
          <img src="/weave.svg" alt="" className="absolute top-[15%] left-[30%] size-[130%] max-w-none object-cover opacity-25" />
          <p className="absolute bottom-4 left-4 rounded-full bg-paper px-3 py-1 text-sm font-semibold text-ink">
            Photo to come: {photo.alt.toLowerCase()}
          </p>
        </>
      )}
    </div>
  );
}
