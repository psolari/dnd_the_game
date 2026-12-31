import { manualAbilityScoreRange, startingAbilityScore } from '../public/ability-rolls.mjs';
import { phbBackgrounds } from './backgrounds.mjs';
import { spellObscurement } from '../public/spell-area.mjs';
import spellReference from './spell-reference.json' with { type: 'json' };
import { consumeSpellMaterials, prepareSpellMaterials } from './spell-materials.mjs';
import { customSpellFor } from '../public/custom-spells.mjs';
import { itemWeight, customInventoryWeight } from '../public/inventory-weight.mjs';
import { featCatalog } from './feat-catalog.mjs';
import { gameplayDie } from './gameplay-dice.mjs';
import { COVER_BONUSES } from '../public/cover.mjs';
import { classProgressionFeatures, recoverClassFeatures, rageActive, rageAllowed, rageDamage, hasBardicInspiration, addBardicDie } from '../public/class-features.mjs';
import { randomInt } from 'node:crypto';
import srd from './srd-data.json' with { type: 'json' };
import { homebrewCreatures } from './homebrew-creatures.mjs';
import { parseDice } from '../public/dice-notation.mjs';
import { sizeCategory, speciesSizes } from '../public/creature-size.mjs';

export const standardArray = [15, 14, 13, 12, 10, 8];
export const experience = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
];

const kits = {
  barbarian: { priority: 'str con dex wis cha int', weapon: 'greataxe', skills: 'athletics survival' },
  bard: { priority: 'cha dex con wis int str', weapon: 'dagger', armor: 'leather-armor', skills: 'performance persuasion deception' },
  cleric: { priority: 'wis con str dex cha int', weapon: 'mace', armor: 'scale-mail', shield: 'shield', skills: 'insight religion' },
  druid: { priority: 'wis con dex int cha str', weapon: 'quarterstaff', armor: 'leather-armor', shield: 'shield', skills: 'nature perception' },
  fighter: { priority: 'str con dex wis cha int', weapon: 'longsword', armor: 'chain-mail', shield: 'shield', skills: 'athletics perception' },
  monk: { priority: 'dex wis con str int cha', weapon: 'quarterstaff', skills: 'acrobatics insight' },
  paladin: { priority: 'str cha con wis dex int', weapon: 'longsword', armor: 'chain-mail', shield: 'shield', skills: 'athletics persuasion' },
  ranger: { priority: 'dex wis con str int cha', weapon: 'longbow', armor: 'leather-armor', skills: 'perception stealth survival' },
  rogue: { priority: 'dex con cha int wis str', weapon: 'rapier', armor: 'leather-armor', skills: 'acrobatics perception sleight-of-hand stealth' },
  sorcerer: { priority: 'cha dex con wis int str', weapon: 'dagger', skills: 'arcana deception' },
  warlock: { priority: 'cha dex con wis int str', weapon: 'light-crossbow', armor: 'leather-armor', skills: 'arcana deception' },
  wizard: { priority: 'int dex con wis cha str', weapon: 'quarterstaff', skills: 'arcana investigation', gear: 'spellbook component-pouch' },
};

const feats = featCatalog(srd.feats);
const backgrounds = [
  ...phbBackgrounds.map(entry => ({ ...entry, feat: feats.find(feat => feat.id === entry.featId)?.name ?? '' })), {
  id: 'custom', name: 'Custom background', abilityOptions: srd.abilities.map(ability => ability.id),
  skills: [], tools: [], feat: '', featId: '',
}];

const classSkillOptions = {
  barbarian: 'animal-handling athletics intimidation nature perception survival',
  cleric: 'history insight medicine persuasion religion',
  druid: 'arcana animal-handling insight medicine nature perception religion survival',
  fighter: 'acrobatics animal-handling athletics history insight intimidation perception persuasion survival',
  monk: 'acrobatics athletics history insight religion stealth',
  paladin: 'athletics insight intimidation medicine persuasion religion',
  ranger: 'animal-handling athletics insight investigation nature perception stealth survival',
  rogue: 'acrobatics athletics deception insight intimidation investigation perception persuasion sleight-of-hand stealth',
  sorcerer: 'arcana deception insight intimidation persuasion religion',
  warlock: 'arcana deception history intimidation investigation nature religion',
  wizard: 'arcana history insight investigation medicine nature religion',
};

const unarmed = {
  id: 'unarmed-strike', name: 'Unarmed Strike', category: 'weapon',
  group: 'simple', mode: 'melee', range: 5, damage: '1', damageType: 'bludgeoning', properties: [],
};
const weaponAliases = {
  'crossbow-light': 'light-crossbow',
  'crossbow-hand': 'hand-crossbow',
  'crossbow-heavy': 'heavy-crossbow',
};
const armorAliases = {
  leather: 'leather-armor',
  'studded-leather': 'studded-leather-armor',
  chain: 'chain-mail',
  scale: 'scale-mail',
};
const ancestryAliases = { 'high-elf': 'elf', 'hill-dwarf': 'dwarf', 'lightfoot-halfling': 'halfling' };
const monsterAliases = { goblin: 'goblin-warrior' };
const weapons = [unarmed, ...srd.weapons];
const armor = [{ id: 'unarmored', name: 'Unarmored', baseAc: 10, usesDex: true, group: 'none' }, ...srd.armor];
const healingPotions = {
  'potion-of-healing': { name: 'Potion of Healing', rarity: 'Common', healing: '2d4 + 2' },
  'potion-of-greater-healing': { name: 'Potion of Greater Healing', rarity: 'Uncommon', healing: '4d4 + 4' },
  'potion-of-superior-healing': { name: 'Potion of Superior Healing', rarity: 'Rare', healing: '8d4 + 8' },
  'potion-of-supreme-healing': { name: 'Potion of Supreme Healing', rarity: 'Very Rare', healing: '10d4 + 20' },
};
const book = srd.items.find(item => item.id === 'book');
const items = [
  ...['prayers', 'history', 'philosophy'].map(subject => ({ ...book, id: `book-${subject}`, name: `Book (${subject})` })),
  ...srd.items.filter(item => !['potion-of-healing', 'potions-of-healing'].includes(item.id)).map(item =>
    ['arrows', 'bolts'].includes(item.id) ? { ...item, name: `${item.name} (20)` } : item),
  { id: 'ale', name: 'Mug of ale', category: 'food', weight: 1, description: 'A tankard of tavern ale.' },
  ...weapons.filter(item => item !== unarmed),
  ...srd.armor,
  ...Object.entries(healingPotions).map(([id, potion]) => ({ id, category: 'potion', magic: true, ...potion })),
];

