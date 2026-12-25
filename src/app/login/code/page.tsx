import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Notice } from "@/components/ui";
import { isDbConfigured } from "@/db";
import { getPosSession, getTill } from "@/lib/auth";
import { LoginFrame } from "../frame";
import { LoginForm } from "../login-form";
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
      <LoginFrame title="Open the POS">
        <p className="-mt-3 mb-6 text-center text-ink-soft">First time on this device: sign in once with the owner&apos;s email and password. After that, staff only need their 4-digit code.</p>
        <LoginForm passwordOnly={false} next="till" submit="Continue" />
      </LoginFrame>
    );
  }
  return <LoginFrame title="Enter your code" tools><Keypad /></LoginFrame>;
}
