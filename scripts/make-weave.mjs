/** Draws public/weave.svg: a straw hat crown seen from above, braided in one spiral. Run: node scripts/make-weave.mjs */
import { writeFileSync } from "node:fs";

const SIZE = 1000;
const C = SIZE / 2;
const PITCH = 27; // braid width
const STEP = 17; // distance between straws along the braid
const paths = ["", "", ""];
let i = 0;
for (let theta = 1.2; (PITCH * theta) / (2 * Math.PI) < C - PITCH; i++) {
  const r = (PITCH * theta) / (2 * Math.PI);
  const lean = STEP * 1.05;
  for (const side of [-1, 1]) {
    // Each straw runs from the braid's edge to its middle, leaning forward: a herringbone.
    const pt = (rad, along) => {
      const a = theta + along / Math.max(r, 12);
      return `${(C + rad * Math.cos(a)).toFixed(0)} ${(C + rad * Math.sin(a)).toFixed(0)}`;
    };
    paths[(i * 7 + (side > 0 ? 1 : 0) + Math.floor(i / 5)) % 3] +=
      `M${pt(r + side * PITCH * 0.43, 0)}L${pt(r + side * PITCH * 0.04, lean)}`;
  }
  theta += STEP / Math.max(r, 12);
}
const tones = ["#f0c64a", "#dcae33", "#f7d878"];
writeFileSync(
  "public/weave.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><circle cx="${C}" cy="${C}" r="${C - 14}" fill="#8f6512"/><g fill="none" stroke-width="9.5" stroke-linecap="round">${paths
    .map((d, n) => `<path stroke="${tones[n]}" d="${d}"/>`)
    .join("")}</g></svg>`,
);
