// Surge spawning, warning phase, hit effects and damage.
import { jamWheel, kickWheel } from './wheels.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function createSurges(def) {
  const rng = mulberry32(1000 + def.id * 7919);
  const c = def.surge;
  return { rng, list: [], timer: c ? c.interval[1] + 2 : Infinity };
}

export function updateSurges(state, dt) {
  const c = state.def.surge, S = state.surges;
  if (!c) return;
  S.timer -= dt;
  if (S.timer <= 0) {
    const wheel = S.rng() < 0.7 ? state.sel : Math.floor(S.rng() * state.wheels.length);
    const kind = c.kinds[Math.floor(S.rng() * c.kinds.length)];
    S.list.push({ wheel, kind, t: 0, warn: c.warn });
    S.timer = c.interval[0] + S.rng() * (c.interval[1] - c.interval[0]);
    state.events.push({ type: 'surgeWarn', wheel, kind });
  }
  for (const u of S.list) u.t += dt;
  for (const u of S.list.filter((x) => x.t >= x.warn)) {
    // A surge only lands if the cursor is still on the warned wheel: move off it to dodge.
    if (state.sel === u.wheel) {
      const w = state.wheels[u.wheel];
      if (u.kind === 'kick') kickWheel(w, (S.rng() < 0.5 ? -1 : 1) * (2 + Math.floor(S.rng() * 3)) * 15);
      else if (u.kind === 'jam') jamWheel(w, c.jamTime || 2.5);
      else state.health = Math.max(0, state.health - 1);
      state.events.push({ type: 'surgeHit', wheel: u.wheel, kind: u.kind });
    } else state.events.push({ type: 'fizzle', wheel: u.wheel });
  }
  S.list = S.list.filter((u) => u.t < u.warn);
}
