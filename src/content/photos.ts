/**
 * Every photo on the public site. To add one: put the file in public/photos/ and set `src`, for example
 *   hero: { src: "/photos/hero.jpg", alt: "A stylist finishing a cut by the window" }
 * While `src` is null the site shows a labelled placeholder. Landscape photos about 1600 px wide work best.
 * Team photos are set per person in the admin dashboard.
 */
export type SitePhoto = { src: string | null; alt: string };

export const PHOTOS = {
  "work-1": { src: null, alt: "Finished haircut, side view" },
  "work-2": { src: null, alt: "Stylist at work" },
  // One per studio, keyed by the studio's web address (slug).
  "studio-1": { src: null, alt: "Studio 1 interior" },
  "studio-2": { src: null, alt: "Studio 2 interior" },
} satisfies Record<string, SitePhoto>;

export const studioPhoto = (slug: string): SitePhoto =>
  (PHOTOS as Record<string, SitePhoto>)[slug] ?? { src: null, alt: "Studio interior" };
