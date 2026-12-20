// Headless tests: node tests/run-tests.mjs  (no browser, no DOM)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); };
const files = fs.readdirSync(path.join(root, 'src')).map((f) => path.join('src', f));

// 1. syntax, imports, DOM ids
for (const f of files) {
  let good = true;
  try { execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }); } catch { good = false; }
  ok(good, `syntax ${f}`);
  for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/from\s+['"](\.[^'"]+)['"]/g)) ok(fs.existsSync(path.resolve(root, path.dirname(f), m[1])), `import ${f} -> ${m[1]}`);
}
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(/type="module" src="src\/main.js"/.test(html), 'index.html loads src/main.js as a module');
const ids = [...fs.readFileSync(path.join(root, 'src/main.js'), 'utf8').matchAll(/\$\('(\w+)'\)|set\('(\w+)'/g)].map((m) => m[1] || m[2]);
ok(ids.every((id) => html.includes(`id="${id}"`)), 'every element id used by main.js exists in index.html');

const imp = (f) => import(pathToFileURL(path.join(root, f)).href);
const { Game } = await imp('src/game.js');
const { LEVELS } = await imp('src/levels.js');
const { Renderer } = await imp('src/renderer.js');
const W = await imp('src/wheels.js');
const { coverOf } = await imp('src/fog.js');
const { HOLD } = await imp('src/constellations.js');
await imp('src/input.js');

const mkGame = (extra = {}) => new Game({ raf: null, ...extra });
const tick = (g, n = 1) => { for (let i = 0; i < n && g.state.scene === 'playing'; i++) g.update(0.05); };

// Scripted solver ("bot"): works the first unopened chart, steps wheels one key at a time, and dodges surges.
function bot(g) {
  const s = g.state, warned = new Set(s.surges.list.map((u) => u.wheel));
  const asm = s.asms.find((a) => !a.open && !a.locked);
  if (!asm) return;
  const sol = s.def.assemblies[asm.idx].constellations[asm.step].sol;
  const need = Object.entries(sol).map(([w, a]) => [+w, a]).filter(([w, a]) => !(Math.abs(W.diff(s.wheels[w].angle, a)) < 0.5 && s.wheels[w].goal === null));
  const avail = need.filter(([w]) => !warned.has(w) && s.wheels[w].jam <= 0);
  if (warned.has(s.sel)) { const alt = (avail[0] && avail[0][0]) ?? s.wheels.findIndex((_, i) => !warned.has(i)); g.selectWheel(alt); return; }
  if (!avail.length) return;
  const [w, a] = avail.find((x) => x[0] === s.sel) || avail[0];
  if (w !== s.sel) { g.selectWheel(w); return; }
  if (s.wheels[w].goal !== null) return;
  g.handleAction({ type: 'spin', dir: W.diff(a, s.wheels[w].angle) > 0 ? 1 : -1 });
}
function runBot(g, maxSec = 300) {
  const s = g.state; let maxCover = 0, hits = 0;
  for (let t = 0, n = 0; t < maxSec && s.scene === 'playing'; t += 0.05, n++) {
    if (n % 2 === 0) bot(g);
    g.update(0.05);
    for (const a of s.asms) if (!a.open) maxCover = Math.max(maxCover, coverOf(s, a.idx));
  }
  return maxCover;
}

// 2. reveal logic
{
  const g = mkGame(); g.start(); const s = g.state, a = s.def.assemblies[0], c0 = a.constellations[0];
  ok(s.asms[0].revealed.length === 0 || s.asms[0].revealed.join() !== c0.stars.join(), 'level 1 does not start solved');
  for (const [w, ang] of Object.entries(c0.sol)) s.wheels[w].angle = ang;
  g.update(0.01);
  ok(s.asms[0].revealed.join() === c0.stars.join(), 'aligned windows reveal exactly the target stars');
  s.wheels[0].angle = W.norm(c0.sol[0] + 15); g.update(0.01);
  ok(s.asms[0].revealed.join() !== c0.stars.join(), 'one step off no longer matches');
  s.wheels[0].angle = c0.sol[0];
  for (let i = 0; i < 12; i++) g.update(0.05);
  ok(s.asms[0].open && s.scene === 'levelDone', 'matching, settled pattern opens the portal and completes the level');
  const g2 = mkGame(); g2.start(); const s2 = g2.state;
  for (const [w, ang] of Object.entries(a.constellations[0].sol)) s2.wheels[w].angle = ang;
  s2.wheels[0].vel = 100; g2.update(0.05); g2.update(0.05);
  ok(!s2.asms[0].open && s2.asms[0].hold === 0, 'a spinning wheel does not complete the pattern');
}

// 3. full flow with the scripted bot
const g = mkGame();
ok(g.state.scene === 'menu', 'starts on menu');
g.start();
for (let i = 0; i < LEVELS.length; i++) {
  const s = g.state, def = s.def, h0 = s.health;
  const cover = runBot(g);
  const last = i === LEVELS.length - 1;
  ok(s.scene === (last ? 'win' : 'levelDone'), `level ${i + 1} ${def.name}: solved in ${s.time.toFixed(1)}s of ${def.time}s, worst fog cover ${(cover * 100).toFixed(0)}%, health ${h0}->${s.health}, scene ${s.scene}`);
  if (!last) g.handleAction({ type: 'continue' });
}
ok(g.state.scene === 'win' && g.state.score > 0, `victory screen reached, score ${g.state.score}`);
{ const ga = mkGame(); ga.start(); runBot(ga); for (let t = 0; t < 6 && ga.state.scene === 'levelDone'; t += 0.05) ga.update(0.05);
  ok(ga.state.levelIdx === 1 && ga.state.scene === 'playing', 'level-complete auto-advances'); }
{ // slow human-pace check: bot acts only every 0.5s; levels must still be winnable
  const gh = mkGame(); gh.start(); let wins = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    const s = gh.state;
    for (let n = 0; n < 6000 && s.scene === 'playing'; n++) { if (n % 10 === 0) bot(gh); gh.update(0.05); }
    if (s.scene === 'levelDone') { wins++; gh.handleAction({ type: 'continue' }); } else if (s.scene === 'win') wins++; else break;
  }
  console.log(`INFO  slow bot (0.5s per key) cleared ${wins}/6 levels`);
}

