// Safe localStorage persistence for settings, high score, per-level stats, and achievements.
const STORAGE_KEY = 'conduit-planisphere:v1';

export const DEFAULT_SETTINGS = {
  sfx: true,
  music: false,
  reducedMotion: false,
  confirmReset: true,
  tutorialDismissed: false,
};

export function createDefaultData() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    highScore: 0,
    levels: {}, // levelId -> { cleared, bestScore, bestTime, bestHealth, exactSnaps, dodges, flushes }
    achievements: [], // unlocked achievement ids
  };
}

export function loadData(store = globalThis.localStorage) {
  const base = createDefaultData();
  if (!store || typeof store.getItem !== 'function') return base;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}) },
      highScore: Number.isFinite(parsed.highScore) && parsed.highScore >= 0 ? Math.floor(parsed.highScore) : 0,
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return base;
  }
}

export function saveData(data, store = globalThis.localStorage) {
  if (!store || typeof store.setItem !== 'function') return false;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearData(store = globalThis.localStorage) {
  if (!store || typeof store.removeItem !== 'function') return createDefaultData();
  try {
    store.removeItem(STORAGE_KEY);
  } catch { /* ignore */ }
  return createDefaultData();
}

export function recordHighScore(data, score) {
  const clean = Math.max(0, Math.floor(Number(score) || 0));
  if (clean > data.highScore) {
    data.highScore = clean;
    return true;
  }
  return false;
}

export function recordLevelResult(data, levelId, stats) {
  const key = String(levelId);
  const prev = data.levels[key] || { cleared: false, bestScore: 0, bestTime: null, bestHealth: 0, exactSnaps: 0, dodges: 0, flushes: 0, clears: 0 };
  const elapsed = Math.max(0, Number(stats.elapsed) || 0);
  const levelScore = Math.max(0, Math.floor(Number(stats.levelScore) || 0));
  const health = Math.max(0, Math.floor(Number(stats.health) || 0));
  const next = {
    cleared: true,
    clears: (prev.clears || 0) + 1,
    bestScore: Math.max(prev.bestScore || 0, levelScore),
    bestTime: prev.bestTime === null ? elapsed : Math.min(prev.bestTime, elapsed),
    bestHealth: Math.max(prev.bestHealth || 0, health),
    exactSnaps: Math.max(prev.exactSnaps || 0, stats.exact || 0),
    dodges: Math.max(prev.dodges || 0, stats.dodges || 0),
    flushes: Math.max(prev.flushes || 0, stats.flushes || 0),
  };
  data.levels[key] = next;
  return next;
}
