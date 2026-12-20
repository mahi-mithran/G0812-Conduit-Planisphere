// Owns the state, scene machine, the single rAF loop, score, health, timer and restart.
import { LEVELS } from './levels.js';
import { createWheels, updateWheels, stepWheel, dragWheel, snapWheel, releaseWheel, diff } from './wheels.js';
import { createAsms, updateConstellations, allOpen } from './constellations.js';
import { createFog, updateFog, pushFog, flush, fogLost } from './fog.js';
import { createSurges, updateSurges } from './surges.js';

export const MAX_DT = 0.05;
export const MAX_HEALTH = 3;
export const AUTO_ADVANCE = 4.5;
export const SNAP_SCORE = 25;
export const TIME_BONUS = 5;
export const HEALTH_BONUS = 150;
export const FOG_PUSH = 0.25;

export class Game {
  constructor({ renderer = null, ui = null, audio = null, raf = globalThis.requestAnimationFrame && globalThis.requestAnimationFrame.bind(globalThis), levels = LEVELS } = {}) {
    this.levels = levels; this.renderer = renderer; this.ui = ui; this.audio = audio;
    this.last = 0; this.shownScene = null;
    this.state = { levels: levels.length, scene: 'menu', levelIdx: 0, score: 0, health: MAX_HEALTH, events: [], over: null };
    this.loadLevel(0);
    this.state.scene = 'menu';
    this.raf = raf;
    this.frame = (now) => {
      const safeNow = Number.isFinite(now) ? now : this.last;
      const dt = this.last && safeNow >= this.last ? Math.min((safeNow - this.last) / 1000, MAX_DT) : 0;
      this.last = safeNow;
      this.update(dt);
      if (this.renderer) this.renderer.draw(this.state);
      this.raf(this.frame);
    };
    if (this.raf) this.raf(this.frame); // the only place the loop is started
    this.sync();
  }

  loadLevel(i) {
    const s = this.state, def = this.levels[i];
    Object.assign(s, {
      levelIdx: i, def, wheels: createWheels(def), asms: createAsms(def), fog: createFog(def), surges: createSurges(def),
      sel: 0, hover: null, drag: null, events: [], time: 0, advance: 0, holdAdvance: false, over: null, exactCount: 0, dodgeCount: 0, flushCount: 0, summary: null,
      tutorialStep: i === 0 && !s.tutorialDismissed ? 0 : -1,
      scene: 'playing', levelStartScore: s.score, levelStartHealth: s.health,
    });
    if (this.renderer) this.renderer.reset();
  }

  start(levelIdx = 0) { Object.assign(this.state, { score: 0, health: MAX_HEALTH }); this.loadLevel(levelIdx); this.sync(); }
  restart() { this.start(0); }
  resetLevel() {
    const s = this.state;
    if (s.scene === 'menu' || s.scene === 'win') return;
    s.score = s.levelStartScore; s.health = s.levelStartHealth;
    this.loadLevel(s.levelIdx); this.sync();
  }
  toMenu() { Object.assign(this.state, { score: 0, health: MAX_HEALTH }); this.loadLevel(0); this.state.scene = 'menu'; this.sync(); }
  pause() { if (this.state.scene === 'playing') { this.state.scene = 'paused'; this.state.drag = null; this.sync(); } }
  resume() { if (this.state.scene === 'paused') { this.state.scene = 'playing'; this.sync(); } }
  togglePause() { this.state.scene === 'paused' ? this.resume() : this.pause(); }
  next() { if (this.state.scene === 'levelDone') { this.loadLevel(this.state.levelIdx + 1); this.sync(); } }

  get playing() { return this.state.scene === 'playing'; }
  selectWheel(id) { if (this.playing && this.state.wheels[id]) { if (id !== this.state.sel && this.state.tutorialStep === 1) this.state.tutorialStep = 2; this.state.sel = id; } }
  selectStep(dir) { const n = this.state.wheels.length; if (this.playing) { const next = (this.state.sel + (dir < 0 ? -1 : 1) + n) % n; if (next !== this.state.sel && this.state.tutorialStep === 1) this.state.tutorialStep = 2; this.state.sel = next; } }
  spin(dir) { if (this.playing) { if (stepWheel(this.state.wheels[this.state.sel], dir) && this.state.tutorialStep === 0) this.state.tutorialStep = 1; } }
  snap() { if (this.playing) { this.afterSnap(this.state.sel, snapWheel(this.state.wheels[this.state.sel])); if (this.state.tutorialStep >= 0 && this.state.tutorialStep < 2) this.state.tutorialStep = 2; } }
  flush() { if (this.playing) flush(this.state); }

  afterSnap(id, r) {
    const s = this.state;
    if (!r || !r.moved) return;
    if (r.exact) { s.score += SNAP_SCORE; s.exactCount += 1; }
    s.events.push({ type: 'snap', wheel: id, exact: r.exact });
  }

