"use client";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionState, FormAction } from "./forms";
import { btn, btnGhost } from "./ui";

/** Runs a server action without React's automatic form reset, so a rejected form keeps what was typed. */
export function useFormAction(action: FormAction, onOk?: (s: ActionState) => void) {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, submitter);
    setState({});
    start(async () => {
      try {
        const r = await action({}, fd);
        setState(r);
        if (r.ok) onOk?.(r);
      } catch {
        setState({ error: "Could not reach the server. Check the connection and try again." });
      }
    });
  }
  return { state, pending, onSubmit };
}

export function FormMessage({ state }: { state: ActionState }) {
  if (state.error) return <p role="alert" className="text-sm font-medium text-danger">{state.error}</p>;
  if (state.ok && state.message) return <p role="status" className="text-sm font-medium text-ok">{state.message}</p>;
  return null;
}

/** A button that opens a form in a dialog. */
export function ModalForm({ trigger, title, action, children, submit = "Save", primary = false }: {
  trigger: string; title: string; action: FormAction; children: ReactNode; submit?: string; primary?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={primary ? btn : btnGhost} onClick={() => setOpen(true)}>{trigger}</button>
      {open && <Dialog title={title} action={action} submit={submit} close={() => setOpen(false)}>{children}</Dialog>}
    </>
  );
}

function Dialog({ title, action, children, submit, close }: { title: string; action: FormAction; children: ReactNode; submit: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { state, pending, onSubmit } = useFormAction(action, close);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); if (!pending) close(); }}
      className="m-auto max-h-[90vh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl whitespace-normal bg-surface p-6 text-left text-ink shadow-xl backdrop:bg-ink/40">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      <form onSubmit={onSubmit} className="space-y-4">
        {children}
        <FormMessage state={state} />
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnGhost} onClick={close} disabled={pending}>Cancel</button>
          <button className={btn} disabled={pending}>{pending ? "Saving…" : submit}</button>
        </div>
      </form>
    </dialog>
  );
}

/** A form shown directly on the page. Buttons inside can carry a name and value. */
export function InlineForm({ action, children, className }: { action: FormAction; children: ReactNode; className?: string }) {
  const { state, pending, onSubmit } = useFormAction(action);
  return (
    <form onSubmit={onSubmit} className={className}>
      <fieldset disabled={pending} className="contents">{children}</fieldset>
      <FormMessage state={state} />
    </form>
  );
}
