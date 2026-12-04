// Optional helper: builds star charts + masks that provably reveal each target at its solution
// angles (using the game's own reveal logic) and writes src/levels.js.   Run: node tools/gen-levels.mjs
import fs from 'node:fs';
import { revealedStars, norm, diff } from '../src/wheels.js';
import { mulberry32 } from '../src/surges.js';

const T = {
  blue: { key: 'blue', name: 'Blue-white arc', bg: ['#050b16', '#10294a'], glow: '#9fe4ff', pipe: '#4f86b8', star: '#e8f8ff', fog: '#cfe6f5', mask: '#13202e' },
  amber: { key: 'amber', name: 'Amber relay', bg: ['#150d04', '#3a2308'], glow: '#ffb347', pipe: '#b9792a', star: '#fff0c8', fog: '#e9cf9f', mask: '#2a1c0c' },
  green: { key: 'green', name: 'Green phosphor', bg: ['#021008', '#0a3a1a'], glow: '#5dff8f', pipe: '#3f9c5e', star: '#d8ffe4', fog: '#bfe9cb', mask: '#0c2316' },
  violet: { key: 'violet', name: 'Violet plasma', bg: ['#0e0619', '#2f1550'], glow: '#c58bff', pipe: '#8a5fc4', star: '#f1e4ff', fog: '#d9c6f0', mask: '#1e1033' },
  copper: { key: 'copper', name: 'Red-hot copper', bg: ['#180805', '#4a1d0e'], glow: '#ff7a4d', pipe: '#c0603a', star: '#ffe2d2', fog: '#f0c2ae', mask: '#2e140c' },
  gold: { key: 'gold', name: 'Gold starlight', bg: ['#17140a', '#4d4420'], glow: '#fff3b0', pipe: '#e0bf5a', star: '#fffbe6', fog: '#f3ead0', mask: '#2b2610' },
};
const specs = [
  { name: 'Spin Up', diff: 'Easy', theme: T.blue, cols: 1, rows: 1, time: 180, fog: null, surge: null, wheels: 2,
    hint: 'Select a wheel, spin it with A/D, and line the windows up so the stars match the indicator. Space snaps to the grid.',
    asms: [{ col: 0, row: 0, wheels: [0, 1], consts: [3], decoys: 3 }] },
  { name: 'First Haze', diff: 'Easy+', theme: T.amber, cols: 1, rows: 1, time: 120, fog: { start: 0, speed: 0.0045, spread: 1 }, surge: null, wheels: 3,
    hint: 'Three wheels this time, and fog is creeping over the indicator. Match it before it disappears.',
    asms: [{ col: 0, row: 0, wheels: [0, 1, 2], consts: [4], decoys: 3 }] },
  { name: 'Twin Portals', diff: 'Medium', theme: T.green, cols: 2, rows: 1, time: 110, fog: { start: 0, speed: 0.0075, spread: 1 },
    surge: { interval: [8, 12], warn: 1.5, kinds: ['kick'] }, wheels: 4,
    hint: 'Two portals. A warning arc marks the wheel a surge will strike: move your cursor off it.',
    asms: [{ col: 0, row: 0, wheels: [0, 1], consts: [4], decoys: 3 }, { col: 1, row: 0, wheels: [2, 3], consts: [4], decoys: 3 }] },
  { name: 'Sequence', diff: 'Medium+', theme: T.violet, cols: 1, rows: 1, time: 100, fog: { start: 0, speed: 0.011, spread: 1 },
    surge: { interval: [6, 9], warn: 1.2, kinds: ['jam'], jamTime: 2.5 }, wheels: 3,
    hint: 'Two constellations in a row. Each one you finish pushes the fog back. Surges can jam a wheel.',
    asms: [{ col: 0, row: 0, wheels: [0, 1, 2], consts: [3, 4], decoys: 4 }] },
  { name: 'Shared Shafts', diff: 'Hard', theme: T.copper, cols: 3, rows: 1, time: 120, fog: { start: 0, speed: 0.011, spread: 2.2 },
    surge: { interval: [4, 7], warn: 1.0, kinds: ['kick'] }, wheels: 5,
    hint: 'Wheels are shared between charts, so spinning one moves another. Fog can swallow several indicators at once. Press F to flush it back.',
    asms: [{ col: 0, row: 0, wheels: [0, 1, 2], consts: [4], decoys: 3 }, { col: 1, row: 0, wheels: [2, 3, 4], consts: [4], decoys: 3 },
           { col: 2, row: 0, wheels: [4, 1, 0], consts: [4], decoys: 3 }] },
  { name: 'Grand Planisphere', diff: 'Final', theme: T.gold, cols: 2, rows: 2, time: 170, fog: { start: -0.05, speed: 0.011, spread: 2 },
    surge: { interval: [3.5, 6], warn: 0.9, kinds: ['kick', 'jam', 'damage'], jamTime: 2 }, wheels: 7,
    hint: 'Open the three outer portals to unseal the master chart, then finish its constellation before the fog arrives.',
    asms: [{ col: 0, row: 0, wheels: [0, 1, 2], consts: [4], decoys: 3 }, { col: 1, row: 0, wheels: [2, 3, 4], consts: [4], decoys: 3 },
           { col: 0, row: 1, wheels: [4, 5, 0], consts: [4], decoys: 3 }, { col: 1, row: 1, wheels: [1, 3, 5, 6], consts: [5], decoys: 4, master: true }] },
];

