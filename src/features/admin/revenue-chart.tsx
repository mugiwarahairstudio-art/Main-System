"use client";
import { useEffect, useRef, useState } from "react";
import { formatIDR } from "@/lib/money";

export type ChartSeries = { id: string; name: string; color: string };
export type ChartPoint = { label: string; values: Record<string, number> };

const H = 240, L = 52, B = 24, T = 10;
const compact = (n: number) =>
  n >= 1e9 ? `${+(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}K` : `${n}`;
function niceStep(max: number) {
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= raw) ?? 10) * p;
}

/** Stacked columns over time, one colour per location. */
export function RevenueChart({ points, series }: { points: ChartPoint[]; series: ChartSeries[] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Drawn at the real width, so the text stays readable on a phone.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    if (!box.current) return;
    const o = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))));
    o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const totals = points.map((p) => series.reduce((s, x) => s + (p.values[x.id] ?? 0), 0));
  const top = Math.max(...totals, 0);
  if (top <= 0) return <p className="py-10 text-center text-sm text-ink-soft">No paid sales in this period.</p>;
  const step = niceStep(top), max = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const slot = (W - L) / points.length, bar = Math.min(24, Math.max(2, slot * 0.7));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const every = Math.ceil(points.length / Math.max(2, Math.floor((W - L) / 70)));
  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-4 text-sm text-ink">
          {series.map((s) => <li key={s.id} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</li>)}
        </ul>
      )}
      <div ref={box} className="relative" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full overflow-visible" role="img" aria-label="Revenue over time. The same numbers are in the table below.">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="#e7e5e4" />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#57534e">{compact(t)}</text>
            </g>
          ))}
          {points.map((p, i) => {
            const x = L + slot * i + (slot - bar) / 2;
            const parts = series.filter((s) => (p.values[s.id] ?? 0) > 0);
            const marks = parts.map((s, k) => {
              const below = parts.slice(0, k).reduce((sum, q) => sum + p.values[q.id], 0);
              const bottom = y(below) - (k > 0 ? 2 : 0), topY = Math.min(y(below + p.values[s.id]), bottom - 1), h = bottom - topY;
              const r = k === parts.length - 1 ? Math.min(4, h, bar / 2) : 0;
              return <path key={s.id} fill={s.color} d={`M${x} ${bottom}V${topY + r}Q${x} ${topY} ${x + r} ${topY}H${x + bar - r}Q${x + bar} ${topY} ${x + bar} ${topY + r}V${bottom}Z`} />;
            });
            return (
              <g key={i} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
                <rect x={L + slot * i} y={T} width={slot} height={H - T - B} fill={hover === i ? "#f5f5f4" : "transparent"} />
                {marks}
                {i % every === 0 && <text x={L + slot * (i + 0.5)} y={H - 6} textAnchor="middle" fontSize="11" fill="#57534e">{p.label}</text>}
              </g>
            );
          })}
        </svg>
        {hover !== null && points[hover] && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-md"
            style={{ left: `${((L + slot * (hover + 0.5)) / W) * 100}%`, transform: `translateX(${hover > points.length / 2 ? "-105%" : "5%"})` }}>
            <p className="font-semibold">{points[hover].label}</p>
            {series.map((s) => <p key={s.id} className="whitespace-nowrap">{s.name}: {formatIDR(points[hover].values[s.id] ?? 0)}</p>)}
            {series.length > 1 && <p className="mt-1 whitespace-nowrap font-medium">Total: {formatIDR(totals[hover])}</p>}
          </div>
        )}
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-ink">Show as table</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full">
            <thead><tr className="border-b border-line text-left"><th className="py-1 font-medium">Date</th>{series.map((s) => <th key={s.id} className="py-1 text-right font-medium">{s.name}</th>)}{series.length > 1 && <th className="py-1 text-right font-medium">Total</th>}</tr></thead>
            <tbody>{points.map((p, i) => <tr key={i} className="border-b border-line"><td className="py-1">{p.label}</td>{series.map((s) => <td key={s.id} className="py-1 text-right tabular-nums">{formatIDR(p.values[s.id] ?? 0)}</td>)}{series.length > 1 && <td className="py-1 text-right tabular-nums">{formatIDR(totals[i])}</td>}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
