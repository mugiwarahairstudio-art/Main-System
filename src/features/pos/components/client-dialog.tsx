"use client";

import { useEffect, useState, useTransition } from "react";
import { addClientAction, findClientsAction } from "../actions";
import type { Client } from "../queries";
import { Button, Input } from "@/components/ui";
import { ErrorNote, Modal } from "./ui";

export function ClientDialog({ onPick, onClose }: { onPick: (c: Client) => void; onClose: () => void }) {
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<{ term: string; rows: Client[] } | null>(null);
  const [adding, setAdding] = useState(false);
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const q = term.trim();

  useEffect(() => {
    if (adding || q.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const res = await findClientsAction(q);
      if (!live) return;
      if (res.ok) setFound({ term: q, rows: res.data });
      else setError(res.error);
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, adding]);

  function add() {
    start(async () => {
      const res = await addClientAction({ name: term, phone, email: email.trim() });
      if (res.ok) onPick(res.data);
      else setError(res.error);
    });
  }

  return (
    <Modal title={adding ? "New client" : "Find a client"} onClose={onClose}>
      <div className="space-y-3">
        <div>
          <label htmlFor="client-name" className="mb-1 block text-sm font-medium">{adding ? "Name" : "Name, phone or email"}</label>
          <Input id="client-name" autoFocus autoComplete="off"  value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        {adding ? (
          <>
            <div>
              <label htmlFor="client-phone" className="mb-1 block text-sm font-medium">Phone or WhatsApp (optional)</label>
              <Input id="client-phone" inputMode="tel" autoComplete="off"  value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label htmlFor="client-email" className="mb-1 block text-sm font-medium">Email (optional)</label>
              <Input id="client-email" inputMode="email" autoComplete="off"  value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <ErrorNote>{error}</ErrorNote>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => { setAdding(false); setError(null); }}>Back to search</Button>
              <Button className="flex-1" disabled={busy || !q} onClick={add}>{busy ? "Saving…" : "Add client"}</Button>
            </div>
          </>
        ) : (
          <>
            {found && found.term === q && (
              <ul className="divide-y divide-line">
                {found.rows.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 rounded px-2 text-left hover:bg-paper" onClick={() => onPick(c)}>
                      <span className="font-medium">{c.name}</span><span className="text-sm text-ink-soft">{c.phone}</span>
                    </button>
                  </li>
                ))}
                {!found.rows.length && <li className="py-3 text-ink-soft">No client matches “{q}”.</li>}
              </ul>
            )}
            <ErrorNote>{error}</ErrorNote>
            <Button variant="outline" className="w-full" onClick={() => { setAdding(true); setError(null); }}>Add a new client</Button>
          </>
        )}
      </div>
    </Modal>
  );
}
