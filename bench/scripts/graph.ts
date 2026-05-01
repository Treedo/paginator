/**
 * Конвертує `results.json` у простий log-scale SVG-графік.
 * Без зовнішніх залежностей — щоб бенчмарки не тягли charting-бібліотеки.
 */

import { readFile, writeFile } from 'node:fs/promises';

interface DepthResult {
  depth: number;
  offsetMs: number;
  keysetMs: number;
}

const W = 760;
const H = 380;
const PADDING = { l: 56, r: 16, t: 24, b: 40 };

async function main(): Promise<void> {
  const raw = JSON.parse(await readFile('results.json', 'utf8')) as {
    results: DepthResult[];
  };
  const results = raw.results;
  const xs = results.map((r) => Math.log10(r.depth));
  const ys = results.flatMap((r) => [Math.log10(r.offsetMs), Math.log10(r.keysetMs)]);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);

  const innerW = W - PADDING.l - PADDING.r;
  const innerH = H - PADDING.t - PADDING.b;
  const sx = (x: number) => PADDING.l + ((x - xMin) / (xMax - xMin || 1)) * innerW;
  const sy = (y: number) => PADDING.t + (1 - (y - yMin) / (yMax - yMin || 1)) * innerH;

  const path = (key: 'offsetMs' | 'keysetMs') =>
    results
      .map((r, i) => `${i === 0 ? 'M' : 'L'}${sx(Math.log10(r.depth))},${sy(Math.log10(r[key]))}`)
      .join(' ');

  const ticksX = results.map((r) => r.depth);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">
  <rect width="${W}" height="${H}" fill="#fff"/>
  <g stroke="#e5e7eb" stroke-width="1">
    ${ticksX.map((d) => `<line x1="${sx(Math.log10(d))}" y1="${PADDING.t}" x2="${sx(Math.log10(d))}" y2="${PADDING.t + innerH}"/>`).join('')}
  </g>
  <g fill="#374151" text-anchor="middle">
    ${ticksX.map((d) => `<text x="${sx(Math.log10(d))}" y="${H - 10}">${d.toLocaleString()}</text>`).join('')}
  </g>
  <text x="${PADDING.l + innerW / 2}" y="${H - 24}" fill="#6b7280" text-anchor="middle">Page depth (log)</text>
  <text x="14" y="${PADDING.t + innerH / 2}" fill="#6b7280" transform="rotate(-90 14 ${PADDING.t + innerH / 2})" text-anchor="middle">Time, ms (log)</text>
  <path d="${path('offsetMs')}" fill="none" stroke="#dc2626" stroke-width="2"/>
  <path d="${path('keysetMs')}" fill="none" stroke="#2563eb" stroke-width="2"/>
  <g transform="translate(${PADDING.l + 12}, ${PADDING.t + 12})">
    <rect width="120" height="44" fill="#fff" stroke="#e5e7eb"/>
    <circle cx="14" cy="16" r="5" fill="#dc2626"/>
    <text x="26" y="20" fill="#111827">OFFSET</text>
    <circle cx="14" cy="34" r="5" fill="#2563eb"/>
    <text x="26" y="38" fill="#111827">keyset</text>
  </g>
</svg>`;

  await writeFile('results.svg', svg);
  console.log('[graph] wrote results.svg');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
