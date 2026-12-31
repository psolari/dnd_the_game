// SRD 5.2.1 class feature resource definitions. Store spent uses rather
// than maximums, which are derived from current class levels.
export const CLASS_FEATURES = [
  { id: 'second-wind', name: 'Second Wind', classId: 'fighter', minimum: 1,
    uses: [[1,2],[4,3],[10,4]], shortRecovery: 1, cost: 'bonus' },
  { id: 'bardic-inspiration', name: 'Bardic Inspiration', classId: 'bard', minimum: 1, uses: [[1,1]], shortRecovery: 0, cost: 'bonus' },
  { id: 'persistent-rage', name: 'Persistent Rage recovery', classId: 'barbarian', minimum: 15, uses: [[15,1]], shortRecovery: 0, cost: 'initiative' },
  { id: 'rage', name: 'Rage', classId: 'barbarian', minimum: 1,
    uses: [[1,2],[3,3],[6,4],[12,5],[17,6]], shortRecovery: 1, cost: 'bonus' },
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
    const max = feature.id === 'bardic-inspiration' ? Math.max(1, Math.floor(((actor.abilities?.cha ?? 10) - 10) / 2)) : feature.uses.filter(([threshold]) => threshold <= level).at(-1)[1];
    const raw = actor.classFeatureSpent?.[feature.id];
    const spent = Number.isInteger(raw) ? Math.max(0, Math.min(max, raw)) : 0;
    return [{ ...feature, level, max, spent, remaining: max - spent, shortRecovery: feature.id === 'bardic-inspiration' && level >= 5 ? 'all' : feature.shortRecovery }];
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

// Track Rage in the character's own completed turns; free-roam duration is DM-adjudicated.
export function rageDamage(actor) {
  const level = classLevel(actor, 'barbarian');
  return level >= 16 ? 4 : level >= 9 ? 3 : level >= 1 ? 2 : 0;
}
export function rageAllowed(actor, heavyArmor = false) {
  const level = classLevel(actor, 'barbarian');
  const conditions = actor.conditions ?? [];
  return level > 0 && actor.hp > 0 && !actor.deathSaves?.dead && !heavyArmor
    && !conditions.some(condition => level >= 15 ? condition === 'unconscious'
      : ['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(condition));
}
export function rageActive(actor, heavyArmor = false) {
  return Boolean(actor.rage && actor.rage.remaining > 0 && actor.rage.turns < 100 && rageAllowed(actor, heavyArmor));
}
export function startRage(actor) {
  actor.rage = { remaining: classLevel(actor,'barbarian') >= 15 ? 100 : 2, turns: 0 };
  delete actor.concentration;
}
export function extendRage(actor) {
  if (actor.rage && classLevel(actor,'barbarian') < 15) actor.rage.remaining = Math.min(2, 100 - actor.rage.turns);
}
export function finishRageTurn(actor) {
  if (!actor.rage) return;
  actor.rage.turns++;
  actor.rage.remaining--;
  if (actor.rage.turns >= 100 || actor.rage.remaining <= 0) delete actor.rage;
}

export function sneakAttackDice(actor) { return Math.ceil(classLevel(actor, 'rogue') / 2); }
export function bardicDie(actor) { const level = classLevel(actor, 'bard'); return level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6; }
export function hasBardicInspiration(actor) { return [6,8,10,12].includes(actor?.bardicInspiration?.sides) && actor.bardicInspiration.turnsLeft > 0 && !actor.deathSaves?.dead; }
export function addBardicDie(roll, face, sides) {
  return { ...roll, total: roll.total + face, bardicBonus: face, diceGroups: [...roll.diceGroups, { sides, faces: [face], label: 'Bardic Inspiration' }] };
}

export const sculptSpells = {
  name: 'Sculpt Spells',
  level: 6,
  guidance: 'Manual. When your Evocation spell affects creatures you can see, you can protect up to the spell’s level plus one of them. They automatically pass their saves and take zero damage if a successful save would usually halve it.',
};

export function isEvoker(row) {
  return row.classId === 'wizard' && row.subclassName?.trim().toLowerCase() === 'evoker';
}

export function classLevelFeatures(row, classDefinition) {
  const features = classDefinition?.levels?.[row.level - 1]?.features ?? [];
  if (row.level !== sculptSpells.level || !isEvoker(row)) return features;
  return [...features.filter(name => name !== 'Wizard Subclass'), sculptSpells.name];
}

export function classProgressionFeatures(classes, classFor) {
  return [...new Set(classes.flatMap(row => {
    const definition = classFor(row.classId);
    return (definition?.levels ?? []).slice(0, row.level).flatMap((_, index) =>
      classLevelFeatures({ ...row, level: index + 1 }, definition));
  }))];
}
