// Entry point: finds the DOM, builds the HUD/overlay adapter, creates the Game, attaches listeners once.
import { Game, MAX_HEALTH, AUTO_ADVANCE } from './game.js';
import { LEVELS } from './levels.js';
import { Renderer } from './renderer.js';
import { AudioEngine } from './audio.js';
import { loadData, saveData, clearData, recordHighScore, recordLevelResult } from './storage.js';
import { ACHIEVEMENTS, checkAchievements } from './achievements.js';
import { createInput } from './input.js';
import { coverOf } from './fog.js';

const $ = (id) => document.getElementById(id);
const set = (id, v) => { const el = $(id), t = String(v); if (el.textContent !== t) el.textContent = t; };
const OVERLAYS = { menu: 'menu', paused: 'pause', levelDone: 'levelDone', over: 'over', win: 'win' };
let saved = loadData();
const persist = () => saveData(saved);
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
    const rec = saved && saved.levels && saved.levels[String(lv.id)];
    b.className = rec && rec.cleared ? 'lvl-card cleared' : 'lvl-card';
    b.dataset.action = 'startLevel';
    b.dataset.dir = String(i);
    b.style.setProperty('--swatch', lv.theme.glow);
    b.setAttribute('aria-label', `Start level ${i + 1}: ${lv.name} (${lv.difficulty})`);
    const st = document.createElement('strong');
    st.textContent = `${rec && rec.cleared ? '✓ ' : ''}${i + 1}. ${lv.name}`;
    const sp = document.createElement('span');
    sp.textContent = rec && rec.cleared && rec.bestTime !== null
      ? `${lv.difficulty} · Best ${rec.bestTime.toFixed(1)}s`
      : `${lv.difficulty} · ${lv.assemblies.length}P · ${lv.wheels.length}W`;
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

const showToasts = (list) => {
  const stack = $('toastStack');
  if (!stack || !list.length) return;
  for (const a of list) {
    const el = document.createElement('div');
    el.className = 'toast';
    const st = document.createElement('strong');
    st.textContent = `Milestone · ${a.title}`;
    const tx = document.createElement('span');
    tx.textContent = a.desc;
    el.append(st, tx);
    stack.append(el);
    setTimeout(() => el.remove(), 4200);
  }
};

let lastAchTick = 0;
const ui = {
  hud(s) {
    set('hudLevel', `${s.levelIdx + 1} / ${s.levels}`);
    set('hudScore', s.score);
    set('hudHealth', '◆'.repeat(s.health) + '◇'.repeat(MAX_HEALTH - s.health));
    $('hudHealth').setAttribute('aria-label', `${s.health} of ${MAX_HEALTH} conduit integrity`);
    set('hudTime', mmss(s.def.time - s.time));
    set('hudPortals', `${s.asms.filter((a) => a.open).length} / ${s.asms.length} portals`);
    set('hudName', `${s.def.name} · ${s.def.difficulty}`);
    set('hudFog', s.fog.on ? `Flush ${s.fog.cd > 0 ? Math.ceil(s.fog.cd) + 's' : 'ready'}` : 'No fog');
    $('hudTime').classList.toggle('low', s.def.time - s.time <= 15);
    $('hudFog').dataset.fog = String(Math.round(Math.max(0, ...s.asms.map((a) => coverOf(s, a.idx))) * 100));
    const sig = s.exactCount + s.dodgeCount * 100 + s.flushCount * 10000;
    if (typeof saved !== 'undefined' && sig !== lastAchTick) {
      lastAchTick = sig;
      const unlocked = checkAchievements(saved, s);
      if (unlocked.length) { persist(); showToasts(unlocked); }
    }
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
    if (typeof audio !== 'undefined' && audio) audio.setTheme(s.def.theme.key);
    for (const [scene, id] of Object.entries(OVERLAYS)) $(id).hidden = scene !== s.scene || ((helpOpen || settingsOpen || pendingConfirm) && scene === 'paused');
    $('objective').textContent = s.def.hint;
    if (s.scene === 'over') {
      const isNew = recordHighScore(saved, s.score);
      if (isNew) persist();
      set('overReason', REASONS[s.over]);
      set('overScore', s.score);
      $('overBestBadge').hidden = !isNew;
      set('overBest', `Best score: ${saved.highScore}`);
    }
    if (s.scene === 'levelDone') {
      const rec = recordLevelResult(saved, s.def.id, s.summary);
      recordHighScore(saved, s.score);
      const unlocked = checkAchievements(saved, s);
      persist();
      if (unlocked.length) showToasts(unlocked);
      set('doneTitle', `${s.def.name} complete`);
      set('doneBonus', `Time +${s.summary.timeBonus} · Conduit +${s.summary.healthBonus} · Exact snaps ${s.summary.exact}`);
      set('doneScore', s.score);
      renderStatGrid('doneStats', [
        ['Clear time', `${s.summary.elapsed.toFixed(1)}s`],
        ['Best time', `${rec.bestTime.toFixed(1)}s`],
        ['Dodges', s.summary.dodges],
        ['Flushes', s.summary.flushes],
      ]);
    }
    if (s.scene === 'menu') {
      renderLevelSelect();
      $('menuBest').hidden = saved.highScore <= 0;
      set('menuBest', `Best score: ${saved.highScore}`);
      set('menuBadges', `Milestones unlocked: ${saved.achievements.length} / ${ACHIEVEMENTS.length}`);
    }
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
    if (s.scene === 'win') {
      if (s.summary) recordLevelResult(saved, s.def.id, s.summary);
      const isNew = recordHighScore(saved, s.score);
      const unlocked = checkAchievements(saved, s);
      persist();
      if (unlocked.length) showToasts(unlocked);
      set('winScore', s.score);
      $('winBestBadge').hidden = !isNew;
      set('winBest', `Best score: ${saved.highScore}`);
    }
    const overlay = $(OVERLAYS[s.scene]);
    const btn = overlay && overlay.querySelector('button');
    if (btn) btn.focus();
  },
};

