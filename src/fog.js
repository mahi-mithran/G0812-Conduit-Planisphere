// Fog drift, indicator coverage and pushback. The fog front sweeps across the indicator row.
export const FLUSH_COOLDOWN = 6;
export const FLUSH_PUSH = 0.2;

export function createFog(def) {
  const f = def.fog;
  return { on: !!f, start: f ? f.start : -1, front: f ? f.start : -1, speed: f ? f.speed : 0, spread: f ? f.spread : 1, cd: 0 };
}

// 0 = indicator clear, 1 = fully obscured. `spread` > 1 lets one front cover several indicators at once.
export function coverOf(state, i) {
  const f = state.fog;
  if (!f.on) return 0;
  const n = state.asms.length;
  return Math.max(0, Math.min(1, ((f.front - i / n) * n) / f.spread));
}

export function updateFog(state, dt) {
  const f = state.fog;
  f.cd = Math.max(0, f.cd - dt);
  if (f.on) f.front += f.speed * dt;
}

export function pushFog(state, amount) {
  const f = state.fog;
  if (f.on) f.front = Math.max(f.start, f.front - amount);
}

export function flush(state) {
  const f = state.fog;
  if (!f.on || f.cd > 0) return false;
  pushFog(state, FLUSH_PUSH); f.cd = FLUSH_COOLDOWN;
  state.events.push({ type: 'flush' });
  return true;
}

export const fogLost = (state) => state.asms.some((a) => !a.open && coverOf(state, a.idx) >= 1);