const specialSpellRules = {
  'enlarge-reduce': { target: 'any', type: 'resize', save: 'con' },
  'dimension-door': { type: 'manual', target: 'any', damage: undefined },
  'chain-lightning': { type: 'manual', damage: undefined },
  'fire-storm': { type: 'manual', damage: undefined },
  'ice-knife': { type: 'manual', damage: undefined },
  'lightning-bolt': { type: 'area-save', area: { type: 'line', size: 100, width: 5, direction: true }, save: 'dex', damageDice: 8, die: 6, damageType: 'lightning' },
  'mind-blank': { target: 'ally' },
  'befuddlement': { note: 'A failed save also applies this spell’s ongoing effect. The DM adjudicates its duration and restrictions.' },
  'sacred-flame': { ignoresPartialCover: true },
  'ray-of-sickness': { note: 'On a hit, the target is poisoned until the end of your next turn.' },
  'fireball': { type: 'area-save', target: 'any', area: { type: 'sphere', size: 20 }, save: 'dex', damageDice: 8, die: 6 },
  'shatter': { type: 'area-save', target: 'any', area: { type: 'sphere', size: 10 }, save: 'con', damageDice: 3, die: 8, damageType: 'thunder' },
  'acid-splash': { type: 'area-save', area: { type: 'sphere', size: 5 }, save: 'dex', saveSuccess: 'none', damageDice: 1, die: 6, damageType: 'acid' },
  'burning-hands': { type: 'area-save', area: { type: 'cone', size: 15, direction: true }, save: 'dex', damageDice: 3, die: 6, damageType: 'fire' },
  'cone-of-cold': { type: 'area-save', area: { type: 'cone', size: 60, direction: true }, save: 'con', damageDice: 8, die: 8, damageType: 'cold' },
  'thunderwave': { type: 'area-save', area: { type: 'cube', size: 15, direction: true }, save: 'con', damageDice: 2, die: 8, damageType: 'thunder', push: 10 },
  grease: { type: 'persistent-area', area: { type: 'square', size: 10 }, target: 'any', save: 'dex', durationRounds: 10 },
  'wall-of-fire': { type: 'persistent-area', area: { type: 'wall', size: 60 }, durationRounds: 10, save: 'dex' },
  'spirit-guardians': { type: 'persistent-area', area: { type: 'emanation', size: 15 }, durationRounds: 100, save: 'wis' },
  web: { type: 'persistent-area', area: { type: 'web', size: 20 }, target: 'any', save: 'dex', durationRounds: 600 },
  ...Object.fromEntries(['darkness', 'fog-cloud'].map(id => {
    const spell = spellObscurement(id);
    return [id, { type: 'persistent-area', area: { type: 'sphere', size: spell.baseRadius }, durationRounds: spell.duration }];
  })),
  'dispel-magic': { type: 'dispel-area', area: { type: 'point', size: 0 }, target: 'any' },
  'finger-of-death': { note: 'The DM resolves any creature raised by this spell.' },
  'false-life': { type: 'temporary-hp', target: 'self' },
  harm: { note: 'Reduce the target’s maximum hit points by the damage dealt. The DM tracks the reduction.' },
  'hellish-rebuke': { note: 'Cast as a reaction after taking damage from the target.' },
};

export const catalog = {
  abilities: srd.abilities,
  skills: srd.skills,
  classes: srd.classes.map(entry => {
    const kit = kits[entry.id];
    const weapon = weaponAliases[kit.weapon] ?? kit.weapon;
    return {
      ...entry,
      levels: srd.progression[entry.id],
      skillOptions: classSkillOptions[entry.id]?.split(' ') ?? srd.skills.map(skill => skill.id),
      recommended: {
        abilities: kit.priority.split(' '), skills: kit.skills.split(' '),
        inventory: [weapon, kit.armor, kit.shield, ...(kit.gear?.split(' ') ?? []), 'explorers-pack', 'potion-of-healing'].filter(Boolean),
        weaponId: weapon, armorId: kit.armor ?? 'unarmored', shieldId: kit.shield ?? null,
      },
    };
  }),
  ancestries: srd.ancestries,
  backgrounds,
  masteries: srd.masteries,
  conditions: srd.conditions,
  feats,
  weapons,
  armor,
  items: items.sort((left, right) => left.name.localeCompare(right.name)),
  monsters: [...srd.monsters, ...homebrewCreatures],
  spells: srd.spells.map(spell => ({ ...spell, reference: spellReference[spell.id], ...specialSpellRules[spell.id] })),
};

const byId = Object.fromEntries(Object.entries(catalog).map(([key, entries]) => [
  key, new Map(entries.map(entry => [entry.id, entry])),
]));

const sign = value => value < 0 ? `−${Math.abs(value)}` : `+${value}`;
export const abilityModifier = score => Math.floor(((Number.isFinite(score) ? score : 10) - 10) / 2);
const modifierFor = (actor, ability) => abilityModifier(actor?.abilities?.[ability]);

export function rollDice(notation, { critical = false, label, roller } = {}) {
  return gameplayDie(roller, label ?? 'Dice roll', ['dice', notation, critical, label ?? null], () => rawDice(notation, { critical, label }));
}

function rawDice(notation, { critical, label }) {
  const { dice, modifier } = parseDice(notation, { critical });
  const rolls = [];
  const diceGroups = [];
  for (const { count, sides, sign } of dice) {
    const faces = Array.from({ length: count }, () => randomInt(1, sides + 1));
    rolls.push(...faces.map(face => sign * face));
    const group = { sides, faces };
    if (label) group.label = label;
    if (sign < 0) group.sign = -1;
    diceGroups.push(group);
  }

  if (modifier && diceGroups.length) diceGroups[0].modifier = modifier;
  return { total: rolls.reduce((total, roll) => total + roll, modifier), rolls, modifier, diceGroups };
}

function advantageValue(value) {
  if (value === 1 || value === true || value === 'advantage') return 1;
  if (value === -1 || value === 'disadvantage') return -1;
  return 0;
}

function d20(modifier, advantage = 'normal', actor, label) {
  modifier -= 2 * (actor?.exhaustion ?? 0);
  const keeps = advantageValue(advantage);
  return gameplayDie(actor, label ?? 'Ability check', ['d20', modifier, keeps, actor?.ancestryId ?? null, label ?? null], () => {
  const rolls = [randomInt(1, 21)];
  if (keeps !== 0) rolls.push(randomInt(1, 21));
  const faces = rolls.slice();
  const unluckyDie = actor?.ancestryId === 'halfling' ? rolls.indexOf(1) : -1;
  if (unluckyDie >= 0) {
    rolls[unluckyDie] = randomInt(1, 21);
    faces.push(rolls[unluckyDie]);
  }
  const natural = keeps < 0 ? Math.min(...rolls) : Math.max(...rolls);
  const keptRoll = rolls.indexOf(natural);
  const kept = keptRoll === unluckyDie ? faces.length - 1 : keptRoll;
  const diceGroups = [{ sides: 20, faces, kept, modifier, label }];
  return { total: natural + modifier, rolls, modifier, natural, diceGroups, inspirationMode: keeps };
  });
}

export function initiativeRoll(actor) {
  const alert = actor.originFeatId === 'alert' || actor.featIds?.includes('alert') ? actor.proficiency : 0;
  const modifier = actor.sheetOverrides?.initiative ?? modifierFor(actor, 'dex') + alert;
  const advantage = actor.stealth || actor.conditions?.includes('invisible') ? 'advantage' : 'normal';
  return d20(modifier, advantage, actor, 'Initiative');
}

export function initiative(actor) {
  return initiativeRoll(actor).total;
}

export function deathSaveRoll(actor) {
  const roll = d20(0, 'normal', actor, 'Death save');
  return [1,20].includes(roll.natural) ? roll : bardicTest(actor, roll, 10, 'Death save');
}

export function bardicTest(actor, roll, dc, label) {
  if (!Number.isFinite(dc) || roll.total >= dc || !hasBardicInspiration(actor)) return roll;
  const grant = actor.bardicInspiration;
  const bonus = gameplayDie(actor, 'Bardic Inspiration · ' + label, ['bardic', grant.id, grant.sides, roll.total], () => ({ total: 0, rolls: [], modifier: 0, diceGroups: [] }));
  if (!bonus.total) return roll;
  delete actor.bardicInspiration;
  return addBardicDie(roll, bonus.total, grant.sides);
}

