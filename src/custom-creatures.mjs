import { DEFAULT_CREATURE_APPEARANCE, normalizeCreatureAppearance, validCreatureAppearanceField } from '../public/creature-appearance.mjs';
import { creatureStatBlockForActor, creatureTemplate, readCreatureStatBlock } from '../public/creature-stat-block.mjs';
import { FLIGHT_STEP_FEET, isAirborne } from '../public/flight.mjs';
import { sizeCategory } from '../public/creature-size.mjs';
import { catalog, makeMonster } from './rules.mjs';

const appearanceLabels = {
  model: 'base model', bodyColor: 'body color', accentColor: 'accent color', scale: 'model scale', details: 'detail setting',
};

export function readCreatureAppearance(input, previous) {
  if (input === undefined) return undefined;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Choose a creature appearance.');
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(DEFAULT_CREATURE_APPEARANCE, key)) throw new Error('Choose a known creature appearance setting.');
    if (!validCreatureAppearanceField(key, value)) throw new Error(`Choose a valid ${appearanceLabels[key]}.`);
  }
  return normalizeCreatureAppearance({ ...previous, ...input });
}

export function makeCustomCreature(statBlock, { templateId, name } = {}) {
  const { monsterId, ...base } = makeMonster(templateId ?? 'commoner', name ?? (templateId == null ? 'Custom Creature' : undefined));
  const template = templateId == null ? undefined : creatureTemplate(catalog, monsterId);
  const { initiative, traits, spellAttackOverride, spellSaveDcOverride, ...stats } = readCreatureStatBlock(statBlock, { template, catalog });
  const sheetOverrides = Object.fromEntries(Object.entries({ initiative, spellAttack: spellAttackOverride, spellSaveDc: spellSaveDcOverride })
    .filter(([, value]) => value !== null));

  return {
    ...base,
    ...stats,
    size: sizeCategory(stats.size) ?? 'Medium',
    ...(template ? { monsterId } : {}),
    ...(Object.keys(sheetOverrides).length ? { sheetOverrides } : {}),
    slots: { ...stats.maxSlots },
    maxHp: stats.hp,
    xp: stats.xpReward,
    attackId: stats.attacks[0]?.id ?? null,
    featureNames: traits,
  };
}

export function editCreatureSheet(actor, statBlock = {}, { creatureAppearance } = {}) {
  const appearance = readCreatureAppearance(creatureAppearance, actor.creatureAppearance);
  const patch = appearance === undefined ? {} : { creatureAppearance: appearance };
  if (!statBlock || typeof statBlock !== 'object' || Array.isArray(statBlock)) throw new Error('Enter a creature stat block.');
  if (!Object.keys(statBlock).length) return patch;

  const template = creatureTemplate(catalog, actor.monsterId);
  const previous = creatureStatBlockForActor(actor, template);
  const { hp, initiative, traits, specialActions, spellAttackOverride, spellSaveDcOverride, ...stats } = readCreatureStatBlock(statBlock, { template, catalog, previous });
  const has = key => Object.hasOwn(statBlock, key);
  if (has('flySpeed') && stats.flySpeed < FLIGHT_STEP_FEET && isAirborne(actor)) {
    throw new Error(`Land the creature before reducing its flying speed below ${FLIGHT_STEP_FEET} feet.`);
  }

  for (const [key, value] of Object.entries(stats)) if (has(key)) patch[key] = value;
  if (has('size')) patch.size = sizeCategory(stats.size) ?? 'Medium';
  if (has('hp')) {
    patch.maxHp = hp;
    patch.hp = actor.hp === actor.maxHp ? hp : Math.min(actor.hp, hp);
  }
  for (const [field, key, value] of [
    ['initiative', 'initiative', initiative],
    ['spellAttackOverride', 'spellAttack', spellAttackOverride],
    ['spellSaveDcOverride', 'spellSaveDc', spellSaveDcOverride],
  ]) {
    if (!has(field)) continue;
    patch.sheetOverrides ??= { ...actor.sheetOverrides };
    if (value === null) delete patch.sheetOverrides[key];
    else patch.sheetOverrides[key] = value;
  }
  if (has('maxSlots')) {
    patch.slots = Object.fromEntries(Object.entries(stats.maxSlots).map(([level, max]) => {
      const spent = (previous.maxSlots[level] ?? 0) - (actor.slots?.[level] ?? 0);
      return [level, Math.max(0, Math.min(max, max - spent))];
    }));
  }
  if (has('traits') || has('specialActions')) {
    patch.featureNames = traits;
    patch.specialActions = specialActions;
  }
  if (has('xpReward')) patch.xp = stats.xpReward;
  if (has('attacks')) {
    patch.attackId = stats.attacks.some(attack => attack.id === actor.attackId) ? actor.attackId : stats.attacks[0]?.id ?? null;
  }
  if (has('conditionImmunities') && actor.conditions?.length) {
    const newImmunities = stats.conditionImmunities.filter(condition => !previous.conditionImmunities.includes(condition));
    const conditions = actor.conditions.filter(condition => !newImmunities.includes(condition));
    if (conditions.length !== actor.conditions.length) patch.conditions = conditions;
  }
  return patch;
}
