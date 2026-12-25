"use client";

import { useActionState, useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { approveTill, login } from "./actions";

/** On an approved till only the password is asked for; the email stays available for a shared password. */
export function LoginForm({ passwordOnly, next }: { passwordOnly: boolean; next?: string }) {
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
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      {!withEmail && (
        <button type="button" className="min-h-11 w-full text-sm text-ink-soft hover:text-ink" onClick={() => setWithEmail(true)}>
          Use email and password
        </button>
      )}
    </form>
  );
}

export function TillForm({ locations }: { locations: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(approveTill, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <Notice tone="danger">{state.error}</Notice>}
      <Field label="Name for this device" hint="So you can recognize it in the list later.">
        <Input name="name" required maxLength={60} defaultValue="Front desk" className="min-h-12 rounded-xl" />
      </Field>
      <Field label="Location">
        <Select name="locationId" required className="min-h-12 rounded-xl">
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
      </Field>
      <Button type="submit" className="min-h-12 w-full rounded-xl" disabled={pending}>
        {pending ? "Saving…" : "Use this device for the POS"}
      </Button>
    </form>
  );
}
