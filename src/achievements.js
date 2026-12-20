// Game-specific milestones and achievement evaluator.
export const ACHIEVEMENTS = [
  { id: 'first_portal', title: 'First Light', desc: 'Complete your first level portal.' },
  { id: 'precision_tuner', title: 'Precision Tuner', desc: 'Land an exact snap bonus (+25).' },
  { id: 'surge_dancer', title: 'Surge Dancer', desc: 'Dodge an incoming surge.' },
  { id: 'fog_breaker', title: 'Fog Breaker', desc: 'Flush the fog back with F.' },
  { id: 'twin_architect', title: 'Twin Architect', desc: 'Clear Level 3: Twin Portals.' },
  { id: 'shared_mastery', title: 'Shared Mastery', desc: 'Clear Level 5: Shared Shafts.' },
  { id: 'untouched', title: 'Untouched Conduit', desc: 'Clear Level 6 with full integrity.' },
  { id: 'grand_master', title: 'Grand Planisphere', desc: 'Clear all 6 levels.' },
];

export function checkAchievements(saved, state) {
  const have = new Set(saved.achievements);
  const newlyUnlocked = [];
  const grant = (id) => {
    if (have.has(id)) return;
    have.add(id);
    saved.achievements.push(id);
    const meta = ACHIEVEMENTS.find((a) => a.id === id);
    if (meta) newlyUnlocked.push(meta);
  };

  if (state.exactCount > 0) grant('precision_tuner');
  if (state.dodgeCount > 0) grant('surge_dancer');
  if (state.flushCount > 0) grant('fog_breaker');

  const clearedIds = Object.entries(saved.levels || {})
    .filter(([, rec]) => rec && rec.cleared)
    .map(([k]) => Number(k));
  if (clearedIds.length >= 1) grant('first_portal');
  if (clearedIds.includes(3)) grant('twin_architect');
  if (clearedIds.includes(5)) grant('shared_mastery');
  if (clearedIds.includes(6) && saved.levels['6'] && saved.levels['6'].bestHealth >= 3) grant('untouched');
  if (clearedIds.length >= 6) grant('grand_master');

  return newlyUnlocked;
}
