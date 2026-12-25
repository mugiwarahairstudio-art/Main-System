import Image from "next/image";
import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { SITE } from "@/content/site";
import { getSiteData } from "./_data";

export const dynamic = "force-dynamic";

const Logo = ({ className }: { className?: string }) => (
  <Link href="/" className="shrink-0">
    <Image src="/logo.png" alt={`${SITE.name}, home`} width={900} height={445} sizes="180px" loading="eager" className={className} />
  </Link>
);

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { locations } = await getSiteData();
  return (
    <div className="site min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-straw focus:px-4 focus:py-2 focus:font-semibold"
      >
        Skip to content
      </a>
      {SITE.preview && (
        <p className="border-b border-line px-5 py-2 text-center text-[0.8125rem] text-ink-soft">
          Preview: prices, names and photos are samples.
        </p>
      )}
      <header className="mx-auto flex max-w-[84rem] items-center justify-between gap-4 px-5 py-4 sm:px-10">
        <Logo className="h-14 w-auto sm:h-[4.5rem]" />
        <nav aria-label="Main" className="flex items-center gap-1 text-[0.9375rem] sm:gap-4">
          <Link href="/#services" className="hidden px-2 py-2.5 underline-offset-8 hover:underline min-[380px]:block sm:px-3">
            Services
          </Link>
          <Link href="/#studios" className="px-2 py-2.5 underline-offset-8 sm:px-3 hover:underline">
            Studios
          </Link>
          <Link href="/book" className={buttonClass("primary", "md", "px-4 sm:px-6")}>
            Book
          </Link>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-24 border-t border-line lg:mt-32">
        <div className="mx-auto grid max-w-[84rem] gap-10 px-5 py-14 sm:px-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <Logo className="h-24 w-auto" />
          {locations.map((l) => (
            <div key={l.id}>
              <Link href={`/studios/${l.slug}`} className="font-display text-2xl underline-offset-8 hover:underline">
                {l.name}
              </Link>
              <p className="mt-2 text-ink-soft">{l.address ?? "Address coming soon"}</p>
              {l.phone && (
                <a href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} className="mt-1 inline-block text-ink-soft hover:text-ink">
                  {l.phone}
                </a>
              )}
            </div>
          ))}
        </div>
        <div className="mx-auto flex max-w-[84rem] flex-wrap justify-between gap-4 px-5 pb-8 text-sm text-ink-soft sm:px-10">
          <p>{SITE.name}, Ubud, Bali</p>
          <div className="flex gap-6">
            {SITE.instagram && (
              <a href={SITE.instagram} className="hover:text-ink">
                Instagram
              </a>
            )}
            <Link href="/login" className="hover:text-ink">
              Staff
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
