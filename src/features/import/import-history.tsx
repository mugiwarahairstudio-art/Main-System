"use client";

import { useState, useTransition } from "react";
import { undoImportAction } from "@/app/admin/import/actions";
import { Badge, Button, Notice, Table } from "@/components/ui";
import { KIND_INFO, type ImportKind } from "./fields";

type Batch = { id: string; fileName: string; kind: string; status: string; rowCount: number; createdAt: string };

export function ImportHistory({ batches }: { batches: Batch[] }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<{ message?: string; error?: string }>({});
  const [pending, start] = useTransition();
  if (!batches.length) return null;

  const undo = (id: string) =>
    start(async () => {
      setOutcome(await undoImportAction(id));
      setAsking(null);
    });

  return (
    <section className="mt-10">
      <h2 className="mb-3 text-[15px] font-semibold">Earlier imports</h2>
      {(outcome.error || outcome.message) && (
        <Notice tone={outcome.error ? "danger" : "ok"} className="mb-3">
          {outcome.error ?? outcome.message}
        </Notice>
      )}
      <Table>
        <thead>
          <tr>
            <th>When</th>
            <th>What</th>
            <th>File</th>
            <th className="text-right">Saved</th>
            <th aria-label="Undo" />
          </tr>
        </thead>
        <tbody>
          {batches.map((b) => (
            <tr key={b.id}>
              <td className="whitespace-nowrap">{b.createdAt}</td>
              <td>{KIND_INFO[b.kind as ImportKind]?.title ?? b.kind}</td>
              <td className="max-w-64 truncate">{b.fileName}</td>
              <td className="text-right tabular-nums">{b.rowCount.toLocaleString("en")}</td>
              <td className="text-right">
                {b.status === "undone" ? (
                  <Badge>Undone</Badge>
                ) : asking === b.id ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="text-ink-soft">Remove what this import added?</span>
                    <Button size="sm" variant="danger" disabled={pending} onClick={() => undo(b.id)}>
                      {pending ? "Removing…" : "Remove"}
                    </Button>
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => setAsking(null)}>
                      Keep
                    </Button>
                  </span>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setAsking(b.id)}>
                    Undo
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}