function ownsArmorProficiency(actor, equipped) {
  const classData = byId.classes.get(actor.classId);
  const proficiency = actor.trainingIds ?? classData?.proficiencies ?? [];
  if (!equipped || equipped.group === 'none' || !classData) return true;
  if (equipped.group === 'shield') return proficiency.includes('shields');
  return proficiency.includes('all-armor') || proficiency.includes(`${equipped.group}-armor`);
}

function impairedByArmor(actor) {
  return [actor.armorId, actor.shieldId].some(id => !ownsArmorProficiency(actor, byId.armor.get(id)));
}

export function heavyArmor(actor) { return byId.armor.get(actor.armorId)?.group === 'heavy'; }
export function isRaging(actor) { return rageActive(actor, heavyArmor(actor)); }
export function canRage(actor) { return rageAllowed(actor, heavyArmor(actor)); }

function checkModifier(actor, id, skill, save) {
  const explicit = save ? actor.saveBonuses?.[id] : actor.skillBonuses?.[skill];
  if (Number.isFinite(explicit)) return explicit;
  const trained = save ? actor.saveIds?.includes(id) : actor.skillIds?.includes(skill);
  const expert = !save && actor.expertiseIds?.includes(skill);
  const bonus = expert ? actor.proficiency * 2 : trained ? actor.proficiency : 0;
  return modifierFor(actor, id) + (bonus || 0);
}

export function passivePerception(actor, dim) {
  return 10 + checkModifier(actor, 'wis', 'perception', false) - (dim ? 5 : 0);
}

export function abilityCheck(actor, { ability, skill, save = false, advantage = 'normal', dc } = {}, { cover, disadvantage } = {}) {
  const relevantSkill = byId.skills.get(skill);
  const id = String(relevantSkill?.ability ?? ability ?? 'str').toLowerCase();
  if ((skill && !relevantSkill) || !byId.abilities.has(id)) throw new Error('Choose a valid ability or skill.');

  const impediment = (skill === 'stealth' && byId.armor.get(actor.armorId)?.stealthDisadvantage)
    || (['str', 'dex'].includes(id) && impairedByArmor(actor));
  const positive = advantageValue(advantage) > 0 || (id === 'str' && (isRaging(actor) || actor.sizeSpell?.mode === 'enlarge'));
  const negative = Boolean(disadvantage || impediment) || advantageValue(advantage) < 0
    || (id === 'str' && actor.sizeSpell?.mode === 'reduce');
  const adjusted = Number(positive) - Number(negative);
  const label = save ? `${id.toUpperCase()} save` : relevantSkill?.name ?? `${id.toUpperCase()} check`;
  const base = checkModifier(actor, id, skill, save);
  const coverBonus = save && id === 'dex' ? (COVER_BONUSES[cover] ?? 0) : 0;
  return bardicTest(actor, d20(base + coverBonus, adjusted, actor, label), dc, label);
}

function cleanName(name, fallback) {
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : fallback;
}

function lineageFor(id) {
  return byId.ancestries.get(ancestryAliases[id] ?? id) ?? byId.ancestries.get('human');
}

export function canonicalSize(actor) {
  const species = lineageFor(actor.ancestryId);
  if (!actor.monsterId) return speciesSizes(species.size).at(-1);
  const monster = byId.monsters.get(monsterAliases[actor.monsterId] ?? actor.monsterId);
  return sizeCategory(monster?.size) ?? 'Medium';
}

export function carryingLoad(actor) {
  const size = String(actor.size || lineageFor(actor.ancestryId).size).toLowerCase();
  const multiplier = { tiny: .5, large: 2, huge: 4, gargantuan: 8 }[size] ?? 1;
  const build = actor.ancestryId === 'goliath' ? 2 * multiplier : multiplier;
  const capacity = (actor.abilities?.str ?? 10) * 15 * build;
  const inventory = (actor.inventory ?? []).reduce((sum, id) => sum + itemWeight(actor, id, byId.weapons.get(id)?.weight
    ?? byId.armor.get(id)?.weight ?? byId.items.get(id)?.weight ?? 0), 0) + customInventoryWeight(actor);
  const coins = (actor.gold ?? 0) + Object.values(actor.currencies ?? {}).reduce((sum, value) => sum + value, 0);
  const weight = inventory + coins / 50;
  return { weight, capacity, overloaded: weight > capacity + 1e-8 };
}

function recalculateGear(actor) {
  const worn = byId.armor.get(actor.armorId) ?? byId.armor.get('unarmored');
  const shield = byId.armor.get(actor.shieldId);
  const dex = modifierFor(actor, 'dex');
  actor.ac = worn.baseAc + (worn.usesDex ? Math.min(dex, worn.maxDex ?? dex) : 0) + (shield?.baseAc ?? 0);
  if (worn.group === 'none') {
    if (actor.classId === 'barbarian') actor.ac += modifierFor(actor, 'con');
    if (actor.classId === 'monk' && !shield) actor.ac += modifierFor(actor, 'wis');
  }
  const ancestry = lineageFor(actor.ancestryId);
  const burden = worn.strength > actor.abilities.str ? 10 : 0;
  const monkSpeeds = [[2, 10], [6, 15], [10, 20], [14, 25], [18, 30]];
  const classLevel = id => actor.classLevels?.find(entry => entry.classId === id)?.level ?? (actor.classId === id ? actor.level : 0);
  const lightweight = worn.group === 'none' && !shield ? monkSpeeds.findLast(([level]) => level <= classLevel('monk'))?.[1] ?? 0 : 0;
  const fastMovement = classLevel('barbarian') >= 5 && worn.group !== 'heavy' ? 10 : 0;
  const woodElfSpeed = actor.lineageId === 'elven-lineage-wood-elf' ? 5 : 0;
  if (worn.group !== 'none' && actor.featIds?.includes('defense')) actor.ac += 1;
  actor.ac = actor.sheetOverrides?.ac ?? actor.ac;
  const speed = actor.sheetOverrides?.speed ?? Math.max(5, ancestry.speed + woodElfSpeed + lightweight + fastMovement - burden);
  actor.speed = Math.max(0, speed - 5 * (actor.exhaustion ?? 0));
}

const fullCasters = new Set(['bard', 'cleric', 'druid', 'sorcerer', 'wizard']);
const halfCasters = new Set(['paladin', 'ranger']);

export function migratePactMagic(actor) {
  if (actor.classId !== 'warlock' || actor.classLevels || actor.pactMagic || actor.slotMaximums) return;
  const [level, max] = Object.entries(actor.maxSlots ?? {})[0] ?? [];
  if (!max) return;
  actor.pactMagic = { level: Number(level), max, current: actor.slots?.[level] ?? 0 };
  actor.maxSlots = {};
  actor.slots = {};
}

