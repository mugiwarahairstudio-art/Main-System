import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { SITE } from "@/content/site";
import { getSiteData } from "./_data";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { locations } = await getSiteData();
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-ui focus:bg-straw focus:px-4 focus:py-2 focus:font-semibold"
      >
        Skip to content
      </a>
      {SITE.preview && (
        <p className="bg-straw px-5 py-2 text-center text-sm font-medium">
          Preview site. Addresses, prices, names and photos are samples.
        </p>
      )}
      <header className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link href="/" className="font-display text-xl">
            {SITE.shortName}
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 text-[0.9375rem] font-medium sm:gap-3">
            <Link href="/#services" className="rounded-ui px-3 py-2.5 hover:bg-white/10">
              Services
            </Link>
            <Link href="/#studios" className="hidden rounded-ui px-3 py-2.5 hover:bg-white/10 sm:block">
              Studios
            </Link>
            <Link href="/book" className={buttonClass("accent")}>
              Book
            </Link>
          </nav>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="mt-24 bg-ink text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-3 sm:px-8">
          <div>
            <p className="font-display text-2xl">{SITE.name}</p>
            <p className="mt-3 text-white/75">Ubud, Bali</p>
            {SITE.instagram && (
              <a href={SITE.instagram} className="mt-3 inline-block underline underline-offset-4">
                Instagram
              </a>
            )}
          </div>
          {locations.map((l) => (
            <div key={l.id}>
              <Link href={`/studios/${l.slug}`} className="font-semibold underline-offset-4 hover:underline">
                {l.name}
              </Link>
              <p className="mt-2 text-white/75">{l.address ?? "Address coming soon"}</p>
              {l.phone && (
                <a href={`tel:${l.phone.replace(/[^\d+]/g, "")}`} className="mt-1 inline-block text-white/75 hover:text-white">
                  {l.phone}
                </a>
              )}
            </div>
          ))}
        </div>
        <div className="mx-auto max-w-6xl px-5 pb-8 sm:px-8">
          <Link href="/login" className="text-sm text-white/65 hover:text-white">
            Staff sign in
          </Link>
        </div>
      </footer>
    </>
  );
}
