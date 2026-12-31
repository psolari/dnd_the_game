import { manualAbilityScoreRange } from '../public/ability-rolls.mjs';
import { startingHitDice, startingHp } from '../public/starting-hp.mjs';
import { isCustomSpellId, normalizeCustomSpells } from '../public/custom-spells.mjs';
import { parseCustomItem, customItemKey, validItemWeight } from '../public/inventory-weight.mjs';
import { abilityModifier, catalog, makeCharacter, refreshProgression, standardArray } from './rules.mjs';
import { pruneCarriedLights } from './scene-objects.mjs';
import { reconcileHitDice } from './short-rests.mjs';
import { normalizeMiniature, validMiniatureField } from '../public/miniature.mjs';

const lookups = Object.fromEntries(['abilities', 'skills', 'classes', 'ancestries', 'backgrounds', 'feats', 'items', 'weapons', 'armor', 'spells', 'conditions']
  .map(key => [key, new Map(catalog[key].map(entry => [entry.id, entry]))]));
const abilities = catalog.abilities.map(entry => entry.id);
const damageTypes = new Set(['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder']);
const armorTraining = ['light-armor', 'medium-armor', 'heavy-armor', 'all-armor', 'shields'];
const training = new Set([...armorTraining, 'simple-weapons', 'martial-weapons', ...catalog.weapons.map(weapon => weapon.id),
  ...catalog.classes.flatMap(entry => entry.proficiencies)]);
const pointCosts = [0, 1, 2, 3, 4, 5, 7, 9];
const textLimits = {
  pronouns: 40, age: 60, alignment: 60, backgroundName: 60, speciesName: 60,
  className: 60, appearance: 1500, backstory: 6000, personality: 1200, ideals: 1200,
  bonds: 1200, flaws: 1200, characterNotes: 5000, senses: 250, movement: 250, concentration: 100,
};
const numbers = {
  xp: [0, 1000000000], temporaryHp: [0, 1000], exhaustion: [0, 6], hitDiceUsed: [0, 20],
};
const derived = {
  ac: [0, 60], speed: [0, 200], swimSpeed: [0, 200], initiative: [-40, 60], proficiency: [0, 20],
  attacksPerAction: [1, 12], spellAttack: [-30, 60], spellSaveDc: [0, 60],
};
const progressionFields = new Set([
  'classLevels', 'classId', 'level', 'abilities', 'ancestryId', 'lineageId', 'featIds', 'exhaustion', 'overrides',
  'trainingIds', 'masteredWeaponIds', 'inventory', 'weaponId', 'armorId', 'shieldId', 'autoSlots', 'maxSlots', 'pactMagic',
]);

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function int(value, min, max, name) {
  ensure(Number.isInteger(value) && value >= min && value <= max, `${name} must be a whole number from ${min} to ${max}.`);
  return value;
}