const canvas = $('board');
const renderer = new Renderer(canvas);
const audio = new AudioEngine();
const applySettings = () => {
  const st = saved.settings;
  audio.setSfxEnabled(st.sfx);
  audio.setMusicEnabled(st.music);
  confirmEnabled = !!st.confirmReset;
  document.body.dataset.reduced = st.reducedMotion ? 'true' : 'false';
  renderer.setReducedMotionOverride(st.reducedMotion);
  if (game) game.state.tutorialDismissed = !!st.tutorialDismissed;
  $('setSfx').checked = !!st.sfx;
  $('setMusic').checked = !!st.music;
  $('setReduced').checked = !!st.reducedMotion;
  $('setConfirm').checked = !!st.confirmReset;
  $('setTutorial').checked = !st.tutorialDismissed;
  syncAudioHud();
};
const syncAudioHud = () => {
  const b = $('hudSfx');
  if (b) {
    b.textContent = audio.sfxEnabled ? 'SFX' : 'Muted';
    b.setAttribute('aria-pressed', String(audio.sfxEnabled));
  }
  const m = $('hudMusic');
  if (m) {
    m.textContent = audio.musicEnabled ? 'Music On' : 'Music Off';
    m.setAttribute('aria-pressed', String(audio.musicEnabled));
  }
};
let helpOpen = false;
let helpPausedGame = false;
let settingsOpen = false;
let settingsPausedGame = false;
let pendingConfirm = null;
let confirmPausedGame = false;
let confirmEnabled = true;
let game;

function hasLevelProgress(s) {
  return s.time > 5 || s.exactCount > 0 || s.asms.some((a) => a.open);
}
function hasRunProgress(s) {
  return s.levelIdx > 0 || s.score > 0 || hasLevelProgress(s);
}
function openConfirm(action, title, text) {
  pendingConfirm = action;
  set('confirmTitle', title);
  set('confirmText', text);
  if (game.state.scene === 'playing') { confirmPausedGame = true; game.pause(); }
  $('confirm').hidden = false;
  $('pause').hidden = true;
  const b = $('confirm').querySelector('button');
  if (b) b.focus();
}
function closeConfirm(run) {
  const act = pendingConfirm;
  const wasPaused = confirmPausedGame;
  pendingConfirm = null;
  confirmPausedGame = false;
  $('confirm').hidden = true;
  if (run && act) {
    if (act === 'reset') game.resetLevel();
    else if (act === 'restart') game.restart();
    else if (act === 'menu') game.toMenu();
    else game.handleAction({ type: act });
    return;
  }
  if (wasPaused && game.state.scene === 'paused') game.resume();
  else if (game.state.scene === 'paused') $('pause').hidden = false;
}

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