function genAsm(sp, start, rng) {
  for (let attempt = 0; attempt < 5000; attempt++) {
    const stars = [], cons = [];
    let id = 0, ok = true;
    const place = () => {
      for (let t = 0; t < 200; t++) {
        const ring = Math.floor(rng() * 3), a = Math.floor(rng() * 72) * 5;
        if (stars.every((s) => s.ring !== ring || Math.abs(diff(s.a, a)) >= 40)) return { ring, a };
      }
      return null;
    };
    for (const n of sp.consts) {
      const ids = [];
      for (let i = 0; i < n; i++) { const p = place(); if (!p) { ok = false; break; } stars.push({ id, ...p }); ids.push(id++); }
      cons.push({ stars: ids, sol: Object.fromEntries(sp.wheels.map((w) => [w, Math.floor(rng() * 24) * 15])) });
    }
    for (let i = 0; ok && i < sp.decoys; i++) { const p = place(); if (!p) ok = false; else stars.push({ id: id++, ...p }); }
    if (!ok) continue;
    const masks = sp.wheels.map((w) => {
      const seen = new Set(), windows = [];
      const add = (ring, c) => { const k = ring + ':' + c; if (!seen.has(k)) { seen.add(k); windows.push({ ring, c }); } };
      cons.forEach((c) => c.stars.forEach((sid) => add(stars[sid].ring, norm(stars[sid].a - c.sol[w]))));
      for (let i = 0; i < 2; i++) add(Math.floor(rng() * 3), Math.floor(rng() * 72) * 5);
      return { wheel: w, windows };
    });
    const fake = { def: { assemblies: [{ stars, masks }] }, wheels: start.map((a) => ({ angle: a })) };
    const eq = (r, t) => r.length === t.length && r.every((v, i) => v === t[i]);
    let good = true;
    cons.forEach((c, k) => {
      const saved = fake.wheels.map((w) => w.angle);
      for (const w of sp.wheels) fake.wheels[w].angle = c.sol[w];
      if (!eq(revealedStars(fake, 0), c.stars)) good = false;
      fake.wheels.forEach((w, i) => (w.angle = saved[i]));
      if (eq(revealedStars(fake, 0), c.stars)) good = false; // must not start solved
      if (k > 0 && JSON.stringify(c.sol) === JSON.stringify(cons[k - 1].sol)) good = false;
    });
    if (good) return { stars, masks, constellations: cons };
  }
  throw new Error('no valid chart for ' + sp.name);
}

const levels = specs.map((s, i) => {
  const rng = mulberry32(777 + i * 31);
  const start = Array.from({ length: s.wheels }, () => (1 + Math.floor(rng() * 23)) * 15);
  const assemblies = s.asms.map((a) => ({ col: a.col, row: a.row, ...(a.master ? { master: true } : {}), ...genAsm(a, start, rng) }));
  return { id: i + 1, name: s.name, difficulty: s.diff, hint: s.hint, theme: s.theme, cols: s.cols, rows: s.rows, time: s.time, fog: s.fog, surge: s.surge, wheels: start.map((a) => ({ start: a })), assemblies };
});
const j = (o) => JSON.stringify(o);
let out = '// Pure level data (generated by tools/gen-levels.mjs, safe to edit by hand).\n// Adding a level = appending an object; no other file changes.\n// stars: {id, ring 0-2, a degrees}; masks: per wheel, windows {ring, c = window centre in degrees};\n// constellations: target star ids + sol (wheel id -> solution angle), used by the tests.\nexport const LEVELS = [\n';
for (const L of levels) {
  out += ' {\n';
  for (const k of ['id', 'name', 'difficulty', 'hint', 'theme', 'cols', 'rows', 'time', 'fog', 'surge', 'wheels']) out += `  ${k}: ${j(L[k])},\n`;
  out += '  assemblies: [\n';
  for (const a of L.assemblies) {
    out += `   {\n    col: ${a.col}, row: ${a.row},${a.master ? ' master: true,' : ''}\n    stars: ${j(a.stars)},\n    masks: [\n${a.masks.map((m) => '     ' + j(m)).join(',\n')}\n    ],\n    constellations: ${j(a.constellations)},\n   },\n`;
  }
  out += '  ],\n },\n';
}
fs.writeFileSync(new URL('../src/levels.js', import.meta.url), out + '];\n');
console.log('wrote src/levels.js');