function plain(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function fieldText(value, limit) {
  ensure(typeof value === 'string' && value.length <= limit, `Use text up to ${limit} characters.`);
  return value.trim();
}

function present(value) {
  return value !== undefined;
}

function available(list, lookup, label, limit = 500, duplicates = false) {
  ensure(Array.isArray(list) && list.length <= limit && list.every(id => typeof id === 'string' && lookup.has(id)), `Choose valid ${label}.`);
  return duplicates ? [...list] : [...new Set(list)];
}

function labels(value, title, limit = 60) {
  ensure(Array.isArray(value) && value.length <= limit, `Enter up to ${limit} ${title}.`);
  return [...new Set(value.map(label => fieldText(label, 100)).filter(Boolean))];
}

function slotRecord(input) {
  ensure(plain(input), 'Choose spell slots by level.');
  const slots = {};
  for (const [level, count] of Object.entries(input)) {
    ensure(/^[1-9]$/.test(level), 'Spell slots must be level 1 through 9.');
    const amount = int(count, 0, 30, 'Spell slots');
    if (amount) slots[level] = amount;
  }
  return slots;
}

function checkModifiers(input, lookup) {
  ensure(plain(input), 'Enter valid roll modifiers.');
  const values = {};
  for (const [id, value] of Object.entries(input)) {
    ensure(lookup.has(id), 'Unknown check modifier.');
    if (value !== null) values[id] = int(value, -30, 60, 'Roll modifier');
  }
  return values;
}

function classLevels(input, actor) {
  const entries = input.classLevels ?? [{
    classId: input.classId ?? actor.classId,
    level: input.level ?? actor.level,
    subclassName: input.subclassName ?? actor.subclassName,
  }];
  ensure(Array.isArray(entries) && entries.length >= 1 && entries.length <= 12, 'Choose one or more classes.');
  const seen = new Set();
  const levels = entries.map(entry => {
    ensure(plain(entry) && lookups.classes.has(entry.classId) && !seen.has(entry.classId), 'Choose a different class for each class entry.');
    seen.add(entry.classId);
    return {
      classId: entry.classId, level: int(entry.level, 1, 20, 'Class level'),
      subclassName: fieldText(entry.subclassName ?? '', 100),
    };
  });
  ensure(levels.reduce((sum, entry) => sum + entry.level, 0) <= 20, 'Total character level cannot exceed 20.');
  return levels;
}

function startingMaximum(actor, rolls) {
  const dice = startingHitDice(actor.classLevels, id => lookups.classes.get(id));
  const result = startingHp(dice, actor.abilities.con, actor.ancestryId === 'dwarf', rolls);
  ensure(result, 'Starting HP rolls must match the Hit Dice for your selected class levels.');
  return result.total;
}

function applyEquipment(actor, input) {
  if (present(input.inventory)) {
    actor.inventory = available(input.inventory, lookups.items, 'inventory items', 100, true);
    pruneCarriedLights(actor);
  }
  const variants = ['weaponId', 'armorId', 'shieldId'];
  for (const key of variants) {
    const none = { weaponId: 'unarmed-strike', armorId: 'unarmored', shieldId: null }[key];
    const lookup = key === 'weaponId' ? lookups.weapons : lookups.armor;
    const choice = input[key] ?? (input[key] === null ? none : actor[key]);
    const type = lookup.get(choice);
    const validType = key === 'weaponId' || (type?.group === 'shield') === (key === 'shieldId');
    if (present(input[key]) && choice !== none) ensure(type && validType, 'Choose valid equipped gear.');
    actor[key] = choice === none || (type && validType && actor.inventory.includes(choice)) ? choice : none;
  }
  if (lookups.weapons.get(actor.weaponId)?.properties.includes('two-handed')) actor.shieldId = null;
}

function applyCasting(actor, input, recalculate) {
  const definitions = present(input.customSpellDefinitions) ? normalizeCustomSpells(input.customSpellDefinitions) : actor.customSpellDefinitions;
  const ids = new Set(definitions?.map(spell => spell.id));
  const lookup = { has: id => lookups.spells.has(id) || ids.has(id) };
  const keep = id => !isCustomSpellId(id) || ids.has(id);
  const previousKnown = (actor.knownSpellIds ?? actor.spellIds ?? []).filter(keep);
  const known = present(input.knownSpellIds) ? available(input.knownSpellIds, lookup, 'known spells') : previousKnown;
  const prepared = present(input.spellIds) ? available(input.spellIds, lookup, 'prepared spells') : (actor.spellIds ?? []).filter(keep);
  if (present(input.customSpellDefinitions)) {
    actor.customSpellDefinitions = definitions;
    if (actor.knownSpellIds) actor.knownSpellIds = previousKnown;
    if (actor.spellIds) actor.spellIds = actor.spellIds.filter(keep);
  }
  if (present(input.knownSpellIds)) actor.knownSpellIds = known;
  if (present(input.spellIds)) {
    actor.spellIds = prepared;
    actor.knownSpellIds = [...new Set([...(actor.knownSpellIds ?? previousKnown), ...actor.spellIds])];
    actor.manualSpells = true;
  } else if (present(input.knownSpellIds)) {
    actor.spellIds = (actor.spellIds ?? []).filter(id => actor.knownSpellIds.includes(id));
    actor.manualSpells = true;
  }
  if (input.autoSlots === true) delete actor.slotMaximums;
  else if (present(input.maxSlots)) actor.slotMaximums = slotRecord(input.maxSlots);
  if (present(input.pactMagic)) {
    const fields = input.pactMagic;
    if (fields === null) delete actor.pactOverride;
    else {
      ensure(plain(fields), 'Choose valid Pact Magic slots.');
      actor.pactOverride = { level: int(fields.level, 1, 9, 'Pact slot level'), max: int(fields.max, 0, 30, 'Pact slot maximum') };
    }
  }
  if (recalculate) refreshProgression(actor);
  if (present(input.slots)) {
    slotRecord(input.slots);
    for (const [level, count] of Object.entries(input.slots)) {
      if (actor.maxSlots[level]) actor.slots[level] = Math.min(actor.maxSlots[level], count);
    }
  }
  if (actor.pactMagic) {
    const { max } = actor.pactMagic;
    const current = input.pactCurrent ?? input.pactMagic?.current ?? actor.pactMagic.current;
    actor.pactMagic.current = Math.min(max, int(current, 0, 30, 'Pact slots remaining'));
  }
}

export function applyCharacterSheet(actor, input = {}, creating = false) {
  ensure(plain(input), 'Enter valid character sheet changes.');
  if (present(input.miniature)) {
    ensure(plain(input.miniature) && Object.entries(input.miniature).every(([key, value]) => validMiniatureField(key, value)),
      'Choose valid miniature appearance options.');
  }
  if (present(input.name)) {
    const name = fieldText(input.name, 60);
    ensure(name.length, 'Enter a character name.');
    actor.name = name;
  }
  if (present(input.color)) {
    ensure(/^#[0-9a-f]{6}$/i.test(input.color), 'Choose a valid miniature color.');
    actor.color = input.color;
  }
  if (creating || present(input.classLevels) || present(input.classId) || present(input.level) || present(input.subclassName)) {
    actor.classLevels = classLevels(input, actor);
    actor.classId = actor.classLevels[0].classId;
    actor.subclassName = actor.classLevels[0].subclassName;
    actor.level = actor.classLevels.reduce((sum, entry) => sum + entry.level, 0);
    actor.hitDie = lookups.classes.get(actor.classId).hitDie;
  }
  for (const [key, lookup] of [['ancestryId', lookups.ancestries], ['backgroundId', lookups.backgrounds]]) {
    if (present(input[key])) {
      ensure(lookup.has(input[key]), 'Choose a valid species and background.');
      actor[key] = input[key];
    }
  }
  const species = lookups.ancestries.get(actor.ancestryId);
  if (present(input.lineageId)) {
    ensure(input.lineageId === '' || species?.subspecies?.some(entry => entry.id === input.lineageId), 'Choose a lineage for this species.');
    actor.lineageId = input.lineageId;
  } else if (actor.lineageId && !species?.subspecies?.some(entry => entry.id === actor.lineageId)) delete actor.lineageId;
  if (present(input.miniature)) actor.miniature = { ...normalizeMiniature(actor.miniature, actor), ...input.miniature };
  for (const [key, limit] of Object.entries(textLimits)) {
    if (present(input[key])) actor[key] = fieldText(input[key], limit);
  }
  for (const [key, [min, max]] of Object.entries(numbers)) {
    if (present(input[key])) actor[key] = int(input[key], min, max, key);
  }
  if (!creating && present(input.abilities)) {
    ensure(plain(input.abilities), 'Enter ability scores.');
    for (const id of abilities) {
      if (present(input.abilities[id])) actor.abilities[id] = int(input.abilities[id], ...manualAbilityScoreRange, id.toUpperCase());
    }
  }
  if (present(input.originFeatId)) {
    ensure(input.originFeatId === '' || lookups.feats.get(input.originFeatId)?.type === 'origin', 'Choose a valid origin feat.');
    actor.originFeatId = input.originFeatId;
    actor.originFeatName = lookups.feats.get(input.originFeatId)?.name ?? '';
    if (actor.originFeatId !== 'magic-initiate') delete actor.originFeatSpellList;
  }
  if (present(input.originFeatSpellList)) {
    if (input.originFeatSpellList === '') delete actor.originFeatSpellList;
    else {
      ensure(actor.originFeatId === 'magic-initiate' && ['cleric', 'druid', 'wizard'].includes(input.originFeatSpellList),
        'Choose a valid Magic Initiate spell list.');
      actor.originFeatSpellList = input.originFeatSpellList;
    }
  }
  for (const [key, lookup, label, limit] of [
    ['skillIds', lookups.skills, 'skill proficiencies', 18], ['expertiseIds', lookups.skills, 'Expertise skills', 18],
    ['saveIds', lookups.abilities, 'saving throws', 6], ['trainingIds', training, 'weapon and armor training', 70],
    ['featIds', lookups.feats, 'feats', 24], ['conditions', lookups.conditions, 'conditions', 20],
    ['resistances', damageTypes, 'damage resistances', 13], ['immunities', damageTypes, 'damage immunities', 13],
    ['vulnerabilities', damageTypes, 'damage vulnerabilities', 13], ['conditionImmunities', lookups.conditions, 'condition immunities', 20],
    ['masteredWeaponIds', lookups.weapons, 'mastered weapons', 39],
    ['attunements', lookups.items, 'attuned items', 20],
  ]) {
    if (present(input[key])) actor[key] = available(input[key], lookup, label, limit);
  }
  if (present(input.masteredWeaponIds)) actor.manualMasteries = true;
  actor.skillIds = [...new Set([...(actor.skillIds ?? []), ...(actor.expertiseIds ?? [])])];
  for (const key of ['languages', 'toolProficiencies', 'otherProficiencies', 'customItems', 'customSpells', 'customFeats', 'customFeatures']) {
    if (present(input[key])) actor[key] = labels(input[key], key);
  }
  // Replace these bounded records atomically, including removed/reset entries.
  if (present(input.itemWeightOverrides)) {
    ensure(plain(input.itemWeightOverrides), 'Enter valid item weight overrides.');
    const weights = Object.entries(input.itemWeightOverrides);
    ensure(weights.length <= lookups.items.size && weights.every(([id, weight]) => lookups.items.has(id) && validItemWeight(weight)), 'Choose valid item weights from 0 to 100000 lb.');
    actor.itemWeightOverrides = Object.fromEntries(weights);
  }
  const customNames = new Set((actor.customItems ?? []).map(value => customItemKey(parseCustomItem(value).name)));
  if (present(input.customItemWeights)) {
    ensure(plain(input.customItemWeights), 'Enter valid custom item weights.');
    const weights = Object.entries(input.customItemWeights);
    ensure(weights.length <= 60 && weights.every(([name, weight]) => customNames.has(name) && validItemWeight(weight)), 'Choose valid weights for custom items from 0 to 100000 lb.');
    actor.customItemWeights = Object.fromEntries(weights);
  } else if (present(input.customItems) && actor.customItemWeights) {
    actor.customItemWeights = Object.fromEntries(Object.entries(actor.customItemWeights).filter(([name]) => customNames.has(name)));
  }
  if (input.featureOverrides === null) delete actor.featureOverrides;
  else if (present(input.featureOverrides)) actor.featureOverrides = labels(input.featureOverrides, 'class features');
  if (present(input.skillBonuses)) actor.skillBonuses = checkModifiers(input.skillBonuses, lookups.skills);
  if (present(input.saveBonuses)) actor.saveBonuses = checkModifiers(input.saveBonuses, lookups.abilities);
  if (!creating && present(input.heroicInspiration)) actor.heroicInspiration = Boolean(input.heroicInspiration);
  if (present(input.currencies)) {
    ensure(plain(input.currencies), 'Enter valid coin amounts.');
    actor.currencies = Object.fromEntries(['cp', 'sp', 'ep', 'pp'].map(id => [id, int(input.currencies[id] ?? actor.currencies?.[id] ?? 0, 0, 100000000, id.toUpperCase())]));
    actor.gold = int(input.currencies.gp ?? actor.gold ?? 0, 0, 100000000, 'Gold');
  }
  if (present(input.gold)) actor.gold = int(input.gold, 0, 100000000, 'Gold');
  if (present(input.resources)) {
    ensure(Array.isArray(input.resources) && input.resources.length <= 20, 'Enter up to 20 resource counters.');
    actor.resources = input.resources.map(resource => {
      ensure(plain(resource), 'Enter a named resource counter.');
      const name = fieldText(resource.name, 80);
      ensure(name, 'Enter a name for each resource.');
      const max = int(resource.max, 0, 1000, 'Maximum uses');
      const recovery = resource.shortRestRecovery ?? 'manual';
      ensure(['manual', 'all', 'one'].includes(recovery), 'Choose a valid short-rest recovery rule.');
      return { name, max, current: int(resource.current, 0, max, 'Remaining uses'),
        ...(recovery === 'manual' ? {} : { shortRestRecovery: recovery }) };
    });
  }
  if (present(input.overrides)) {
    ensure(plain(input.overrides), 'Enter valid combat overrides.');
    actor.sheetOverrides ??= {};
    for (const [key, [min, max]] of Object.entries(derived)) {
      if (!present(input.overrides[key])) continue;
      const value = input.overrides[key];
      if (value === null) delete actor.sheetOverrides[key];
      else actor.sheetOverrides[key] = int(value, min, max, key);
    }
    if (present(input.overrides.spellAbility)) {
      const ability = input.overrides.spellAbility;
      if (ability === null) delete actor.sheetOverrides.spellAbility;
      else {
        ensure(abilities.includes(ability), 'Choose a spellcasting ability.');
        actor.sheetOverrides.spellAbility = ability;
      }
    }
  }
  applyEquipment(actor, input);
  applyCasting(actor, input, creating || Object.keys(input).some(key => progressionFields.has(key)));
  if (present(input.maxHp)) actor.maxHp = int(input.maxHp, 1, 2000, 'Maximum hit points');
  else if (creating) actor.maxHp = startingMaximum(actor, input.startingHpRolls);
  if (creating) actor.hp = present(input.hp) ? int(input.hp, 0, actor.maxHp, 'Current hit points') : actor.maxHp;
  const hp = actor.exhaustion === 6 ? 0
    : present(input.hp) ? int(input.hp, 0, actor.maxHp, 'Current hit points') : Math.min(actor.hp, actor.maxHp);
  let deathSaves;
  if (actor.exhaustion === 6) deathSaves = { successes: 0, failures: 0, dead: true, stable: false };
  else if (input.deathSaves && hp === 0) {
    const successes = int(input.deathSaves.successes ?? 0, 0, 3, 'Death save successes');
    const failures = int(input.deathSaves.failures ?? 0, 0, 3, 'Death save failures');
    const dead = Boolean(input.deathSaves.dead) || failures === 3;
    deathSaves = { successes, failures, dead, stable: !dead && (Boolean(input.deathSaves.stable) || successes === 3) };
  }
  reconcileHitDice(actor, catalog.classes);
  return { hp, deathSaves };
}

export function createBuiltCharacter(input) {
  if (input.abilityMethod === 'standard' || input.abilityMethod === 'point-buy') {
    ensure(plain(input.abilities), 'Assign all six ability scores.');
    const scores = abilities.map(id => input.abilities[id]);
    if (input.abilityMethod === 'standard') {
      ensure(scores.every(score => standardArray.includes(score)) && new Set(scores).size === 6, 'Assign each standard array score once.');
    } else {
      ensure(scores.every(score => Number.isInteger(score) && score >= 8 && score <= 15)
        && scores.reduce((total, score) => total + pointCosts[score - 8], 0) <= 27, 'Use at most 27 points, with scores from 8 to 15.');
    }
  }
  const actor = makeCharacter({ ...input, classId: input.classLevels?.[0]?.classId ?? input.classId });
  const { hp, deathSaves } = applyCharacterSheet(actor, input, true);
  actor.hp = hp;
  if (hp === 0) actor.deathSaves = deathSaves ?? { successes: 0, failures: 0, stable: false, dead: false };
  return actor;
}