function setSettings(open) {
  settingsOpen = open;
  $('settings').hidden = !open;
  if (open) {
    applySettings();
    if (game.state.scene === 'playing') { settingsPausedGame = true; game.pause(); }
    $('pause').hidden = true;
    const b = $('settings').querySelector('input, button');
    if (b) b.focus();
  } else {
    if (settingsPausedGame) { settingsPausedGame = false; game.resume(); }
    else if (game.state.scene === 'paused') $('pause').hidden = false;
  }
}

const announce = (msg) => {
  const el = $('srLive');
  if (el && el.textContent !== msg) el.textContent = msg;
};
const origAudioHandle = audio.handle.bind(audio);
audio.handle = (e, s) => {
  origAudioHandle(e, s);
  if (e.type === 'portal') announce('Portal opened.');
  else if (e.type === 'constellation') announce('Constellation matched.');
  else if (e.type === 'surgeWarn') announce(`Surge warning on wheel ${e.wheel + 1}.`);
  else if (e.type === 'surgeHit') announce(`Surge hit wheel ${e.wheel + 1}.`);
  else if (e.type === 'fizzle') announce('Surge dodged.');
  else if (e.type === 'flush') announce('Fog flushed back.');
};
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const openOverlay = [...document.querySelectorAll('.overlay')].find((el) => !el.hidden);
  if (!openOverlay) return;
  const focusable = [...openOverlay.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
game = new Game({ renderer, ui, audio });
applySettings();
for (const [id, key, invert] of [
  ['setSfx', 'sfx', false],
  ['setMusic', 'music', false],
  ['setReduced', 'reducedMotion', false],
  ['setConfirm', 'confirmReset', false],
  ['setTutorial', 'tutorialDismissed', true],
]) {
  $(id).addEventListener('change', (e) => {
    saved.settings[key] = invert ? !e.target.checked : !!e.target.checked;
    applySettings();
    persist();
  });
}
createInput({
  root: document.body,
  canvas,
  onAction: (a) => {
    audio.unlock();
    if (a.type === 'toggleSfx') { saved.settings.sfx = !saved.settings.sfx; applySettings(); persist(); return; }
    if (a.type === 'toggleMusic') { saved.settings.music = !saved.settings.music; applySettings(); persist(); return; }
    if (a.type === 'settings') { setSettings(!settingsOpen); return; }
    if (a.type === 'closeSettings') { setSettings(false); return; }
    if (a.type === 'clearData') { saved = clearData(); applySettings(); renderLevelSelect(); return; }
    if (settingsOpen && a.type === 'pause') { setSettings(false); return; }
    if (a.type === 'dismissTutorial') { saved.settings.tutorialDismissed = true; persist(); }
    if (a.type === 'select' || a.type === 'spin' || a.type === 'wheel') audio.playAction(a.type === 'select' ? 'select' : 'spin');
    if (a.type === 'confirmYes') { closeConfirm(true); return; }
    if (a.type === 'confirmNo') { closeConfirm(false); return; }
    if (pendingConfirm && a.type === 'pause') { closeConfirm(false); return; }
    if (a.type === 'help') { setHelp(!helpOpen); return; }
    if (a.type === 'closeHelp') { setHelp(false); return; }
    if (helpOpen && a.type === 'pause') { setHelp(false); return; }
    const s = game.state;
    if (confirmEnabled && (s.scene === 'playing' || s.scene === 'paused')) {
      if (a.type === 'reset' && hasLevelProgress(s)) {
        openConfirm('reset', 'Reset this level?', `You will lose current progress on ${s.def.name} and return to its start.`);
        return;
      }
      if (a.type === 'restart' && hasRunProgress(s)) {
        openConfirm('restart', 'Restart full run?', `This resets score (${s.score}) and returns to Level 1.`);
        return;
      }
      if (a.type === 'menu' && hasRunProgress(s)) {
        openConfirm('menu', 'Return to menu?', 'Your current run progress will be lost.');
        return;
      }
    }
    game.handleAction(a);
  },
  canCapture: () => !helpOpen && !settingsOpen && !pendingConfirm && game.state.scene === 'playing',
});
window.addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state.scene === 'playing') {
    game.pause();
    announce('Game paused while tab was hidden.');
  }
});
if (typeof ResizeObserver === 'function') new ResizeObserver(() => renderer.resize()).observe(canvas);
