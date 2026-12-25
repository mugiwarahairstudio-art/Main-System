/**
 * Every photo on the public site. To change one, put the new file in public/photos/ and point `src` at it.
 * These are free Unsplash stand-ins (credits in docs/photos.md), not pictures of the studio or its clients.
 * Portrait photos about 1200 px wide work best; `hero` can be wider. Team photos are set in the admin dashboard.
 */
export type SitePhoto = { src: string | null; alt: string };

export const PHOTOS = {
  hero: { src: "/photos/hero.jpg", alt: "A client having her hair rinsed at the basin" },
  visit: { src: "/photos/visit.jpg", alt: "Long highlighted hair, freshly styled, seen from behind" },
  // One per studio, keyed by the studio's web address (slug).
  "studio-1": { src: "/photos/studio-1.jpg", alt: "A round brush drawn through long blonde hair" },
  "studio-2": { src: "/photos/studio-2.jpg", alt: "A stylist trimming a man's hair with scissors and comb" },
} satisfies Record<string, SitePhoto>;

export const studioPhoto = (slug: string): SitePhoto =>
  (PHOTOS as Record<string, SitePhoto>)[slug] ?? { src: null, alt: "The studio" };

/**
 * Service categories in the order the site shows them, each with its photo. The names match the categories in the
 * admin dashboard. A category that is not listed here still appears, after these and without a photo.
 */
export const CATEGORY_PHOTOS: Record<string, SitePhoto> = {
  Cut: { src: "/photos/cut.jpg", alt: "Scissors cutting a straight line through wet hair" },
  Colour: { src: "/photos/colour.jpg", alt: "Soft waves in ash brown and lilac tones" },
  Care: { src: "/photos/care.jpg", alt: "A treatment being combed through at the basin" },
  Beard: { src: "/photos/beard.jpg", alt: "A close trim around the ear with shears and comb" },
};
