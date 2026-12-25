"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge, Button, Card, Field, Input, Notice, Select, Table } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatIDR } from "@/lib/money";
import { IMPORT_KINDS, KIND_INFO, type DateOrder, type ImportKind, type ImportResult, type Mapping, type PreviewRow } from "./fields";

type Options = {
  sheet: string | null;
  mapping: Mapping | null;
  dateOrder: DateOrder | null;
  locationId: string | null;
  locationMap: Record<string, string>;
  defaultDurationMin: number;
  updateExisting: boolean;
};

const START: Options = { sheet: null, mapping: null, dateOrder: null, locationId: null, locationMap: {}, defaultDurationMin: 45, updateExisting: false };
const MAX_FILE_BYTES = 4_000_000;
const ACTIONS: Record<PreviewRow["action"], { label: string; tone: "ok" | "neutral" | "danger" | "accent" }> = {
  create: { label: "Add", tone: "ok" },
  update: { label: "Update", tone: "accent" },
  skip: { label: "Skip", tone: "neutral" },
  error: { label: "Problem", tone: "danger" },
};
const count = (n: number) => n.toLocaleString("en");
const ONE: Record<ImportKind, string> = { services: "service", products: "product", staff: "staff member", customers: "customer", sales: "past sale" };
/** "1 service", "20 services" */
const amount = (n: number, kind: ImportKind) => `${count(n)} ${n === 1 ? ONE[kind] : KIND_INFO[kind].title.toLowerCase()}`;