export function refreshProgression(actor) {
  const classes = actor.classLevels?.length ? actor.classLevels : [{ classId: actor.classId, level: actor.level }];
  const primary = classes[0];
  const progression = srd.progression[actor.classId]?.slice(0, primary.level) ?? [];
  const levelData = progression.at(-1);
  const previous = actor.maxSlots ?? {};
  const current = actor.slots ?? {};
  const overrides = actor.sheetOverrides ?? {};
  actor.proficiency = overrides.proficiency ?? 2 + Math.floor((actor.level - 1) / 4);
  const extraAttacks = classes.map(({ classId, level }) => {
    const extra = srd.progression[classId]?.[level - 1]?.extraAttacks;
    if (Number.isInteger(extra)) return extra;
    if (classId === 'fighter' && level >= 11) return level >= 20 ? 3 : 2;
    return Number(['barbarian', 'fighter', 'monk', 'paladin', 'ranger'].includes(classId) && level >= 5);
  });
  actor.attacksPerAction = overrides.attacksPerAction ?? 1 + Math.max(0, ...extraAttacks);
  const masteryClasses = ['barbarian', 'fighter', 'paladin', 'ranger', 'rogue'];
  const masteryLimit = levelData?.masteriesKnown ?? (masteryClasses.includes(actor.classId) ? 2 : 0);
  const startingWeapon = kits[actor.classId]?.weapon;
  const weaponPriorities = [startingWeapon, 'dagger', 'quarterstaff', 'longsword', 'shortbow', 'greataxe'];
  if (!actor.manualMasteries) {
    actor.masteredWeaponIds = [...new Set(weaponPriorities)].filter(id => {
      const weapon = byId.weapons.get(id);
      return weapon && weaponProficiency(actor, weapon);
    }).slice(0, masteryLimit);
  }
  actor.featureNames = classProgressionFeatures(classes, id => byId.classes.get(id));

  const ordinary = classes.filter(entry => entry.classId !== 'warlock' && byId.classes.get(entry.classId)?.spellAbility);
  const spellLevel = ordinary.reduce((sum, entry) =>
    sum + (fullCasters.has(entry.classId) ? entry.level : halfCasters.has(entry.classId) ? Math.ceil(entry.level / 2) : 0), 0);
  const warlock = classes.find(entry => entry.classId === 'warlock');
  const pact = warlock ? srd.progression.warlock?.[warlock.level - 1]?.slots ?? {} : {};
  let slotMax = actor.classId === 'warlock' ? {} : levelData?.slots ?? {};
  if (classes.length > 1) {
    slotMax = ordinary.length > 1 ? srd.progression.wizard?.[spellLevel - 1]?.slots ?? {}
      : ordinary.length === 1 ? srd.progression[ordinary[0].classId]?.[ordinary[0].level - 1]?.slots ?? {} : {};
  }
  const [pactLevel, pactMax] = Object.entries(pact)[0] ?? [];
  const pactLimits = actor.pactOverride ?? (pactMax ? { level: Number(pactLevel), max: pactMax } : null);
  if (pactLimits) {
    const spent = Math.max(0, (actor.pactMagic?.max ?? 0) - (actor.pactMagic?.current ?? 0));
    actor.pactMagic = { ...pactLimits, current: Math.max(0, pactLimits.max - spent) };
  } else delete actor.pactMagic;
  actor.maxSlots = { ...(actor.slotMaximums ?? slotMax) };
  actor.slots = Object.fromEntries(Object.entries(actor.maxSlots).map(([level, amount]) => {
    const expended = Math.max(0, (previous[level] ?? 0) - (current[level] ?? 0));
    return [level, Math.max(0, amount - expended)];
  }));

  const casterClass = classes.find(entry => byId.classes.get(entry.classId)?.spellAbility);
  const caster = overrides.spellAbility ?? byId.classes.get(casterClass?.classId)?.spellAbility;
  if (!actor.manualSpells) {
    actor.spellIds = catalog.spells.filter(spell => classes.some(({ classId, level }) => {
      const cap = Math.max(0, ...Object.keys(srd.progression[classId]?.[level - 1]?.slots ?? {}).map(Number));
      return byId.classes.get(classId)?.spellAbility && spell.classes.includes(classId) && spell.level <= cap;
    })).map(spell => spell.id);
  }
  actor.spellAbility = caster ?? null;
  actor.spellAttack = overrides.spellAttack ?? (caster ? actor.proficiency + modifierFor(actor, caster) : null);
  actor.spellSaveDc = overrides.spellSaveDc ?? (caster ? 8 + actor.spellAttack : null);

  actor.nextLevelXp = experience[actor.level] ?? null;
  recalculateGear(actor);
}

function backgroundBonuses(input, options, rankedAbilities) {
  if (input === undefined || input === null) {
    const ranked = rankedAbilities.filter(id => options.includes(id));
    return { [ranked[0]]: 2, [ranked[1]]: 1 };
  }
  if (typeof input !== 'object' || Array.isArray(input)) throw new Error('Choose three +1 bonuses or a +2 and a +1.');
  const entries = Object.entries(input).filter(([, bonus]) => bonus !== 0);
  const arrangement = entries.map(([, bonus]) => bonus).sort().join(',');
  if (!['1,1,1', '1,2'].includes(arrangement) || entries.some(([id, bonus]) => !options.includes(id) || !Number.isInteger(bonus))) {
    throw new Error('Apply +1 to all three background abilities, or +2 to one and +1 to another.');
  }
  return Object.fromEntries(entries);
}

export function makeCharacter(input = {}) {
  const classData = byId.classes.get(input.classId) ?? byId.classes.get('fighter');
  const ancestry = lineageFor(input.ancestryId);
  const background = byId.backgrounds.get(input.backgroundId) ?? backgrounds[0];
  const kit = kits[classData.id];
  const rankedAbilities = kit.priority.split(' ');
  const bonuses = backgroundBonuses(input.abilityBonuses, background.abilityOptions, rankedAbilities);
  const [minimum, maximum] = input.abilityMethod === 'manual' ? manualAbilityScoreRange : [3, 18];
  const scores = Object.fromEntries(rankedAbilities.map((id, index) => {
    const score = input.abilities?.[id];
    if (score !== undefined && (!Number.isInteger(score) || score < minimum || score > maximum)) {
      throw new Error(`Starting ability scores must be whole numbers from ${minimum} to ${maximum}.`);
    }
    return [id, startingAbilityScore(score ?? standardArray[index], bonuses[id] ?? 0, input.abilityMethod)];
  }));
  const hp = Math.max(1, classData.hitDie + abilityModifier(scores.con)) + (ancestry.id === 'dwarf' ? 1 : 0);
  const weapon = weaponAliases[kit.weapon] ?? kit.weapon;
  const inventory = [
    weapon, kit.armor, kit.shield, ...(kit.gear?.split(' ') ?? []), 'explorers-pack', 'potion-of-healing',
  ].filter(Boolean);
  const classSkills = kit.skills.split(' ');
  const skills = [...new Set([...classSkills, ...background.skills])];
  const skillCount = classSkills.length + background.skills.length + (ancestry.id === 'human' ? 1 : 0);
  for (const skill of catalog.skills) {
    if (skills.length >= skillCount) break;
    if (!skills.includes(skill.id)) skills.push(skill.id);
  }
  const actor = {
    name: cleanName(input.name, classData.name),
    classId: classData.id, ancestryId: ancestry.id, backgroundId: background.id,
    size: speciesSizes(ancestry.size).includes(input.size) ? input.size : speciesSizes(ancestry.size).at(-1),
    abilities: scores, abilityBonuses: bonuses, hp, maxHp: hp, hitDie: classData.hitDie,
    originFeatId: background.featId, originFeatName: background.feat, heroicInspiration: false,
    ...(background.spellList ? { originFeatSpellList: background.spellList } : {}),
    resistances: ancestry.id === 'dwarf' ? ['poison'] : [],
    ac: 10, speed: ancestry.speed, level: 1, xp: 0, proficiency: 2,
    inventory, weaponId: weapon, armorId: kit.armor ?? 'unarmored', shieldId: kit.shield ?? null,
    skillIds: skills, saveIds: classData.savingThrows.slice(),
    spellIds: [], slots: {}, maxSlots: {}, conditions: [],
  };
  refreshProgression(actor);
  return actor;
}