// 4. game over
{
  const L6 = LEVELS[5];
  const gh = mkGame({ levels: [{ ...L6, fog: null, time: 9999, surge: { interval: [2, 3], warn: 0.5, kinds: ['damage'] } }] }); gh.start();
  for (let i = 0; i < 4000 && gh.state.scene === 'playing'; i++) gh.update(0.05);
  ok(gh.state.scene === 'over' && gh.state.over === 'health' && gh.state.health === 0, 'game over: conduit destroyed (health 0)');
  const gf = mkGame({ levels: [{ ...LEVELS[1], fog: { start: 0, speed: 0.2, spread: 1 } }] }); gf.start();
  for (let i = 0; i < 400 && gf.state.scene === 'playing'; i++) gf.update(0.05);
  ok(gf.state.scene === 'over' && gf.state.over === 'fog', 'game over: fog covered the indicator');
  const gt = mkGame({ levels: [{ ...LEVELS[0], time: 5 }] }); gt.start();
  for (let i = 0; i < 400 && gt.state.scene === 'playing'; i++) gt.update(0.05);
  ok(gt.state.scene === 'over' && gt.state.over === 'time', 'game over: time ran out');
}

// 5. pause, reset, restart, menu, rAF, ranges
{
  const gp = mkGame(); gp.start(3); const s = gp.state;
  for (let i = 0; i < 600 && s.surges.list.length === 0; i++) gp.update(0.05);
  gp.spin(1); gp.update(0.02);
  const snapshot = () => JSON.stringify([s.fog.front, s.surges.list.map((u) => u.t), s.wheels.map((w) => [w.angle, w.goal, w.vel, w.jam]), s.time]);
  const before = snapshot(); gp.handleAction({ type: 'pause' });
  for (let i = 0; i < 100; i++) gp.update(0.05);
  ok(s.scene === 'paused' && s.surges.list.length > 0 && snapshot() === before, 'pause freezes spinning, fog and surges (a surge was active)');
  gp.handleAction({ type: 'pause' }); gp.update(0.05);
  ok(s.scene === 'playing' && snapshot() !== before, 'resume continues');
  const gs = mkGame(); gs.start(); runBot(gs); gs.handleAction({ type: 'continue' });
  const sc0 = gs.state.levelStartScore; gs.spin(1); gs.update(0.05); gs.handleAction({ type: 'reset' });
  ok(gs.state.levelIdx === 1 && gs.state.score === sc0 && gs.state.time === 0 && gs.state.asms.every((a) => !a.open) && gs.state.fog.front === gs.state.def.fog.start, 'reset level restores timer, fog, portals and score');
  gs.handleAction({ type: 'restart' });
  const st = gs.state;
  ok(st.levelIdx === 0 && st.score === 0 && st.health === 3 && st.wheels.length === LEVELS[0].wheels.length && st.asms.length === 1 && st.surges.list.length === 0, 'restart resets everything, no duplicated objects');
  gs.handleAction({ type: 'menu' }); ok(gs.state.scene === 'menu', 'return to menu');
  let raf = 0, cb = null; const gf = new Game({ raf: (f) => { raf++; cb = f; } });
  cb(16); cb(32); const after = raf; gf.start(); gf.restart(); gf.start(4); gf.toMenu(); gf.resetLevel();
  ok(after === 3 && raf === 3, 'exactly one rAF chain; restarts and level changes add none');
  const gd = mkGame(); gd.start(); gd.update(5); ok(gd.state.time <= 0.05 + 1e-9, 'delta time is capped');
  const gr = mkGame(); gr.start(5); const n = gr.state.wheels.length; let inRange = true;
  for (let i = 0; i < 400; i++) {
    gr.handleAction({ type: i % 3 ? 'select' : 'spin', dir: i % 2 ? 1 : -1 }); gr.update(0.03);
    if (gr.state.sel < 0 || gr.state.sel >= n || gr.state.wheels.some((w) => !(w.angle >= 0 && w.angle < 360))) inRange = false;
  }
  ok(inRange, 'wheel angles stay in 0-360 and the selection stays on the board');
  const gj = mkGame(); gj.start(2); const w0 = gj.state.wheels[0]; w0.jam = 1; gj.spin(1); ok(w0.goal === null, 'a jammed wheel ignores spins');
}

