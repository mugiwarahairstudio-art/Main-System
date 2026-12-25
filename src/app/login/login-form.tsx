"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { approveTill, login } from "./actions";

/** On an approved till only the password is asked for; the email stays available for a shared password. */
export function LoginForm({ passwordOnly, next, submit = "Sign in" }: { passwordOnly: boolean; next?: string; submit?: string }) {
  const [state, action, pending] = useActionState(login, {});
  const [withEmail, setWithEmail] = useState(!passwordOnly);
  return (
    <form action={action} className="space-y-4">
      {state.error && <Notice tone="danger">{state.error}</Notice>}
      {next && <input type="hidden" name="next" value={next} />}
      {withEmail && (
        <Field label="Email">
          <Input name="email" type="email" autoComplete="username" required defaultValue={state.email} className="min-h-12 rounded-xl" />
        </Field>
      )}
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required autoFocus={passwordOnly} className="min-h-12 rounded-xl" />
      </Field>
      <Button type="submit" className="min-h-12 w-full rounded-xl" disabled={pending}>
        {pending ? "Signing in…" : submit}
      </Button>
      {!withEmail && (
        <button type="button" className="min-h-11 w-full text-sm text-ink-soft hover:text-ink" onClick={() => setWithEmail(true)}>
          Use email and password
        </button>
      )}
    </form>
  );
}

export function TillForm({ locations, needsCode }: { locations: { id: string; name: string }[]; needsCode: boolean }) {
  const [state, action, pending] = useActionState(approveTill, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <Notice tone="danger">{state.error}</Notice>}
      {needsCode && (
        <Field label="Choose your 4-digit code" hint="You type this to open the POS from now on.">
          <Input name="code" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} title="4 digits" autoComplete="off" autoFocus className="min-h-12 rounded-xl text-center text-xl tracking-[0.5em]" />
        </Field>
      )}
      <Field label="Name for this device">
        <Input name="name" required maxLength={60} defaultValue="Front desk" className="min-h-12 rounded-xl" />
      </Field>
      <Field label="Location">
        <Select name="locationId" required className="min-h-12 rounded-xl">
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
      </Field>
      <Button type="submit" className="min-h-12 w-full rounded-xl" disabled={pending}>
        {pending ? "Saving…" : "Open the POS"}
      </Button>
    </form>
  );
}
