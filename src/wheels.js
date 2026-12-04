// Star-wheel angles, spin physics, snapping, window alignment and star reveal.
export const STEP = 15;       // discrete step / snap grid in degrees
export const SPAN = 28;       // window width in degrees (< 2 * STEP, so one step off never reveals)
export const SNAP_TOL = 4;    // a snap within this many degrees of the grid counts as exact
export const RINGS = [0.16, 0.28, 0.4]; // star ring radii as a fraction of the assembly radius
const EASE_SPEED = 480;       // degrees per second when gliding to a goal
const FRICTION = 2.6;

export const norm = (a) => ((a % 360) + 360) % 360;
export const diff = (a, b) => { const d = norm(a - b); return d > 180 ? d - 360 : d; }; // signed shortest a - b
export const snap15 = (a) => norm(Math.round(a / STEP) * STEP);

export function createWheels(def) {
  return def.wheels.map((w, id) => ({ id, angle: norm(w.start), vel: 0, goal: null, jam: 0, drag: false }));
}

export function stepWheel(w, dir) {
  if (w.jam > 0) return false;
  const base = w.goal !== null ? w.goal : snap15(w.angle);
  w.goal = norm(base + (dir < 0 ? -STEP : STEP));
  w.vel = 0;
  return true;
}

export function dragWheel(w, delta, dt) {
  if (w.jam > 0) return false;
  w.drag = true; w.goal = null;
  w.angle = norm(w.angle + delta);
  w.vel = Math.max(-720, Math.min(720, w.vel * 0.4 + (delta / dt) * 0.6));
  return true;
}

// Snap to the nearest grid angle. exact = the player was within SNAP_TOL of the grid (skill bonus).
export function snapWheel(w) {
  const target = snap15(w.angle);
  const d = Math.abs(diff(w.angle, target));
  w.angle = target; w.vel = 0; w.goal = null;
  return { exact: d > 0.01 && d <= SNAP_TOL, moved: d > 0.01 };
}

export function releaseWheel(w) {
  w.drag = false;
  return Math.abs(w.vel) < 60 ? snapWheel(w) : null; // slow release snaps, fast release keeps momentum
}

export function jamWheel(w, seconds) { w.jam = seconds; w.vel = 0; w.goal = null; }
export function kickWheel(w, degrees) { w.angle = norm(w.angle + degrees); w.vel = 0; w.goal = null; }

export function updateWheels(state, dt) {
  for (const w of state.wheels) {
    if (w.jam > 0) { w.jam = Math.max(0, w.jam - dt); w.vel = 0; w.goal = null; continue; }
    if (w.drag) continue;
    if (w.goal === null && w.vel !== 0) {
      w.angle = norm(w.angle + w.vel * dt);
      w.vel *= Math.exp(-FRICTION * dt);
      if (Math.abs(w.vel) < 25) { w.vel = 0; w.goal = snap15(w.angle); }
    }
    if (w.goal !== null) {
      const d = diff(w.goal, w.angle), mv = EASE_SPEED * dt;
      if (Math.abs(d) <= mv) { w.angle = w.goal; w.goal = null; }
      else w.angle = norm(w.angle + Math.sign(d) * mv);
    }
  }
}

// A star shows only if every mask in the assembly has a window over it on that ring.
// Stars are returned as ascending ids. state.wheels is indexed by wheel id.
export function revealedStars(state, ai) {
  const a = state.def.assemblies[ai], out = [];
  for (const s of a.stars) {
    let seen = true;
    for (const m of a.masks) {
      const rel = s.a - state.wheels[m.wheel].angle;
      if (!m.windows.some((w) => w.ring === s.ring && Math.abs(diff(rel, w.c)) <= SPAN / 2)) { seen = false; break; }
    }
    if (seen) out.push(s.id);
  }
  return out;
}
