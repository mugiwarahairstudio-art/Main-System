import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-24">
      <h1 className="font-display text-4xl">Page not found</h1>
      <p className="mt-3 mb-6 text-ink-soft">The link may be old, or mistyped.</p>
      <Link href="/" className={buttonClass()}>
        Go to the home page
      </Link>
    </main>
  );
}