export function makeMonster(monsterId, name) {
  const monster = byId.monsters.get(monsterAliases[monsterId] ?? monsterId);
  if (!monster) throw new Error('Choose a creature from the bestiary.');
  return {
    name: cleanName(name, monster.name),
    monsterId: monster.id, creatureType: monster.creatureType, challenge: monster.challenge, size: sizeCategory(monster.size) ?? 'Medium',
    abilities: { ...monster.abilities }, hp: monster.hp, maxHp: monster.hp, hitDice: monster.hitDice,
    ac: monster.ac, speed: monster.speed, swimSpeed: monster.speeds?.swim ?? 0, flySpeed: monster.speeds?.fly ?? 0, xp: monster.xp, xpReward: monster.xp, proficiency: monster.proficiency,
    senses: monster.senses,
    resistances: monster.resistances?.slice() ?? [], immunities: monster.immunities?.slice() ?? [],
    vulnerabilities: monster.vulnerabilities?.slice() ?? [], conditionImmunities: monster.conditionImmunities?.slice() ?? [],
    inventory: [], weaponId: unarmed.id, armorId: null, shieldId: null, spellIds: [], slots: {}, maxSlots: {},
    level: 1, attacks: structuredClone(monster.attacks), attackId: monster.attacks[0]?.id ?? null,
    skillBonuses: { ...monster.skillBonuses }, saveBonuses: { ...monster.saveBonuses },
    featureNames: [...(monster.traits ?? []), ...(monster.specialActions ?? [])],
    conditions: [], attacksPerAction: monster.attacksPerAction ?? 1,
  };
}

export function swimmingSpeed(actor) {
  return actor.sheetOverrides?.swimSpeed ?? actor.swimSpeed ?? actor.speeds?.swim ?? byId.monsters.get(actor.monsterId)?.speeds?.swim ?? 0;
}

export function awardXp(actor, amount) {
  if (!byId.classes.has(actor.classId)) throw new Error('Experience can only be awarded to a character.');
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 1000000000) throw new Error('Enter a nonnegative whole amount of experience.');
  const fromLevel = actor.level;
  actor.xp = Math.min(Number.MAX_SAFE_INTEGER, actor.xp + amount);
  actor.level = Math.max(fromLevel, experience.findLastIndex(threshold => actor.xp >= threshold) + 1);
  if (actor.classLevels?.length && actor.level > fromLevel) actor.classLevels[0].level += actor.level - fromLevel;
  if (actor.level > fromLevel) {
    const hpPerLevel = Math.max(1, Math.floor(actor.hitDie / 2) + 1 + modifierFor(actor, 'con'))
      + (actor.ancestryId === 'dwarf' ? 1 : 0);
    const increase = (actor.level - fromLevel) * hpPerLevel;
    actor.maxHp += increase;
    if (actor.hp > 0) actor.hp += increase;
    if (actor.hitDiceUsed !== undefined) actor.hitDiceUsed = Math.min(actor.hitDiceUsed, actor.level);
    refreshProgression(actor);
  }
  return { fromLevel, level: actor.level, xp: actor.xp };
}

export function longRest(actor) {
  recoverClassFeatures(actor, true);
  delete actor.rage;
  delete actor.bardicInspiration;
  actor.hp = actor.maxHp;
  actor.slots = { ...actor.maxSlots };
  if (actor.pactMagic) actor.pactMagic.current = actor.pactMagic.max;
  actor.hitDiceUsed = 0;
  delete actor.hitDiceSpentBySize;
  for (const resource of actor.resources ?? []) {
    if (['all', 'one'].includes(resource.shortRestRecovery)) resource.current = resource.max;
  }
  if (actor.exhaustion > 0) {
    actor.exhaustion -= 1;
    if (byId.classes.has(actor.classId)) recalculateGear(actor);
  }
  if (actor.ancestryId === 'human') actor.heroicInspiration = true;
  return actor;
}

export function equip(actor, itemId, remove = false) {
  const canonical = weaponAliases[itemId] ?? armorAliases[itemId] ?? itemId;
  const item = byId.weapons.get(canonical) ?? byId.armor.get(canonical);
  if (!item) throw new Error('Select a weapon, armor, or shield.');
  if (canonical !== unarmed.id && canonical !== 'unarmored' && !actor.inventory.includes(canonical)) {
    throw new Error(`${actor.name} does not carry ${item.name}.`);
  }

  const slot = item.category === 'weapon' ? 'weaponId' : item.group === 'shield' ? 'shieldId' : 'armorId';
  if (remove) {
    if (actor[slot] !== canonical) throw new Error(`${item.name} is already unequipped.`);
    actor[slot] = { weaponId: unarmed.id, armorId: 'unarmored', shieldId: null }[slot];
  } else if (slot === 'weaponId') {
    actor.weaponId = canonical;
    if (item.properties.includes('two-handed')) actor.shieldId = null;
  } else if (slot === 'shieldId') {
    const current = byId.weapons.get(actor.weaponId);
    if (current?.properties.includes('two-handed')) throw new Error('Equip a one-handed weapon before raising a shield.');
    actor.shieldId = canonical;
  } else {
    actor.armorId = canonical;
  }
  if (actor.classId) recalculateGear(actor);
  return item;
}

export function useItem(actor, itemId, target = actor) {
  const index = actor.inventory.indexOf(itemId);
  if (index === -1) throw new Error('That item is not in your inventory.');
  const healingDie = healingPotions[itemId]?.healing;
  if (!healingDie) throw new Error('Ask the DM to adjudicate using this item.');
  const roll = rollDice(healingDie, { label: 'Healing', roller: actor });
  const healing = Math.min(Math.max(0, target.maxHp - target.hp), roll.total);
  actor.inventory.splice(index, 1);
  target.hp += healing;
  return { healing, diceGroups: roll.diceGroups, text: `${actor.name} uses ${byId.items.get(itemId)?.name ?? itemId}. ${target.name} recovers ${healing} HP.` };
}

function weaponProficiency(actor, weapon) {
  const proficiencies = actor.trainingIds ?? byId.classes.get(actor.classId)?.proficiencies ?? [];
  if (weapon.id === unarmed.id || proficiencies.includes(weapon.id) || proficiencies.includes(`${weapon.group}-weapons`)) return actor.proficiency ?? 2;
  const known = {
    'light-crossbow': 'light-crossbows', 'hand-crossbow': 'hand-crossbows',
    'heavy-crossbow': 'heavy-crossbows', shortsword: 'shortswords', quarterstaff: 'quarterstaffs',
  };
  return proficiencies.includes(known[weapon.id] ?? `${weapon.id}s`) ? actor.proficiency ?? 2 : 0;
}

