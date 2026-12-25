import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, buttonClass, Notice } from "@/components/ui";
import { isDbConfigured } from "@/db";
import { getSession, getTill, homeFor } from "@/lib/auth";
import { logout } from "./actions";
import { LoginFrame } from "./frame";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Dashboard sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const { error, next } = await searchParams;
  const ready = isDbConfigured();
  const session = ready ? await getSession() : null;
  if (session && error !== "forbidden") redirect(next === "till" && session.role !== "cashier" ? "/login/till" : homeFor(session.role));
  const till = ready ? await getTill() : null;

  return (
    <LoginFrame title={next === "till" ? "Approve this device" : "Studio dashboard"}>
      {!ready ? (
        <Notice tone="warn">The database is not connected yet, so sign-in is unavailable.</Notice>
      ) : session ? (
        <div className="space-y-4">
          <Notice tone="warn">Your account ({session.role}) cannot open that page.</Notice>
          <Link href={homeFor(session.role)} className={buttonClass("primary", "md", "w-full rounded-xl")}>
            Go to your home page
          </Link>
          <form action={logout}>
            <Button type="submit" variant="outline" className="w-full rounded-xl">
              Sign out
            </Button>
          </form>
        </div>
      ) : (
        <>
          {next === "till" && <p className="-mt-3 mb-6 text-center text-ink-soft">An owner or manager signs in once, and then staff can use their codes here.</p>}
          <LoginForm passwordOnly={Boolean(till)} next={next === "till" ? "till" : undefined} />
          <Link href="/pos" prefetch={false} className={buttonClass("ghost", "md", "mt-2 w-full rounded-xl text-ink-soft")}>Back to the POS</Link>
        </>
      )}
    </LoginFrame>
  );
}
