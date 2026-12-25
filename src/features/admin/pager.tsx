import Link from "next/link";
import { btnGhost } from "./ui";
export const PAGE_SIZE = 50;
export const pageOf = (v?: string) => Math.max(1, Math.min(100000, Math.trunc(Number(v)) || 1));
/** Escapes the wildcards people may type into a search box. */
export const like = (q: string) => `%${q.trim().slice(0, 100).replace(/[\\%_]/g, "\\$&")}%`;
export function Pager({ base, params, page, more }: { base: string; params: Record<string, string | undefined>; page: number; more: boolean }) {
  if (page === 1 && !more) return null;
  const href = (p: number) => `${base}?${new URLSearchParams([...Object.entries(params).filter((e): e is [string, string] => !!e[1]), ["page", String(p)]])}`;
  return (
    <div className="mt-4 flex items-center justify-end gap-3 text-sm">
      {page > 1 && <Link className={btnGhost} href={href(page - 1)}>Previous</Link>}
      <span>Page {page}</span>
      {more && <Link className={btnGhost} href={href(page + 1)}>Next</Link>}
    </div>
  );
}