export function getAttackProfile(actor, { attackId, twoHanded = false, thrown = false, unarmedOnly = false } = {}) {
  unarmedOnly ||= actor.weaponSheathed === true;
  const attacks = unarmedOnly ? [] : actor.attacks ?? [];
  const monsterAttack = attacks.find(attack => attack.id === (attackId ?? actor.attackId)) ?? attacks[0];
  if (monsterAttack) return monsterAttack;
  const weapon = unarmedOnly ? unarmed : byId.weapons.get(weaponAliases[actor.weaponId] ?? actor.weaponId) ?? unarmed;
  const dex = modifierFor(actor, 'dex');
  const str = modifierFor(actor, 'str');
  const thrownMelee = Boolean(thrown && weapon.throwRange);
  const monkWeapon = actor.classId === 'monk' && !actor.shieldId
    && (!actor.armorId || actor.armorId === 'unarmored')
    && ((weapon.group === 'martial' && weapon.mode === 'melee' && weapon.properties.includes('light')) || weapon.id === unarmed.id
      || (weapon.group === 'simple' && weapon.mode === 'melee' && !weapon.properties.some(property => ['heavy', 'two-handed'].includes(property))));
  const abilityId = weapon.properties.includes('finesse') || monkWeapon ? (str >= dex ? 'str' : 'dex') : weapon.mode === 'ranged' ? 'dex' : 'str';
  const ability = abilityId === 'str' ? str : dex;
  let dice = twoHanded && !actor.shieldId ? weapon.twoHandedDamage ?? weapon.damage : weapon.damage;
  if (monkWeapon) {
    const martialDie = actor.level >= 17 ? 12 : actor.level >= 11 ? 10 : actor.level >= 5 ? 8 : 6;
    if (dice === '1' || Number(dice.split('d')[1]) < martialDie) dice = `1d${martialDie}`;
  }
  if (weapon.id !== 'net') {
    dice += ability < 0 ? `-${Math.abs(ability)}` : `+${ability}`;
  }
  const reach = weapon.mode === 'melee' && weapon.properties.includes('reach') ? weapon.range + 5 : weapon.range;
  const styleBonus = weapon.mode === 'ranged' && actor.featIds?.includes('archery') ? 2 : 0;
  return {
    id: weapon.id, name: weapon.name, bonus: ability + weaponProficiency(actor, weapon) + styleBonus,
    damage: [{ dice, type: weapon.damageType ?? 'untyped' }],
    range: thrownMelee ? weapon.throwRange : reach, longRange: thrownMelee ? weapon.throwLongRange : weapon.longRange,
    mode: thrownMelee ? 'ranged' : weapon.mode, reach,
    mastery: actor.masteredWeaponIds?.includes(weapon.id) ? weapon.mastery : undefined,
    ability, abilityId, sneakWeapon: weapon.properties.includes('finesse') || weapon.mode === 'ranged', burdenedByHeavyWeapon: weapon.properties.includes('heavy') && (weapon.mode === 'ranged' ? dex : str) < 1,
  };
}

function matchesDamage(entries, part, magical) {
  return (entries ?? []).some(entry => entry === part
    || (entry.includes('nonmagical') && !magical && entry.split(' from ')[0].includes(part)));
}

export function applyDamageDefenses(target, part, raw, magical = false) {
  if (matchesDamage(target.immunities, part, magical)) return 0;
  let damage = Math.max(0, raw);
  if (matchesDamage(target.resistances, part, magical) || (isRaging(target) && ['bludgeoning','piercing','slashing'].includes(part))) damage = Math.floor(damage / 2);
  if (matchesDamage(target.vulnerabilities, part, magical)) damage *= 2;
  return damage;
}

function rollDamage(parts, target, { critical = false, multiplier = 1, magical = false, roller, flatBonus = 0, reduce = false } = {}) {
  let damage = 0;
  const diceGroups = [];
  for (const [index, part] of parts.entries()) {
    const roll = rollDice(part.dice, { critical, label: `Damage · ${part.type}`, roller });
    diceGroups.push(...roll.diceGroups);
    let raw = roll.total + (index === 0 ? flatBonus : 0);
    if (index === 0 && reduce) {
      const reduction = rollDice('1d4', { label: 'Reduce · damage subtracted', roller });
      diceGroups.push(...reduction.diceGroups);
      raw = Math.max(1, raw - reduction.total);
    }
    damage += applyDamageDefenses(target, part.type, Math.floor(raw * multiplier), magical);
  }
  return { damage, diceGroups };
}

export function rollAttackCheck(actor, target, profile, { advantage, context, distance } = {}) {
  const favorable = context?.advantage || advantageValue(advantage) > 0;
  const unfavorable = context?.disadvantage || advantageValue(advantage) < 0
    || profile.burdenedByHeavyWeapon || impairedByArmor(actor)
    || (profile.mode === 'ranged' && typeof distance === 'number' && distance <= 5)
    || (profile.longRange && typeof distance === 'number' && distance > profile.range);
  const adjusted = Number(Boolean(favorable)) - Number(Boolean(unfavorable));
  const roll = d20(profile.bonus, adjusted, actor, 'Attack');
  return againstArmor(roll.natural === 1 || roll.natural === 20 ? roll : bardicTest(actor, roll, target.ac, 'Attack'), target);
}

function againstArmor(roll, target) {
  const critical = roll.natural === 20;
  const hit = critical || (roll.natural !== 1 && roll.total >= target.ac);
  return { ...roll, critical, hit };
}

export function resolveAttack(actor, target, options = {}) {
  const profile = options.profile ?? getAttackProfile(actor, options);
  const roll = options.roll ? againstArmor(options.roll, target) : rollAttackCheck(actor, target, profile, options);
  const grazed = !roll.hit && profile.mastery === 'graze';
  const rageBonus = roll.hit && profile.abilityId === 'str' && isRaging(actor) ? rageDamage(actor) : 0;
  const sneak = roll.hit ? Math.max(0, options.sneakDice ?? 0) : 0;
  const weaponSize = (byId.weapons.has(profile.id) || profile.id === unarmed.id) && profile.id !== 'net'
    ? actor.sizeSpell?.mode : undefined;
  let extra = sneak ? '+' + sneak + 'd6' : '';
  if (rageBonus) extra += '+' + rageBonus;
  if (weaponSize === 'enlarge') extra += '+1d4';
  const parts = profile.damage.map((part, index) => index === 0 ? { ...part, dice: part.dice + extra } : part);
  const damageRoll = roll.hit ? rollDamage(parts, target, { ...roll, roller: actor, reduce: weaponSize === 'reduce' }) : null;
  const damage = damageRoll?.damage ?? (grazed ? applyDamageDefenses(target, profile.damage[0]?.type, profile.ability, false) : 0);
  const diceGroups = [...roll.diceGroups, ...(damageRoll?.diceGroups ?? [])];
  const label = `${actor.name} uses ${profile.name} against ${target.name}`;
  const check = `d20 [${roll.rolls.join(', ')}] ${sign(roll.modifier)} = ${roll.total} vs AC ${target.ac}`;
  const result = roll.hit ? `${roll.critical ? 'critical hit' : 'hit'} for ${damage} damage${rageBonus ? ` (includes Rage +${rageBonus} before defenses)` : ''}${sneak ? ` (includes Sneak Attack ${sneak}d6)` : ''}`
    : grazed ? `miss, Graze deals ${damage} damage` : 'miss';
  const masteryNotes = {
    cleave: 'Cleave can strike one more nearby creature this turn.',
    nick: 'Nick can put a Light weapon’s extra attack inside the Attack action, once this turn.',
    push: 'Push can move a Large or smaller target 10 feet directly away.',
    sap: 'Sap imposes disadvantage on the target’s next attack before your next turn.',
    slow: 'Slow reduces the target’s speed by 10 feet until your next turn.',
    topple: 'Topple prompts a Constitution save to resist falling prone.',
    vex: 'Vex grants advantage on your next attack against this target before the end of your next turn.',
  };
  const mastery = roll.hit ? masteryNotes[profile.mastery] : null;
  return { hit: roll.hit, critical: roll.critical, damage, roll, diceGroups, sneakUsed: sneak > 0, text: `${label}. ${check}. ${result}.${mastery ? ` ${mastery}` : ''}` };
}

