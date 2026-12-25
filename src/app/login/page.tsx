import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button, buttonClass, Notice } from "@/components/ui";
import { SITE } from "@/content/site";
import { isDbConfigured } from "@/db";
import { getSession, homeFor } from "@/lib/auth";
import { logout } from "./actions";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const ready = isDbConfigured();
  const session = ready ? await getSession() : null;
  if (session && error !== "forbidden") redirect(homeFor(session.role));

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-12">
      <Link href="/" className="text-sm font-semibold text-ink-soft hover:text-ink">
        {SITE.name}
      </Link>
      <h1 className="font-display mt-2 mb-6 text-3xl">Staff sign in</h1>
      {!ready ? (
        <Notice tone="warn">The database is not connected yet, so sign-in is unavailable.</Notice>
      ) : session ? (
        <div className="space-y-4">
          <Notice tone="warn">Your account ({session.role}) cannot open that page.</Notice>
          <Link href={homeFor(session.role)} className={buttonClass("primary", "md", "w-full")}>
            Go to your home page
          </Link>
          <form action={logout}>
            <Button type="submit" variant="outline" className="w-full">
              Sign out
            </Button>
          </form>
        </div>
      ) : (
        <LoginForm />
      )}
    </main>
  );
}