  pointerDown(x, y, t = 0) {
    if (!this.playing || !this.renderer) return;
    const hit = this.renderer.hitWheel(this.state, x, y);
    if (!hit) return;
    const s = this.state;
    if (hit.wheel !== s.sel && s.tutorialStep === 1) s.tutorialStep = 2;
    s.sel = hit.wheel;
    s.drag = { wheel: hit.wheel, cx: hit.cx, cy: hit.cy, last: Math.atan2(y - hit.cy, x - hit.cx) * 180 / Math.PI, t };
  }
  pointerMove(x, y, t = 0) {
    const s = this.state, d = s.drag;
    if (!this.playing) { s.hover = null; return; }
    if (!d) {
      const hit = this.renderer ? this.renderer.hitWheel(s, x, y) : null;
      s.hover = hit ? hit.wheel : null;
      return;
    }
    const ang = Math.atan2(y - d.cy, x - d.cx) * 180 / Math.PI;
    const dt = Math.min(0.1, Math.max(0.008, (t - d.t) / 1000 || 0.016));
    if (dragWheel(s.wheels[d.wheel], diff(ang, d.last), dt) && s.tutorialStep === 0) s.tutorialStep = 1;
    d.last = ang; d.t = t;
  }
  pointerLeave() { this.state.hover = null; }
  wheelScroll(x, y, deltaY) {
    if (!this.playing || !deltaY) return;
    const hit = this.renderer ? this.renderer.hitWheel(this.state, x, y) : null;
    if (hit) this.state.sel = hit.wheel;
    this.spin(deltaY > 0 ? 1 : -1);
  }
  pointerUp() {
    const s = this.state, d = s.drag;
    if (!d) return;
    s.drag = null;
    this.afterSnap(d.wheel, releaseWheel(s.wheels[d.wheel]));
  }

  handleAction(a) {
    switch (a.type) {
      case 'select': this.selectStep(a.dir); break;
      case 'selectIndex': this.selectWheel(a.idx); break;
      case 'spin': this.spin(a.dir); break;
      case 'snap': this.snap(); break;
      case 'flush': this.flush(); break;
      case 'pointerDown': this.pointerDown(a.x, a.y, a.t); break;
      case 'pointerMove': this.pointerMove(a.x, a.y, a.t); break;
      case 'pointerLeave': this.pointerLeave(); break;
      case 'wheel': this.wheelScroll(a.x, a.y, a.deltaY); break;
      case 'pointerUp': this.pointerUp(); break;
      case 'pause': if (this.state.scene === 'playing' || this.state.scene === 'paused') this.togglePause(); break;
      case 'reset': this.resetLevel(); break;
      case 'start': this.start(); break;
      case 'startLevel': this.start(Math.max(0, Math.min(this.levels.length - 1, Number(a.dir) || 0))); break;
      case 'restart': this.restart(); break;
      case 'menu': this.toMenu(); break;
      case 'resume': this.resume(); break;
      case 'continue': this.next(); break;
      case 'toggleAdvance': if (this.state.scene === 'levelDone') this.state.holdAdvance = !this.state.holdAdvance; break;
      case 'dismissTutorial': this.state.tutorialDismissed = true; this.state.tutorialStep = -1; break;
      default: break;
    }
    this.sync();
  }

  update(rawDt) {
    const s = this.state, safeDt = Number.isFinite(rawDt) ? rawDt : 0, dt = Math.min(Math.max(safeDt, 0), MAX_DT);
    if (s.scene === 'playing') {
      s.time += dt;
      updateWheels(s, dt);
      updateSurges(s, dt);
      const done = updateConstellations(s, dt);
      if (done) { pushFog(s, FOG_PUSH * done); s.events.push({ type: 'fogBack' }); }
      updateFog(s, dt);
      if (allOpen(s)) this.finishLevel();
      else if (s.health <= 0) this.lose('health');
      else if (fogLost(s)) this.lose('fog');
      else if (s.def.time - s.time <= 0) this.lose('time');
    } else if (s.scene === 'levelDone') {
      if (!s.holdAdvance) {
        s.advance = Math.max(0, s.advance - dt);
        if (s.advance <= 0) this.next();
      }
    }
    if (this.renderer && (s.scene === 'playing' || s.scene === 'levelDone' || s.scene === 'win')) this.renderer.update(dt, s);
    if (this.renderer) for (const e of s.events) this.renderer.handle(e, s);
    if (this.audio) for (const e of s.events) this.audio.handle(e, s);
    for (const e of s.events) {
      if (e.type === 'fizzle') s.dodgeCount += 1;
      else if (e.type === 'flush') s.flushCount += 1;
    }
    s.events.length = 0;
    this.sync();
  }

  lose(reason) { const s = this.state; s.scene = 'over'; s.over = reason; s.drag = null; s.events.push({ type: 'lose' }); }

  finishLevel() {
    const s = this.state;
    const timeBonus = Math.max(0, Math.floor(s.def.time - s.time)) * TIME_BONUS, healthBonus = s.health * HEALTH_BONUS;
    s.score += timeBonus + healthBonus;
    s.summary = {
      timeBonus,
      healthBonus,
      exact: s.exactCount,
      dodges: s.dodgeCount,
      flushes: s.flushCount,
      elapsed: s.time,
      levelScore: s.score - s.levelStartScore,
      health: s.health,
    };
    s.drag = null;
    if (s.levelIdx >= this.levels.length - 1) { s.scene = 'win'; s.events.push({ type: 'win' }); }
    else { s.scene = 'levelDone'; s.advance = AUTO_ADVANCE; s.events.push({ type: 'levelDone' }); }
  }

  sync() {
    if (!this.ui) return;
    this.ui.hud(this.state);
    if (this.shownScene !== this.state.scene) { this.shownScene = this.state.scene; this.ui.scene(this.state); }
  }
}
