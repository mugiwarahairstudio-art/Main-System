import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { CATEGORY_PHOTOS, PHOTOS, studioPhoto } from "@/content/photos";
import { formatIDR } from "@/lib/money";
import { addDays, businessDateTime, formatDate, formatDuration, todayStr } from "@/lib/time";
import { cn } from "@/lib/cn";
import { byCategory, getSiteData, nextOpening, openToday } from "./_data";
import { Photo } from "./_components/photo";

const relativeDay = (date: string) =>
  date === todayStr() ? "today" : date === addDays(todayStr(), 1) ? "tomorrow" : formatDate(businessDateTime(date)).slice(0, -5);

const wrap = "mx-auto max-w-[84rem] px-5 sm:px-10";

export default async function Home() {
  const { ready, locations, services } = await getSiteData();
  const openings = await Promise.all(locations.map((l) => nextOpening(l.id, services)));

  return (
    <>
      <section className="bg-ink text-white">
        <div className="grid lg:min-h-[34rem] lg:grid-cols-[1fr_1.15fr]">
          <Photo
            photo={PHOTOS.hero}
            priority
            sizes="(min-width: 1024px) 55vw, 100vw"
            className="aspect-[4/3] sm:aspect-[2/1] lg:order-2 lg:aspect-auto"
            imageClassName="object-[42%_50%]"
          />
          <div className="flex flex-col justify-center px-5 py-12 sm:px-10 lg:py-16 xl:pl-[max(2.5rem,calc((100vw-84rem)/2+2.5rem))]">
            <h1 className="font-display text-[clamp(2.875rem,6vw,5.75rem)]">
              Good hair, <br />
              far from home
            </h1>
            <p className="mt-6 max-w-md text-lg text-white/80">
              Cuts, colour and care at two studios in Ubud, for travelers, residents and everyone in between.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
              <Link href="/book" className={buttonClass("accent", "lg", "px-8")}>
                Book an appointment
              </Link>
              <Link href="#services" className="py-3 underline decoration-white/40 underline-offset-8 hover:decoration-white">
                See services and prices
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="studios" className={cn(wrap, "scroll-mt-4 pt-20 lg:pt-28")}>
        <h2 className="font-display text-4xl sm:text-6xl">Choose your studio</h2>
        {ready ? (
          <ul className="mt-10 grid gap-x-8 gap-y-14 md:grid-cols-2">
            {locations.map((l, i) => (
              <li key={l.id}>
                <Link href={`/studios/${l.slug}`} tabIndex={-1} aria-hidden className="group block overflow-hidden">
                  <Photo
                    photo={studioPhoto(l.slug)}
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="aspect-[5/4]"
                    imageClassName="transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                </Link>
                <div className="mt-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-5">
                  <div>
                    <h3 className="font-display text-3xl">
                      <Link href={`/studios/${l.slug}`} className="underline-offset-8 hover:underline">
                        {l.name}
                      </Link>
                    </h3>
                    <p className="mt-2 text-ink-soft">{l.address ?? "Address coming soon"}</p>
                    <p className="text-ink-soft">{openToday(l)}</p>
                  </div>
                  <div className="sm:text-right">
                    <Link href={`/book?studio=${l.slug}`} aria-label={`Book at ${l.name}`} className={buttonClass("primary", "lg", "px-7")}>
                      Book here
                    </Link>
                    <p className="mt-2 text-sm text-ink-soft">
                      {openings[i] ? `Next free time: ${openings[i].time} ${relativeDay(openings[i].date)}` : "No free times this week"}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-8 text-lg text-ink-soft">Online booking opens soon.</p>
        )}
      </section>

      {services.length > 0 && (
        <section id="services" className={cn(wrap, "scroll-mt-4 pt-24 lg:pt-36")}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-4xl sm:text-6xl">Services and prices</h2>
            <p className="text-ink-soft">In Indonesian rupiah. Choose one to book it.</p>
          </div>
          <div className="mt-12 space-y-16 lg:space-y-0">
            {byCategory(services).map(([category, items], i) => {
              const photo = CATEGORY_PHOTOS[category];
              const flip = i % 2 === 1;
              return (
                <div key={category} className={cn("grid items-stretch", photo && "lg:grid-cols-2")}>
                  {photo && (
                    <Photo
                      photo={photo}
                      sizes="(min-width: 1024px) 50vw, 100vw"
                      className={cn("aspect-[4/3] lg:aspect-auto lg:min-h-[32rem]", flip && "lg:order-2")}
                    />
                  )}
                  <div className={cn("flex flex-col justify-center pt-8 lg:py-14", photo && (flip ? "lg:pr-16" : "lg:pl-16"))}>
                    <h3 className="font-display text-3xl sm:text-4xl">{category}</h3>
                    <ul className="mt-5 border-t border-ink">
                      {items.map((s) => (
                        <li key={s.id} className="border-b border-line">
                          <Link href={`/book?service=${s.id}`} className="group flex items-baseline justify-between gap-6 py-5">
                            <span>
                              <span className="text-lg font-medium underline-offset-4 group-hover:underline">{s.name}</span>
                              <span className="mt-1 block text-[0.9375rem] text-ink-soft">
                                {[formatDuration(s.durationMin), s.description].filter(Boolean).join(". ")}
                              </span>
                            </span>
                            <span className="shrink-0 text-lg tabular-nums">{formatIDR(s.priceIdr)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="mt-24 bg-ink text-white lg:mt-36">
        <div className="grid lg:grid-cols-[1fr_1.4fr]">
          <Photo
            photo={PHOTOS.visit}
            sizes="(min-width: 1024px) 42vw, 100vw"
            className="aspect-[4/5] sm:aspect-[3/2] lg:aspect-auto lg:min-h-[44rem]"
            imageClassName="object-[50%_35%]"
          />
          <div className="flex flex-col justify-center px-5 py-16 sm:px-10 lg:px-20">
            <h2 className="font-display max-w-[12ch] text-4xl sm:text-6xl">New to Ubud?</h2>
            <dl className="mt-10 max-w-xl space-y-8">
              <Fact term="Book before you land">
                The calendar shows Ubud time, and tells you what that is on your own clock.
              </Fact>
              <Fact term="Bring a photo">
                A picture of the hair you like helps more than a description, in any language.
              </Fact>
              <Fact term="Plans change">
                Your booking has its own page. Open it again for directions or to cancel. There is no account to create.
              </Fact>
            </dl>
            <Link href="/book" className={buttonClass("accent", "lg", "mt-12 self-start px-8")}>
              Choose a time <ArrowRight aria-hidden className="size-5" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

const Fact = ({ term, children }: { term: string; children: React.ReactNode }) => (
  <div className="border-t border-white/25 pt-5">
    <dt className="text-lg font-medium">{term}</dt>
    <dd className="mt-1.5 text-white/75">{children}</dd>
  </div>
);
