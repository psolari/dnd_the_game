// SRD 5.2.1 class feature resource definitions. Store spent uses rather
// than maximums, which are derived from current class levels.
export const CLASS_FEATURES = [
  { id: 'second-wind', name: 'Second Wind', classId: 'fighter', minimum: 1,
    uses: [[1,2],[4,3],[10,4]], shortRecovery: 1, cost: 'bonus' },
  { id: 'action-surge', name: 'Action Surge', classId: 'fighter', minimum: 2,
    uses: [[2,1],[17,2]], shortRecovery: 'all', cost: 'surge' },
];
export function classLevel(actor, id) {
  return actor.classLevels?.length
    ? actor.classLevels.filter(entry => entry.classId === id).reduce((sum, entry) => sum + entry.level, 0)
    : actor.classId === id ? actor.level ?? 1 : 0;
}
export function featureResources(actor) {
  if (actor.kind && actor.kind !== 'player') return [];
  return CLASS_FEATURES.flatMap(feature => {
    const level = classLevel(actor, feature.classId);
    if (level < feature.minimum) return [];
    const max = feature.uses.filter(([threshold]) => threshold <= level).at(-1)[1];
    const raw = actor.classFeatureSpent?.[feature.id];
    const spent = Number.isInteger(raw) ? Math.max(0, Math.min(max, raw)) : 0;
    return [{ ...feature, level, max, spent, remaining: max - spent }];
  });
}
export function setFeatureRemaining(actor, feature, remaining) {
  (actor.classFeatureSpent ??= {})[feature.id] = feature.max - remaining;
}
export function recoverClassFeatures(actor, long = false) {
  for (const feature of featureResources(actor)) {
    const remaining = long || feature.shortRecovery === 'all' ? feature.max : Math.min(feature.max, feature.remaining + feature.shortRecovery);
    setFeatureRemaining(actor, feature, remaining);
  }
}