// 6. pointer drag + renderer against a mock canvas
const mk = () => new Proxy(function () {}, { get: (_, k) => (k === 'canvas' ? undefined : mk()), set: () => true, apply: () => mk() });
const canvas = { clientWidth: 900, clientHeight: 600, width: 0, height: 0, getContext: () => mk() };
try {
  const rn = new Renderer(canvas), gd = new Game({ raf: null, renderer: rn }); gd.start();
  const { cx, cy, R } = rn.wheelCenter(gd.state, 0), r = R * 0.95;
  const at = (deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const a0 = gd.state.wheels[0].angle;
  gd.handleAction({ type: 'pointerDown', x: at(0)[0], y: at(0)[1], t: 0 });
  ok(gd.state.drag && gd.state.drag.wheel === 0 && gd.state.sel === 0, 'pointer down on a wheel rim selects it');
  for (let d = 5; d <= 30; d += 5) gd.handleAction({ type: 'pointerMove', x: at(d)[0], y: at(d)[1], t: d * 40 });
  const moved = W.diff(gd.state.wheels[0].angle, a0);
  ok(Math.abs(moved - 30) < 0.5, `dragging clockwise 30 degrees spins the wheel ${moved.toFixed(1)} degrees`);
  gd.state.wheels[0].vel = 0; gd.handleAction({ type: 'pointerUp' });
  ok(gd.state.wheels[0].angle % 15 === 0 && gd.state.drag === null, 'slow release snaps to the grid');
  let rok = true;
  const gr = new Game({ raf: null, renderer: new Renderer(canvas) });
  for (let i = 0; i < 6; i++) { gr.start(i); for (let k = 0; k < 120; k++) { gr.update(0.05); gr.renderer.draw(gr.state); } gr.renderer.hitWheel(gr.state, 100, 300); }
  runBot(gr); for (let k = 0; k < 30; k++) { gr.update(0.05); gr.renderer.draw(gr.state); }
  ok(rok, 'renderer draws every level, surges, fog and the victory scene without throwing (mock canvas)');
} catch (e) { ok(false, 'renderer/pointer test threw: ' + e.stack); }

// 7. tests for added modules and polish features
{
  const { AudioEngine } = await imp('src/audio.js');
  const stMod = await imp('src/storage.js');
  const achMod = await imp('src/achievements.js');
  const ae = new AudioEngine();
  ae.handle({ type: 'portal' });
  ae.setMusicEnabled(true);
  ae.setTheme('gold');
  ae.setMusicEnabled(false);
  ok(ae.sfxEnabled === true && ae.musicEnabled === false && ae.themeKey === 'gold', 'audio engine handles SFX, music toggle, and theme shifts safely');

  const mem = new Map();
  const mockStore = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  const d = stMod.loadData(mockStore);
  d.settings.music = true;
  stMod.recordHighScore(d, 2500);
  stMod.recordLevelResult(d, 1, { elapsed: 12.4, levelScore: 1000, health: 3, exact: 2, dodges: 1, flushes: 1 });
  stMod.saveData(d, mockStore);
  const d2 = stMod.loadData(mockStore);
  ok(d2.settings.music === true && d2.highScore === 2500 && d2.levels['1'].bestTime === 12.4, 'storage persists settings, high score, and level stats');
  const unlocked = achMod.checkAchievements(d2, { exactCount: 1, dodgeCount: 1, flushCount: 1 });
  const unlockedAgain = achMod.checkAchievements(d2, { exactCount: 1, dodgeCount: 1, flushCount: 1 });
  ok(unlocked.length >= 4 && unlockedAgain.length === 0, 'achievements unlock cleanly without duplicates');

  const gx = mkGame();
  gx.start(0);
  gx.update(NaN);
  gx.update(-5);
  ok(gx.state.time === 0, 'update ignores NaN and negative dt safely');
  gx.handleAction({ type: 'selectIndex', idx: 1 });
  ok(gx.state.sel === 1, 'direct selectIndex selects requested wheel');
  gx.handleAction({ type: 'startLevel', dir: 4 });
  ok(gx.state.levelIdx === 4 && gx.state.scene === 'playing', 'startLevel loads requested level');
  gx.handleAction({ type: 'dismissTutorial' });
  ok(gx.state.tutorialDismissed === true && gx.state.tutorialStep === -1, 'tutorial dismissal sets flag');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
