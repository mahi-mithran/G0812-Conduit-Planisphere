// Target patterns, match check and portal opening.
import { revealedStars } from './wheels.js';

export const HOLD = 0.45; // seconds a matching, settled pattern must hold

export function createAsms(def) {
  return def.assemblies.map((a, i) => ({ idx: i, open: false, step: 0, hold: 0, locked: !!a.master, revealed: [], shown: 0 }));
}

export const targetOf = (def, asm) => def.assemblies[asm.idx].constellations[Math.min(asm.step, def.assemblies[asm.idx].constellations.length - 1)].stars;
export const sameSet = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
export const allOpen = (state) => state.asms.length > 0 && state.asms.every((a) => a.open);

// Returns the number of constellations completed this frame (the game pushes fog back for each).
export function updateConstellations(state, dt) {
  let done = 0;
  const others = state.asms.filter((a) => !state.def.assemblies[a.idx].master);
  for (const asm of state.asms) {
    const def = state.def.assemblies[asm.idx];
    asm.revealed = revealedStars(state, asm.idx);
    if (asm.revealed.length > asm.shown && !asm.open) state.events.push({ type: 'reveal', asm: asm.idx, n: asm.revealed.length });
    asm.shown = asm.revealed.length;
    if (asm.open) continue;
    asm.locked = !!def.master && !others.every((o) => o.open);
    if (asm.locked) { asm.hold = 0; continue; }
    const settled = def.masks.every((m) => { const w = state.wheels[m.wheel]; return w.goal === null && Math.abs(w.vel) < 1 && !w.drag; });
    if (sameSet(asm.revealed, targetOf(state.def, asm)) && settled) asm.hold += dt; else asm.hold = 0;
    if (asm.hold >= HOLD) {
      asm.hold = 0; asm.step += 1; done += 1; state.score += 100;
      state.events.push({ type: 'constellation', asm: asm.idx });
      if (asm.step >= def.constellations.length) {
        asm.open = true; state.score += 250;
        state.events.push({ type: 'portal', asm: asm.idx });
      }
    }
  }
  return done;
}
