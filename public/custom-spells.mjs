export const customSpellEffects = [
  ['attack', 'Spell attack'], ['save', 'Saving throw'], ['damage', 'Automatic damage'],
  ['heal', 'Healing'], ['manual', 'DM adjudicates'],
];
export const customSpellTargets = [
  ['self', 'Self'], ['ally', 'Self or an ally'], ['enemy', 'Another creature'], ['any', 'Any creature'], ['area', 'Map area'],
];
export const customSpellAreaShapes = [
  ['sphere', 'Sphere'], ['square', 'Ground square'], ['cone', 'Cone'], ['cube', 'Cube from caster'], ['line', 'Line'],
];
export const customSpellAreaIsDirectional = type => ['cone', 'cube', 'line'].includes(type);
export const customSpellAreaSizeLabel = type => ({ sphere: 'Radius', square: 'Side length', cube: 'Side length' })[type] ?? 'Length';
export const customSpellSchools = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'];
export const customSpellDamageTypes = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
export const customSpellAnimations = ['auto', 'acid', 'cold', 'fire', 'force', 'heal', 'lightning', 'missiles', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder', 'ward'];
export const customSpellDice = [4, 6, 8, 10, 12, 20];
export const customSpellLimit = 32;
export const customSpellDurationLimit = 600;
export const customSpellConditions = ['blinded', 'deafened', 'incapacitated', 'invisible', 'paralyzed', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
export const customSpellSaveAbilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const customSpellTargetLimit = 8;
export const customRitualDuration = 10 * 60 * 1000;
export const customReactionTriggers = [
  ['damaged', 'After taking damage from a creature'],
  ['spell-cast', 'When you see another creature cast a spell'],
];
export const hasSelectedTargets = spell => (spell?.targetCount ?? 1) > 1;

export function isCustomSpellId(id) {
  return typeof id === 'string' && /^custom-spell-[0-9a-f]{32}$/.test(id);
}

function requireField(valid, error) {
  if (!valid) throw new Error(error);
}

function option(value, choices, label) {
  requireField(choices.includes(value), `Choose a valid ${label}.`);
  return value;
}

function integer(value, min, max, label) {
  requireField(Number.isInteger(value) && value >= min && value <= max, `${label} must be a whole number from ${min} to ${max}.`);
  return value;
}

function prose(value, limit, label) {
  requireField(typeof value === 'string' && value.length <= limit && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),
    `Enter up to ${limit} characters for ${label}.`);
  return value.trim();
}

function dimension(value, max, label) {
  integer(value, 5, max, label);
  requireField(value % 5 === 0, `${label} must be a multiple of 5 feet.`);
  return value;
}

function normalizeArea(area) {
  requireField(area && typeof area === 'object' && !Array.isArray(area), 'Choose a spell area.');
  const type = option(area.type, customSpellAreaShapes.map(([id]) => id), 'area shape');
  const size = dimension(area.size, 60, customSpellAreaSizeLabel(type));
  return { type, size, ...(type === 'line' ? { width: dimension(area.width, 30, 'Line width') } : {}) };
}

function normalizeOngoing(input, target, type) {
  if (input == null) return;
  requireField(typeof input === 'object' && !Array.isArray(input), 'Choose an ongoing effect.');
  const kind = option(input.kind, ['condition', 'zone'], 'ongoing effect');
  const rounds = integer(input.rounds, 1, customSpellDurationLimit, 'Duration in rounds');
  const condition = input.condition ? option(input.condition, customSpellConditions, 'condition') : undefined;
  if (kind === 'zone') {
    requireField(target === 'area' && type === 'save', 'Persistent areas use a map area.');
    requireField(typeof input.difficult === 'boolean' && (input.difficult || condition), 'Choose difficult terrain or a condition for the area.');
    return { kind, rounds, difficult: input.difficult, ...(condition ? { condition } : {}) };
  }
  requireField(condition && type !== 'manual', 'Choose an automated effect and a condition.');
  return { kind, rounds, condition };
}

function normalizeMaterialRequirement(input) {
  if (input == null) return;
  requireField(typeof input === 'object' && !Array.isArray(input), 'Choose a material requirement.');
  const name = prose(input.name ?? '', 100, 'the component name');
  const quantity = integer(input.quantity ?? 1, 1, 100, 'Component quantity');
  const costGp = integer(input.costGp ?? 0, 0, 1000000, 'Component value in GP');
  requireField(typeof input.consumed === 'boolean', 'Choose whether the component is consumed.');
  requireField(!/[\r\n\t]/.test(name) && (name || !costGp && !input.consumed && quantity === 1),
    'Enter a single-line inventory component name for costly, consumed or multiple materials.');
  return { name, quantity, costGp, consumed: input.consumed };
}

export function spellMaterialLabel(requirement) {
  if (!requirement) return '';
  const { name, quantity, costGp, consumed } = requirement;
  return [
    name ? `${quantity} × ${name}` : 'Component pouch or spellcasting focus',
    costGp ? `${costGp} gp each` : '',
    consumed ? 'consumed on casting' : '',
    name && !costGp && !consumed && quantity === 1 ? 'pouch or focus can substitute' : '',
  ].filter(Boolean).join(' · ');
}

export function normalizeCustomSpell(input) {
  requireField(input && typeof input === 'object' && !Array.isArray(input) && isCustomSpellId(input.id), 'Invalid custom spell ID.');
  const { id } = input;
  const name = prose(input.name, 60, 'the spell name');
  requireField(name && !/[\r\n\t]/.test(name), 'Enter a single-line spell name.');
  const level = integer(input.level, 0, 9, 'Spell level');
  const type = option(input.type, customSpellEffects.map(([id]) => id), 'effect');
  const target = option(input.target, customSpellTargets.map(([id]) => id), 'target');
  const targetCount = integer(input.targetCount ?? 1, 1, customSpellTargetLimit, 'Maximum targets');
  requireField(targetCount === 1 || !['self', 'area'].includes(target), 'Choose individual creatures to set a target count.');
  const area = target === 'area' ? normalizeArea(input.area) : undefined;
  const ongoing = normalizeOngoing(input.ongoing, target, type);
  const zone = ongoing?.kind === 'zone';
  requireField(!area || type === 'save', 'Map areas use a saving throw effect.');
  requireField(Array.isArray(input.components) && input.components.length <= 3 && input.components.every(component => ['V', 'S', 'M'].includes(component)),
    'Choose Verbal, Somatic or Material components.');
  requireField(typeof input.concentration === 'boolean', 'Choose whether the spell requires concentration.');
  const castingTime = option(input.castingTime, ['1 Action', '1 Bonus Action', '1 Reaction'], 'casting time');
  const reaction = castingTime === '1 Reaction';
  requireField(input.ritual === undefined || typeof input.ritual === 'boolean', 'Choose whether this spell is a ritual.');
  requireField(!input.ritual || level > 0 && !reaction, 'Rituals require a leveled action or bonus-action spell.');
  requireField(!reaction || !area && targetCount === 1, 'Reaction spells target yourself or the triggering creature.');
  const spell = {
    id, name, level, type, target,
    school: option(input.school, customSpellSchools, 'school'),
    castingTime,
    ...(input.ritual ? { ritual: true } : {}),
    ...(reaction ? {
      reactionTrigger: option(input.reactionTrigger, customReactionTriggers.map(([value]) => value), 'reaction trigger'),
      ...(target === 'self' ? { triggerRange: integer(input.triggerRange, 5, 300, 'Trigger range in feet') } : {}),
    } : {}),
    range: target === 'self' || customSpellAreaIsDirectional(area?.type) ? 0 : integer(input.range, 5, 300, 'Range in feet'),
    ...(area ? { area } : {}),
    ...(ongoing ? { ongoing } : {}),
    ...(targetCount > 1 ? { targetCount } : {}),
    components: ['V', 'S', 'M'].filter(component => input.components.includes(component)),
    concentration: input.concentration,
    animation: option(input.animation, customSpellAnimations, 'animation'),
    description: prose(input.description ?? '', 1600, 'the description'),
  };
  if (spell.components.includes('M')) {
    spell.material = prose(input.material ?? '', 180, 'materials');
    const requirement = normalizeMaterialRequirement(input.materialRequirement);
    if (requirement) spell.materialRequirement = requirement;
  } else requireField(input.materialRequirement == null, 'Select the Material component to require materials.');
  if (type === 'attack') spell.attackMode = option(input.attackMode, ['melee', 'ranged'], 'spell attack mode');
  if (type === 'save' && (!zone || ongoing.condition)) {
    spell.save = option(input.save, customSpellSaveAbilities, 'saving throw ability');
    if (!zone) spell.saveSuccess = option(input.saveSuccess, ['none', 'half'], 'effect on a successful save');
    if (input.fixedDc != null) spell.fixedDc = integer(input.fixedDc, 1, 40, 'Fixed save DC');
  }
  if (type !== 'manual' && !zone) {
    const minimum = type === 'save' && ongoing?.kind === 'condition' ? 0 : 1;
    spell.diceCount = integer(input.diceCount, minimum, 12, 'Dice count');
    spell.die = option(input.die, customSpellDice, 'die size');
    spell.modifier = integer(input.modifier, -20, 40, 'Flat modifier');
    spell.upcastDice = level > 0 && spell.diceCount ? integer(input.upcastDice, 0, 4, 'Extra dice per slot level') : 0;
    if (!spell.diceCount) spell.modifier = 0;
    if (type === 'heal') {
      requireField(typeof input.addModifier === 'boolean', 'Choose whether to add the spellcasting ability modifier.');
      spell.addModifier = input.addModifier;
    } else spell.damageType = option(input.damageType, customSpellDamageTypes, 'damage type');
  }
  return spell;
}

export function normalizeCustomSpells(input) {
  requireField(Array.isArray(input) && input.length <= customSpellLimit, `Use up to ${customSpellLimit} custom spell definitions per character.`);
  const spells = input.map(normalizeCustomSpell);
  requireField(new Set(spells.map(spell => spell.id)).size === spells.length, 'Custom spell IDs must be unique on this character.');
  return spells;
}

export function customSpellFor(actor, id) {
  if (!isCustomSpellId(id)) return;
  const definition = actor?.customSpellDefinitions?.find(spell => spell.id === id);
  if (!definition) return;
  const direction = customSpellAreaIsDirectional(definition.area?.type);
  return {
    ...definition,
    ...(definition.area ? { type: 'area-save', area: { ...definition.area, direction } } : {}),
    ...(definition.ongoing?.kind === 'zone' ? { type: 'persistent-area', durationRounds: definition.ongoing.rounds } : {}),
    custom: true, classes: [],
    rangeLabel: direction || definition.target === 'self' ? 'Self' : `${definition.range} ft`,
  };
}