function valueAtOrBefore(table, level) {
  if (!table) return undefined;
  const threshold = Object.keys(table).map(Number).sort((a, b) => b - a).find(key => key <= level);
  return table[threshold];
}

function spellDice(notation, castModifier) {
  if (typeof notation !== 'string') return '0';
  return notation.replace(/\s*([+-])\s*MOD/i, (_, operator) => {
    const modifier = operator === '-' ? -castModifier : castModifier;
    return modifier < 0 ? `-${Math.abs(modifier)}` : `+${modifier}`;
  });
}

function chooseSlot(actor, spell, requested) {
  if (spell.level === 0) return { slot: 0, pact: false };
  const automatic = requested === undefined || requested === null || requested === 0 || requested === '';
  const available = Object.keys(actor.slots ?? {}).map(Number).sort((left, right) => left - right)
    .find(level => level >= spell.level && actor.slots[level] > 0);
  const pact = actor.pactMagic;
  const matchingPactLevel = !automatic && Number(requested) === pact?.level && !actor.maxSlots?.[pact.level];
  if (requested === 'pact' || matchingPactLevel || (automatic && available === undefined && pact?.current > 0)) {
    if (pact?.current > 0 && pact.level >= spell.level) return { slot: pact.level, pact: true };
    throw new Error(`${actor.name} has no suitable Pact Magic slot for ${spell.name}.`);
  }
  const slot = automatic ? available : Number(requested);
  if (!Number.isInteger(slot) || slot < spell.level || slot > 9 || !(actor.slots?.[slot] > 0)) {
    throw new Error(`${actor.name} has no valid spell slot for ${spell.name}.`);
  }
  return { slot, pact: false };
}

export function spellFor(actor, spellId) {
  return byId.spells.get(spellId) ?? customSpellFor(actor, spellId);
}

function customSpellRoll(spell, slot, castModifier) {
  const count = spell.diceCount + Math.max(0, slot - spell.level) * spell.upcastDice;
  const modifier = spell.modifier + (spell.addModifier ? castModifier : 0);
  return `${count}d${spell.die}${modifier < 0 ? '' : '+'}${modifier}`;
}

export function canCastSpell(actor, spellId) {
  const spell = spellFor(actor, spellId);
  if (!spell || !actor.spellIds?.includes(spellId) || impairedByArmor(actor) || isRaging(actor)) return false;
  try {
    chooseSlot(actor, spell);
    prepareSpellMaterials(actor, spell.materialRequirement, byId.items);
    return true;
  } catch {
    return false;
  }
}

function spellDamage(actor, target, spell, slot, { critical = false, multiplier = 1, castModifier = modifierFor(actor, actor.spellAbility) } = {}) {
  const parts = spell.custom ? (spell.diceCount ? [{ type: spell.damageType, dice: customSpellRoll(spell, slot, castModifier) }] : []) : (spell.damage ?? []).map(part => {
    const content = valueAtOrBefore(part.byLevel, actor.level)
      ?? valueAtOrBefore(part.bySlot, slot);
    return { type: part.type, dice: spellDice(content, castModifier) };
  });
  return rollDamage(parts, target, { critical, multiplier, magical: true, roller: actor });
}

export function prepareSpell(actor, target, spellId, options = {}) {
  if (isRaging(actor)) throw new Error('You cannot cast spells while raging.');
  const spell = spellFor(actor, spellId);
  if (!spell || !(actor.spellIds?.includes(spellId) || options.ritual && actor.knownSpellIds?.includes(spellId))) {
    throw new Error('This spell is not available to this character.');
  }
  if (impairedByArmor(actor)) throw new Error('Remove any armor or shield you cannot use proficiently before casting.');
  if (!target && spell.type !== 'manual' && spell.target !== 'self') throw new Error('Choose a creature to target.');
  target ??= actor;

  if (options.ritual && (!spell.custom || !spell.ritual || options.slotLevel)) throw new Error('Choose a custom ritual at its base level.');
  const { slot, pact } = options.ritual ? { slot: spell.level, pact: false } : chooseSlot(actor, spell, options.slotLevel);
  const materials = prepareSpellMaterials(actor, spell.materialRequirement, byId.items);
  const caption = options.ritual ? ' (ritual)' : slot ? ` (${pact ? 'pact ' : ''}slot ${slot})` : '';
  const heading = `${actor.name} casts ${spell.name}${caption}`;
  const additionalClass = actor.classLevels?.find(entry => spell.classes.includes(entry.classId) && byId.classes.get(entry.classId)?.spellAbility);
  const ability = actor.sheetOverrides?.spellAbility ?? byId.classes.get(additionalClass?.classId)?.spellAbility
    ?? actor.spellAbility ?? byId.classes.get(actor.classId)?.spellAbility;
  const castModifier = modifierFor(actor, ability);
  const attackBonus = actor.sheetOverrides?.spellAttack ?? actor.proficiency + castModifier;
  const saveDc = spell.fixedDc ?? actor.sheetOverrides?.spellSaveDc ?? 8 + attackBonus;
  let attackRolls;
  if (spell.type === 'attack' && !options.holdOnly) {
    const profile = { bonus: attackBonus, mode: spell.attackMode, range: spell.range };
    const count = spellId === 'eldritch-blast' ? 1 + [5, 11, 17].filter(level => actor.level >= level).length : 1;
    attackRolls = Array.from({ length: count }, () => rollAttackCheck(actor, target, profile, options));
  }
  return { slot, pact, heading, castAbility: ability, castModifier, attackBonus, saveDc, attackRolls,
    ...(options.ritual ? { ritual: true } : {}), ...(materials ? { materials } : {}) };
}

// A Ready spell spends its chosen slot when held; attack dice are rolled only on release.
export function releaseHeldSpell(actor,target,spellId,prepared,options={}){
  const spell=spellFor(actor, spellId);
  if(!spell)throw Error('The readied spell is unavailable.');
  const release={...prepared};
  if(spell.type==='attack'){
    const profile={bonus:prepared.attackBonus??prepared.saveDc-8,mode:spell.attackMode,range:spell.range};
    const count=spellId==='eldritch-blast'?1+[5,11,17].filter(level=>actor.level>=level).length:1;
    release.attackRolls=Array.from({length:count},()=>rollAttackCheck(actor,target,profile,options));
  }
  return release;
}

export function spendPreparedSlot(actor, { slot, pact }) {
  if (pact) actor.pactMagic.current -= 1;
  else if (slot > 0) actor.slots[slot] -= 1;
}

export function commitSpellCosts(actor, prepared) {
  consumeSpellMaterials(actor, prepared.materials);
  delete prepared.materials;
  if (!prepared.ritual) spendPreparedSlot(actor, prepared);
}

export function spellSavingThrow(target, ability, dc, { advantage, cover } = {}) {
  if (ability === 'dex' && (target.hp === 0 || target.conditions?.some(condition =>
    ['paralyzed', 'petrified', 'stunned', 'unconscious'].includes(condition)))) return null;
  const disadvantage = ability === 'dex' && target.conditions?.includes('restrained');
  return abilityCheck(target, { ability, save: true, dc, advantage }, { cover, disadvantage });
}