export function ImportScreen({ locations }: { locations: { id: string; name: string }[] }) {
  const router = useRouter();
  const [kind, setKind] = useState<ImportKind>("services");
  const [file, setFile] = useState<File | null>(null);
  const [options, setOptions] = useState<Options>(START);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"checking" | "saving" | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const latest = useRef(0);

  const info = KIND_INFO[kind];
  const usesLocation = kind === "sales" || kind === "staff";
  const saved = Boolean(result?.batchId);

  async function send(nextFile: File, nextKind: ImportKind, next: Options, commit = false) {
    const request = ++latest.current;
    setBusy(commit ? "saving" : "checking");
    setError(null);
    const body = new FormData();
    body.set("file", nextFile);
    body.set("options", JSON.stringify({ kind: nextKind, ...next }));
    if (commit) body.set("commit", "1");
    let answer: ImportResult | null = null;
    let failure = "The connection was lost. Check your internet, then try again.";
    try {
      const response = await fetch("/admin/import/run", { method: "POST", body });
      const json = await response.json().catch(() => ({ error: "The server took too long. Try a smaller file." }));
      if (response.ok) answer = json;
      else failure = json.error;
    } catch {
      // Offline: the message above already says so.
    }
    // A newer change is already being checked.
    if (request !== latest.current) return;
    setBusy(null);
    if (!answer) {
      setError(failure);
      if (!commit) setResult(null);
      return;
    }
    setResult(answer);
    if (commit) router.refresh();
  }

  function change(patch: Partial<Options>) {
    const next = { ...options, ...patch };
    setOptions(next);
    if (file) void send(file, kind, next);
  }

  function choose(nextFile: File | null) {
    latest.current++;
    const next = { ...START, locationId: options.locationId, defaultDurationMin: options.defaultDurationMin };
    setOptions(next);
    setFile(nextFile);
    setResult(null);
    setError(null);
    setBusy(null);
    if (!nextFile) return;
    if (nextFile.size > MAX_FILE_BYTES) setError("This file is larger than 4 MB. Export it in smaller periods, such as one year at a time.");
    else void send(nextFile, kind, next);
  }

  function reset(nextKind: ImportKind) {
    setKind(nextKind);
    choose(null);
    setFileKey((k) => k + 1);
  }

  function setColumn(key: string, value: string) {
    if (!result) return;
    const index = value === "" ? null : Number(value);
    const mapping = { ...result.mapping, [key]: index };
    // One column can't mean two things.
    for (const other of Object.keys(mapping)) if (other !== key && index != null && mapping[other] === index) mapping[other] = null;
    change({ mapping });
  }

  const toSave = result ? result.counts.create + result.counts.update : 0;
  const following = IMPORT_KINDS[IMPORT_KINDS.indexOf(kind) + 1];

  return (
    <div className="space-y-6">
      <fieldset disabled={busy === "saving"}>
        <legend className="mb-3 text-sm text-ink-soft">
          Import in this order, so each sale finds its service, staff member and customer. You can run the same file again safely: what is already here is skipped.
        </legend>
        <div className="grid gap-1 rounded-xl bg-ink/6 p-1 sm:grid-cols-3 lg:grid-cols-5">
          {IMPORT_KINDS.map((k, i) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === kind}
              onClick={() => reset(k)}
              className={cn("min-h-10 rounded-lg px-4 py-2 text-left text-sm font-semibold", k === kind ? "bg-surface text-ink shadow-sm" : "text-ink-soft hover:text-ink")}
            >
              <span className="mr-2 tabular-nums opacity-70">{i + 1}</span>
              {KIND_INFO[k].title}
            </button>
          ))}
        </div>
      </fieldset>

      <Card className="space-y-4">
        <p className="text-sm text-ink-soft">
          {info.hint}{" "}
          <button type="button" className="font-semibold text-ink underline" onClick={() => downloadExample(kind)}>
            Download an example file
          </button>
        </p>
        <p className="text-sm text-ink-soft">
          <strong className="font-semibold text-ink">From majoo:</strong> {info.majoo}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`${info.title} file`} hint="CSV or Excel (.xlsx or .xls), up to 4 MB">
            <Input
              key={`${kind}-${fileKey}`}
              type="file"
              accept=".csv,.tsv,.txt,.xlsx,.xls"
              className="py-2"
              disabled={busy === "saving"}
              onChange={(e) => choose(e.target.files?.[0] ?? null)}
            />
          </Field>
          {usesLocation && (
            <Field label="Location" hint="For rows that don't name one">
              <Select value={options.locationId ?? ""} disabled={saved || busy === "saving"} onChange={(e) => change({ locationId: e.target.value || null })}>
                <option value="">Choose a location</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {kind === "services" && (
            <Field label="Minutes when the file has no duration" hint="Online booking uses this to block time">
              <Select value={options.defaultDurationMin} disabled={saved || busy === "saving"} onChange={(e) => change({ defaultDurationMin: Number(e.target.value) })}>
                {[15, 30, 45, 60, 90, 120].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        {(kind === "services" || kind === "products") && (
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-5 accent-ink"
              checked={options.updateExisting}
              disabled={saved || busy === "saving"}
              onChange={(e) => change({ updateExisting: e.target.checked })}
            />
            <span>
              Replace prices and details of {info.title.toLowerCase()} already in the app with the ones in this file. Undo doesn&apos;t bring the old prices back.
            </span>
          </label>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        {busy === "checking" && !result && <Notice>Reading the file…</Notice>}
      </Card>

      {result && saved && (
        <Card className="space-y-4">
          <Notice tone="ok">
            Saved {amount(toSave, kind)}. {count(result.counts.skip)} skipped, {count(result.counts.error)} with problems.
          </Notice>
          {result.counts.error > 0 && (
            <p className="text-sm text-ink-soft">Fix the rows with problems in the file and import it again. The saved ones will be skipped.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {following && <Button onClick={() => reset(following)}>Next: {KIND_INFO[following].title.toLowerCase()}</Button>}
            <Button variant="outline" onClick={() => reset(kind)}>
              Import another {info.title.toLowerCase()} file
            </Button>
          </div>
          {result.counts.error > 0 && <Rows rows={result.rows.filter((r) => r.action === "error")} />}
        </Card>
      )}

      {result && !saved && (
        <>
          <Card className="space-y-4">
            <h2 className="text-[15px] font-semibold">Check the columns</h2>
            {result.missing.length > 0 && <Notice tone="warn">Choose a column for: {result.missing.join(", ")}.</Notice>}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {result.sheets.length > 1 && (
                <Field label="Sheet">
                  <Select value={result.sheet} onChange={(e) => change({ sheet: e.target.value, mapping: null, dateOrder: null })}>
                    {result.sheets.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
              )}
              {info.fields.map((f) => {
                const index = result.mapping[f.key];
                const sample = index == null ? "" : result.columns[index]?.sample;
                return (
                  <Field key={f.key} label={f.required ? `${f.label} (required)` : f.label} hint={sample ? `Example: ${sample}` : undefined}>
                    <Select value={index ?? ""} disabled={busy === "saving"} onChange={(e) => setColumn(f.key, e.target.value)}>
                      <option value="">Not in this file</option>
                      {result.columns.map((c) => (
                        <option key={c.index} value={c.index}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                );
              })}
              {kind === "sales" && (
                <Field
                  label="Date format"
                  hint={result.dateOrderUnclear ? "This file doesn't make it clear. Check that the dates are right." : undefined}
                >
                  <Select value={result.dateOrder} disabled={busy === "saving"} onChange={(e) => change({ dateOrder: e.target.value as DateOrder })}>
                    <option value="dmy">Day first (31/01/2026)</option>
                    <option value="mdy">Month first (01/31/2026)</option>
                  </Select>
                </Field>
              )}
            </div>
            {result.fileLocations.length > 0 && (
              <>
                <h3 className="font-semibold">Match the locations</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {result.fileLocations.map((l) => (
                    <Field key={l.key} label={`"${l.name}" in the file is`}>
                      <Select
                        value={l.locationId ?? ""}
                        disabled={busy === "saving"}
                        onChange={(e) => change({ locationMap: { ...options.locationMap, [l.key]: e.target.value } })}
                      >
                        <option value="">Choose a location</option>
                        {locations.map((place) => (
                          <option key={place.id} value={place.id}>
                            {place.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ))}
                </div>
              </>
            )}
          </Card>

          {result.missing.length === 0 && (
            <Card className={cn("space-y-4", busy === "checking" && "opacity-60")} aria-busy={busy === "checking"}>
              <h2 className="text-[15px] font-semibold">Preview</h2>
              <p>
                <strong>{count(result.counts.create)}</strong> to add
                {result.counts.update > 0 && (
                  <>
                    , <strong>{count(result.counts.update)}</strong> to update
                  </>
                )}
                , <strong>{count(result.counts.skip)}</strong> to skip, <strong>{count(result.counts.error)}</strong> with problems.
                {result.counts.totalIdr != null && (
                  <>
                    {" "}
                    Paid sales to add come to <strong>{formatIDR(result.counts.totalIdr)}</strong>. Compare this with your old POS report.
                  </>
                )}
              </p>
              {result.notices.map((n) => (
                <Notice key={n} tone="warn">
                  {n}
                </Notice>
              ))}
              <Rows rows={result.rows} total={result.counts.create + result.counts.update + result.counts.skip + result.counts.error} />
              <Button disabled={busy !== null || toSave === 0} onClick={() => file && void send(file, kind, { ...options, mapping: result.mapping, dateOrder: result.dateOrder }, true)}>
                {busy === "saving" ? "Saving…" : toSave ? `Import ${amount(toSave, kind)}` : "Nothing new to import"}
              </Button>
              {result.counts.error > 0 && toSave > 0 && <p className="text-sm text-ink-soft">Rows with problems are left out.</p>}
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function Rows({ rows, total = rows.length }: { rows: PreviewRow[]; total?: number }) {
  if (!rows.length) return null;
  return (
    <div>
      <div className="max-h-112 overflow-y-auto">
        <Table>
          <thead>
            <tr>
              <th>Row</th>
              <th>What happens</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.row}>
                <td className="tabular-nums text-ink-soft">{r.row}</td>
                <td>
                  <Badge tone={ACTIONS[r.action].tone}>{ACTIONS[r.action].label}</Badge>
                </td>
                <td>
                  {r.label}
                  {r.messages.length > 0 && <span className="block text-ink-soft">{r.messages.join(". ")}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      {total > rows.length && (
        <p className="mt-2 text-sm text-ink-soft">
          Showing {count(rows.length)} of {count(total)}, problems first.
        </p>
      )}
    </div>
  );
}

function downloadExample(kind: ImportKind) {
  const { fields } = KIND_INFO[kind];
  const line = (values: string[]) => values.map((v) => (/[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v)).join(",");
  const url = URL.createObjectURL(new Blob([`${line(fields.map((f) => f.label))}\n${line(fields.map((f) => f.example))}\n`], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `example-${kind}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
