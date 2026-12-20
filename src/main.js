// Entry point: finds the DOM, builds the HUD/overlay adapter, creates the Game, attaches listeners once.
import { Game, MAX_HEALTH, AUTO_ADVANCE } from './game.js';
import { LEVELS } from './levels.js';
import { Renderer } from './renderer.js';
import { createInput } from './input.js';
import { coverOf } from './fog.js';

const $ = (id) => document.getElementById(id);
const set = (id, v) => { const el = $(id), t = String(v); if (el.textContent !== t) el.textContent = t; };
const OVERLAYS = { menu: 'menu', paused: 'pause', levelDone: 'levelDone', over: 'over', win: 'win' };
const TUTORIAL_STEPS = [
  '1/3 · Spin the selected wheel with A / D, Arrow keys, or by dragging its rim.',
  '2/3 · Switch to the inner wheel with Tab, Q / E, Up / Down, or click it.',
  '3/3 · Match the top indicator stars and hold still to open the portal (Space snaps).',
];
const REASONS = {
  health: 'The conduit was destroyed. Surges only land on the selected wheel: move your cursor off a warned wheel.',
  fog: 'Fog covered a target indicator before its constellation was revealed. Finish constellations to push fog back, or press F to flush.',
  time: 'Time ran out before every portal opened.',
};
const mmss = (t) => { const n = Math.max(0, Math.ceil(t)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

function renderLevelSelect() {
  const host = $('levelSelect');
  host.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lvl-card';
    b.dataset.action = 'startLevel';
    b.dataset.dir = String(i);
    b.style.setProperty('--swatch', lv.theme.glow);
    b.setAttribute('aria-label', `Start level ${i + 1}: ${lv.name} (${lv.difficulty})`);
    const st = document.createElement('strong');
    st.textContent = `${i + 1}. ${lv.name}`;
    const sp = document.createElement('span');
    sp.textContent = `${lv.difficulty} · ${lv.assemblies.length}P · ${lv.wheels.length}W`;
    b.append(st, sp);
    host.append(b);
  });
}

function renderStatGrid(hostId, items) {
  const host = $(hostId);
  if (!host) return;
  host.innerHTML = '';
  for (const [label, value] of items) {
    const box = document.createElement('div');
    box.className = 'stat-box';
    const sp = document.createElement('span'); sp.textContent = label;
    const b = document.createElement('b'); b.textContent = String(value);
    box.append(sp, b);
    host.append(box);
  }
}

const ui = {
  hud(s) {
    set('hudLevel', `${s.levelIdx + 1} / ${s.levels}`);
    set('hudScore', s.score);
    set('hudHealth', '◆'.repeat(s.health) + '◇'.repeat(MAX_HEALTH - s.health));
    set('hudTime', mmss(s.def.time - s.time));
    set('hudPortals', `${s.asms.filter((a) => a.open).length} / ${s.asms.length} portals`);
    set('hudName', `${s.def.name} · ${s.def.difficulty}`);
    set('hudFog', s.fog.on ? `Flush ${s.fog.cd > 0 ? Math.ceil(s.fog.cd) + 's' : 'ready'}` : 'No fog');
    $('hudTime').classList.toggle('low', s.def.time - s.time <= 15);
    $('hudFog').dataset.fog = String(Math.round(Math.max(0, ...s.asms.map((a) => coverOf(s, a.idx))) * 100));
    if (s.scene === 'levelDone') {
      const pct = Math.max(0, Math.min(100, (s.advance / AUTO_ADVANCE) * 100));
      $('doneProgressBar').style.width = `${pct.toFixed(1)}%`;
      set('doneCountdown', s.holdAdvance ? 'Auto-advance paused' : `Next level in ${Math.max(0, s.advance).toFixed(1)}s`);
      set('doneHoldBtn', s.holdAdvance ? 'Resume timer' : 'Pause timer');
    }
    const tut = $('tutorial');
    const showTut = s.scene === 'playing' && s.tutorialStep >= 0 && s.tutorialStep < TUTORIAL_STEPS.length;
    tut.hidden = !showTut;
    if (showTut) set('tutorialText', TUTORIAL_STEPS[s.tutorialStep]);
  },
  scene(s) {
    document.body.dataset.theme = s.def.theme.key;
    document.body.dataset.scene = s.scene;
    for (const [scene, id] of Object.entries(OVERLAYS)) $(id).hidden = scene !== s.scene || (helpOpen && scene === 'paused');
    $('objective').textContent = s.def.hint;
    if (s.scene === 'over') { set('overReason', REASONS[s.over]); set('overScore', s.score); }
    if (s.scene === 'levelDone') {
      set('doneTitle', `${s.def.name} complete`);
      set('doneBonus', `Time +${s.summary.timeBonus} · Conduit +${s.summary.healthBonus} · Exact snaps ${s.summary.exact}`);
      set('doneScore', s.score);
    }
    if (s.scene === 'menu') renderLevelSelect();
    if (s.scene === 'paused') {
      renderStatGrid('pauseStats', [
        ['Level', `${s.levelIdx + 1} / ${s.levels}`],
        ['Time left', mmss(s.def.time - s.time)],
        ['Portals', `${s.asms.filter((a) => a.open).length} / ${s.asms.length}`],
        ['Score', s.score],
        ['Conduit', `${s.health} / ${MAX_HEALTH}`],
        ['Exact snaps', s.exactCount],
      ]);
    }
    if (s.scene === 'win') set('winScore', s.score);
    const overlay = $(OVERLAYS[s.scene]);
    const btn = overlay && overlay.querySelector('button');
    if (btn) btn.focus();
  },
};

const canvas = $('board');
const renderer = new Renderer(canvas);
let helpOpen = false;
let helpPausedGame = false;
let game;

function setHelp(open) {
  helpOpen = open;
  $('help').hidden = !open;
  if (open) {
    if (game.state.scene === 'playing') { helpPausedGame = true; game.pause(); }
    const b = $('help').querySelector('button');
    if (b) b.focus();
  } else if (helpPausedGame) {
    helpPausedGame = false;
    game.resume();
  }
}

game = new Game({ renderer, ui });
createInput({
  root: document.body,
  canvas,
  onAction: (a) => {
    if (a.type === 'help') { setHelp(!helpOpen); return; }
    if (a.type === 'closeHelp') { setHelp(false); return; }
    if (helpOpen && a.type === 'pause') { setHelp(false); return; }
    game.handleAction(a);
  },
  canCapture: () => !helpOpen && game.state.scene === 'playing',
});
window.addEventListener('resize', () => renderer.resize());
if (typeof ResizeObserver === 'function') new ResizeObserver(() => renderer.resize()).observe(canvas);
