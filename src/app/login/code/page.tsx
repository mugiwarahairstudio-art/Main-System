import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass, Notice } from "@/components/ui";
import { isDbConfigured } from "@/db";
import { getPosSession, getTill } from "@/lib/auth";
import { LoginFrame } from "../frame";
import { Keypad } from "./keypad";

export const metadata: Metadata = { title: "POS", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function CodePage() {
  if (!isDbConfigured()) {
    return <LoginFrame title="POS"><Notice tone="warn">The database is not connected yet, so sign-in is unavailable.</Notice></LoginFrame>;
  }
  if (await getPosSession()) redirect("/pos");
  if (!(await getTill())) {
    return (
      <LoginFrame title="This device is not set up yet" tools>
        <p className="mb-6 text-center text-ink-soft">Staff codes only work on devices the owner or a manager has approved. It takes a minute and is needed once per device.</p>
        <Link href="/login?next=till" className={buttonClass("primary", "md", "min-h-12 w-full rounded-xl")}>Approve this device</Link>
      </LoginFrame>
    );
  }
  return <LoginFrame title="Enter your code" tools><Keypad /></LoginFrame>;
}
