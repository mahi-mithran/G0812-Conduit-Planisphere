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
