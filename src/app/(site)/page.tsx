import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { PHOTOS } from "@/content/photos";
import type { Service } from "@/db/schema";
import { formatIDR } from "@/lib/money";
import { addDays, businessDateTime, formatDate, formatDuration, todayStr } from "@/lib/time";
import { byCategory, getSiteData, nextOpening, openToday } from "./_data";
import { Photo } from "./_components/photo";

const relativeDay = (date: string) =>
  date === todayStr() ? "today" : date === addDays(todayStr(), 1) ? "tomorrow" : formatDate(businessDateTime(date)).slice(0, -5);

export default async function Home() {
  const { ready, locations, services } = await getSiteData();
  const openings = await Promise.all(locations.map((l) => nextOpening(l.id, services)));

  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- static decorative SVG */}
        <img
          src="/weave.svg"
          alt=""
          className="crown absolute -top-36 -right-32 w-[22rem] max-w-none sm:-top-[12vw] sm:right-auto sm:left-[58%] sm:w-[62vw]"
        />
        <div className="relative mx-auto max-w-6xl px-5 pt-52 pb-10 sm:px-8 sm:pt-36 lg:pt-32">
          <h1 className="font-display max-w-[9ch] text-[clamp(3.25rem,9vw,7rem)] leading-[0.92]">Good hair, far from home</h1>
          <p className="mt-6 max-w-md text-lg text-white/85">
            A hair studio with two locations in Ubud, for people passing through and people who stayed.
          </p>

          <div id="studios" className="mt-12 scroll-mt-6 lg:mt-20">
            <h2 className="mb-4 text-lg font-semibold">Which studio suits you?</h2>
            {ready ? (
              <ul className="grid gap-4 md:grid-cols-2">
                {locations.map((l, i) => (
                  <li key={l.id} className="flex flex-col rounded-xl bg-surface p-6 text-ink sm:p-7">
                    <h3 className="font-display text-2xl sm:text-3xl">
                      <Link href={`/studios/${l.slug}`} className="underline-offset-4 hover:underline">
                        {l.name}
                      </Link>
                    </h3>
                    <p className="mt-2 text-ink-soft">{l.address ?? "Address coming soon"}</p>
                    <p className="mt-1 text-ink-soft">{openToday(l)}</p>
                    <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
                      <p>
                        <span className="block text-sm text-ink-soft">Next opening</span>
                        <span className="text-lg font-semibold">
                          {openings[i] ? `${openings[i].time} ${relativeDay(openings[i].date)}` : "Nothing this week"}
                        </span>
                      </p>
                      <Link
                        href={`/book?studio=${l.slug}`}
                        className={buttonClass("accent", "lg")}
                        aria-label={`Book at ${l.name}`}
                      >
                        Book here <ArrowRight aria-hidden className="size-5" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-surface p-6 text-ink">Online booking opens soon.</p>
            )}
          </div>
        </div>
      </section>

      {services.length > 0 && (
        <section id="services" className="mx-auto max-w-6xl scroll-mt-4 px-5 pt-20 sm:px-8 lg:pt-28">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-4xl sm:text-5xl">Services</h2>
            <p className="text-ink-soft">Prices in Indonesian rupiah. Choose one to book it.</p>
          </div>
          <div className="mt-10 gap-x-16 md:columns-2">
            {byCategory(services).map(([category, items]) => (
              <div key={category} className="mb-10 break-inside-avoid">
                <h3 className="border-b-2 border-ink pb-2 text-lg font-bold">{category}</h3>
                <ul>
                  {items.map((s) => (
                    <ServiceRow key={s.id} service={s} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-5 pt-14 sm:px-8">
        <h2 className="sr-only">Our work</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Photo photo={PHOTOS["work-1"]} sizes="(min-width: 768px) 33vw, 100vw" className="aspect-4/5" />
          <Photo photo={PHOTOS["work-2"]} sizes="(min-width: 768px) 66vw, 100vw" className="aspect-4/5 md:col-span-2 md:aspect-auto" />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-20 sm:px-8 lg:pt-28">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <h2 className="font-display text-4xl sm:text-5xl">Visiting Ubud?</h2>
          <dl className="space-y-7">
            <Fact term="Book before you land">
              Pick a time from wherever you are. The calendar shows Ubud time, and tells you what that is on your own clock.
            </Fact>
            <Fact term="Bring a photo">
              A picture of the cut you like helps more than a description, in any language. Add a note when you book, too.
            </Fact>
            <Fact term="Plans change">
              Your booking has its own page. Open it again to get directions or cancel, with no account to create.
            </Fact>
          </dl>
        </div>
        <Link href="/book" className={buttonClass("primary", "lg", "mt-12")}>
          Choose a time <ArrowRight aria-hidden className="size-5" />
        </Link>
      </section>
    </>
  );
}

const ServiceRow = ({ service: s }: { service: Service }) => (
  <li className="border-b border-line">
    <Link href={`/book?service=${s.id}`} className="group flex items-baseline justify-between gap-6 py-4">
      <span>
        <span className="font-semibold underline-offset-4 group-hover:underline">{s.name}</span>
        <span className="mt-0.5 block text-sm text-ink-soft">
          {[formatDuration(s.durationMin), s.description].filter(Boolean).join(". ")}
        </span>
      </span>
      <span className="shrink-0 font-semibold tabular-nums">{formatIDR(s.priceIdr)}</span>
    </Link>
  </li>
);

const Fact = ({ term, children }: { term: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-lg font-bold">{term}</dt>
    <dd className="mt-1 max-w-prose text-ink-soft">{children}</dd>
  </div>
);
