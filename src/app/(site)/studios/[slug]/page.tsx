import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, MapPin, Phone } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { studioPhoto } from "@/content/photos";
import { SITE } from "@/content/site";
import { todayStr, WEEKDAYS, weekdayOf } from "@/lib/time";
import { getSiteData } from "../../_data";
import { Photo } from "../../_components/photo";

type Props = { params: Promise<{ slug: string }> };
const DAY_NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

const load = async (params: Props["params"]) => {
  const { slug } = await params;
  const data = await getSiteData();
  return { location: data.locations.find((l) => l.slug === slug), team: data.team };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { location } = await load(params);
  return location ? { title: location.name, description: `Hours, directions and booking for ${location.name}, Ubud.` } : {};
}

export default async function StudioPage({ params }: Props) {
  const { location, team } = await load(params);
  if (!location) notFound();
  const members = team.filter((m) => m.locationId === location.id);
  const today = weekdayOf(todayStr());
  const mapsUrl = location.mapsUrl?.startsWith("https://") ? location.mapsUrl : null;

  // Search engines only get business details once they are real.
  const jsonLd = !SITE.preview &&
    location.address && {
      "@context": "https://schema.org",
      "@type": "HairSalon",
      name: `${SITE.name}, ${location.name}`,
      address: { "@type": "PostalAddress", streetAddress: location.address, addressLocality: "Ubud", addressRegion: "Bali", addressCountry: "ID" },
      telephone: location.phone ?? undefined,
      hasMap: mapsUrl ?? undefined,
      openingHoursSpecification: WEEKDAYS.flatMap((d) => {
        const h = location.openingHours[d];
        return h ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: DAY_NAMES[d], opens: h.open, closes: h.close }] : [];
      }),
    };

  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-12 sm:px-10 lg:pt-16">
      {jsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      )}
      <h1 className="font-display text-5xl sm:text-7xl">{location.name}</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
        <Photo photo={studioPhoto(location.slug)} sizes="(min-width: 1024px) 60vw, 100vw" className="aspect-[4/3] lg:aspect-[3/2]" priority />
        <div>
          <Link href={`/book?studio=${location.slug}`} className={buttonClass("primary", "lg", "w-full")}>
            Book here <ArrowRight aria-hidden className="size-5" />
          </Link>
          <p className="mt-7 flex gap-3">
            <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span>
              {location.address ?? "Address coming soon"}
              {mapsUrl && (
                <a href={mapsUrl} className="mt-1 block font-semibold underline underline-offset-4">
                  Open in Maps
                </a>
              )}
            </span>
          </p>
          {location.phone && (
            <p className="mt-4 flex gap-3">
              <Phone aria-hidden className="mt-0.5 size-5 shrink-0" />
              <a href={`tel:${location.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-4">
                {location.phone}
              </a>
            </p>
          )}
          <h2 className="mt-8 border-b border-ink pb-3 text-lg font-medium">Opening hours</h2>
          <dl>
            {WEEKDAYS.map((d) => {
              const h = location.openingHours[d];
              return (
                <div key={d} className={`flex justify-between border-b border-line py-2 ${d === today ? "font-semibold" : ""}`}>
                  <dt>{DAY_NAMES[d]}</dt>
                  <dd className="tabular-nums">{h ? `${h.open} to ${h.close}` : "Closed"}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>

      {members.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-4xl">The team</h2>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {members.map((m) => (
              <li key={m.id}>
                {m.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- owner-supplied URL from any host
                  <img src={m.photoUrl} alt="" loading="lazy" className="mb-3 aspect-square w-full rounded-xl object-cover" />
                )}
                <p className="font-semibold">{m.name}</p>
                {m.bio && <p className="mt-1 text-sm text-ink-soft">{m.bio}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