export function resolveSpell(actor, target, spellId, options = {}) {
  const spell = spellFor(actor, spellId);
  const prepared = options.prepared ?? prepareSpell(actor, target, spellId, options);
  const { slot, heading, castModifier, saveDc, attackRolls } = prepared;
  target ??= actor;
  const diceGroups = [];
  let result;

  if (spell.type === 'resize') {
    const check = options.unwilling ? spellSavingThrow(target, 'con', saveDc) : null;
    const passed = Boolean(check && check.total >= saveDc);
    if (check) diceGroups.push(...check.diceGroups);
    const effect = passed ? 'resists the spell' : options.resizeMode === 'reduce' ? 'is reduced' : 'is enlarged';
    result = { hit: !passed, text: `${heading}. ${target.name} ${effect}.`,
      ...(check ? { save: { ability: 'con', dc: saveDc, total: check.total, passed } } : {}) };
  } else if (spell.type === 'area-save') {
    const dc = saveDc;
    const extra = spell.level === 0 ? [5, 11, 17].filter(level => actor.level >= level).length : slot - spell.level;
    const dice = spell.custom ? customSpellRoll(spell, slot, castModifier) : `${spell.damageDice + extra}d${spell.die}`;
    const damageType = spell.damageType ?? 'fire';
    const rollsDamage = !spell.custom || spell.diceCount > 0;
    const damageRoll = rollsDamage ? rollDice(dice, { label: `Damage · ${damageType}`, roller: actor }) : { total: 0, diceGroups: [] };
    const raw = damageRoll.total;
    diceGroups.push(...damageRoll.diceGroups);
    const creatures = options.targets ?? [target];
    const targetResults = creatures.map(creature => {
      const disadvantage = spell.id === 'shatter'
        && (creature.creatureType ?? byId.monsters.get(creature.monsterId)?.creatureType) === 'construct';
      const cover = spell.save === 'dex' && !spell.ignoresPartialCover ? options.targetCovers?.get(creature.id) : undefined;
      const check = spellSavingThrow(creature, spell.save, dc, { cover, advantage: disadvantage ? 'disadvantage' : 'normal' });
      const passed = Boolean(check && check.total >= dc);
      const adjusted = passed ? (spell.saveSuccess === 'none' ? 0 : Math.floor(raw / 2)) : raw;
      const damage = applyDamageDefenses(creature, damageType, adjusted, true);
      const savingDice = check?.diceGroups ?? [];
      diceGroups.push(...savingDice);
      return { targetId: creature.id, damage, passed, save: check?.total ?? null, dc, diceGroups: savingDice,
        cover: check ? cover : undefined };
    });
    const text = `${heading}. ${spell.area.size}-foot ${spell.area.type}, DC ${dc} ${spell.save.toUpperCase()} save.${rollsDamage ? ` ${dice} = ${raw} ${damageType} damage before saves.` : ''}`;
    result = options.targets
      ? { targetResults, damageDiceGroups: damageRoll.diceGroups, text }
      : { damage: targetResults[0]?.damage ?? 0, text };
  } else if (spell.type === 'persistent-area') {
    result = { text: `${heading}. Use the spell's map placement to resolve the area.`, manual: true };
  } else if (spell.type === 'manual' || spell.type === 'dispel-area') {
    result = { text: `${heading}. The DM resolves its effect.`, manual: true };
  } else if (spell.type === 'heal') {
    const dice = spell.custom ? customSpellRoll(spell, slot, castModifier) : spellDice(valueAtOrBefore(spell.healBySlot, slot), castModifier);
    const roll = rollDice(dice, { label: 'Healing', roller: actor });
    const healing = Math.max(1, roll.total);
    diceGroups.push(...roll.diceGroups);
    result = { healing, text: `${heading}. ${target.name} recovers up to ${healing} HP.` };
  } else if (spell.type === 'temporary-hp') {
    const roll = rollDice(`2d4 + ${4 + 5 * (slot - 1)}`, { label: 'Temporary hit points', roller: actor });
    diceGroups.push(...roll.diceGroups);
    result = { temporaryHp: roll.total, text: `${heading}. ${target.name} gains ${roll.total} temporary HP.` };
  } else if (spell.type === 'attack') {
    const eldritchBlast = spellId === 'eldritch-blast';
    let damage = 0;
    let critical = false;
    const checks = [];
    const strikes = [];
    for (const attack of attackRolls) {
      const roll = againstArmor(attack, target);
      diceGroups.push(...roll.diceGroups);
      strikes.push(roll.hit);
      checks.push(`${roll.total} vs AC ${target.ac}${roll.critical ? ' (critical)' : ''}`);
      if (!roll.hit) continue;
      critical ||= roll.critical;
      const rolled = eldritchBlast
        ? rollDamage([{ type: 'force', dice: '1d10' }], target, { critical: roll.critical, magical: true, roller: actor })
        : spellDamage(actor, target, spell, slot, { ...roll, castModifier });
      damage += rolled.damage;
      diceGroups.push(...rolled.diceGroups);
    }
    result = { hit: strikes.some(Boolean), damage, critical, text: `${heading} at ${target.name}. ${checks.join(', ')}. ${damage} damage.` };
    if (eldritchBlast) Object.assign(result, { projectiles: attackRolls.length, strikes });
  } else if (spell.type === 'save') {
    const dc = saveDc;
    const cover = spell.save === 'dex' && !spell.ignoresPartialCover ? options.saveCover : undefined;
    const roll = spellSavingThrow(target, spell.save, dc, { cover, advantage: options.saveAdvantage });
    diceGroups.push(...(roll?.diceGroups ?? []));
    const passed = Boolean(roll && roll.total >= dc);
    const multiplier = passed ? (spell.saveSuccess === 'half' ? 0.5 : 0) : 1;
    const rolled = multiplier ? spellDamage(actor, target, spell, slot, { multiplier, castModifier }) : null;
    const damage = rolled?.damage ?? 0;
    if (rolled) diceGroups.push(...rolled.diceGroups);
    const saving = roll ? `rolls ${roll.total} on the ${spell.save.toUpperCase()} save against DC ${dc}`
      : `automatically fails the ${spell.save.toUpperCase()} save`;
    const damageText = spell.custom && !spell.diceCount ? '' : ` ${damage} damage.`;
    result = { damage, save: { passed, dc, total: roll?.total ?? null, cover: roll ? cover : undefined },
      text: `${heading}. ${target.name} ${saving}.${damageText}` };
  } else if (spellId === 'magic-missile') {
    const darts = slot + 2;
    if (options.absorbMissiles) {
      result = { hit: false, projectiles: darts, damage: 0, text: `${heading} at ${target.name}. Shield blocks the darts.` };
    } else {
      const roll = rollDice('1d4 + 1', { label: `Damage per dart ×${darts}`, roller: actor });
      diceGroups.push(...roll.diceGroups);
      const damage = applyDamageDefenses(target, 'force', roll.total * darts, true);
      result = { hit: true, projectiles: darts, damage, text: `${heading} at ${target.name} for ${damage} damage.` };
    }
  } else {
    const { damage, diceGroups: damageDiceGroups } = spellDamage(actor, target, spell, slot, { castModifier });
    diceGroups.push(...damageDiceGroups);
    result = { damage, text: `${heading} at ${target.name} for ${damage} damage.` };
  }

  if (!options.prepared) commitSpellCosts(actor, prepared);
  if (spell.note && (result.damage > 0 || result.healing > 0)) result.text += ` ${spell.note}`;
  return { ...result, slotLevel: slot, diceGroups };
}
