import Image from "next/image";
import type { SitePhoto } from "@/content/photos";
import { cn } from "@/lib/cn";

/** Fills its box. Without a photo it is a plain dark field. */
export function Photo({
  photo,
  sizes,
  className,
  imageClassName,
  priority,
}: {
  photo: SitePhoto;
  sizes: string;
  className?: string;
  imageClassName?: string;
  /** For the one photo visible at first paint. */
  priority?: boolean;
}) {
  return (
    <div className={cn("relative overflow-hidden bg-ink", className)}>
      {photo.src && (
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes={sizes}
          preload={priority}
          className={cn("object-cover", imageClassName)}
        />
      )}
    </div>
  );
}
