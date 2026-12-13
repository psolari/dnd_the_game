import { parseDice } from './dice-notation.mjs';

export const CREATURE_TYPES = [
  'aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant',
  'humanoid', 'monstrosity', 'ooze', 'plant', 'undead', 'swarm of tiny beasts', 'swarm of tiny undead',
];
export const CREATURE_SIZES = ['Tiny', 'Small', 'Medium', 'Medium or small', 'Large', 'Huge', 'Gargantuan'];
export const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing',
  'poison', 'psychic', 'radiant', 'slashing', 'thunder', 'untyped',
];
export const CREATURE_CHALLENGES = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, index) => index + 1)];
export const MAX_CREATURE_ATTACKS = 12;
export const MAX_ATTACK_DAMAGE_PARTS = 6;

export const CREATURE_NUMBERS = {
  hp: [1, 2000], ac: [0, 40], speed: [0, 200], proficiency: [0, 20], initiative: [-40, 60],
  attacksPerAction: [1, 12], xpReward: [0, 1000000], ability: [1, 30], modifier: [-30, 60], range: [1, 1000],
};

const abilityIds = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export function challengeLabel(value) {
  return ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' })[value] ?? String(value);
}

export function newCreatureAttack() {
  return { name: '', mode: 'melee', bonus: 2, range: 5, damage: [{ dice: '1d4', type: 'bludgeoning' }] };
}

export function creatureDefaults(template) {
  const unarmedStrike = { ...newCreatureAttack(), name: 'Unarmed Strike', damage: [{ dice: '1', type: 'bludgeoning' }] };
  return {
    creatureType: template?.creatureType ?? 'humanoid', size: template?.size ?? 'Medium', senses: template?.senses ?? '',
    hp: template?.hp ?? 10, ac: template?.ac ?? 10, speed: template?.speed ?? 30, hitDice: template?.hitDice ?? '',
    proficiency: template?.proficiency ?? 2, initiative: null, attacksPerAction: 1,
    challenge: template?.challenge ?? 0, xpReward: template?.xp ?? 0,
    abilities: { ...Object.fromEntries(abilityIds.map(id => [id, 10])), ...template?.abilities },
    saveBonuses: { ...template?.saveBonuses }, skillBonuses: { ...template?.skillBonuses },
    attacks: structuredClone(template?.attacks ?? [unarmedStrike]),
    resistances: [...(template?.resistances ?? [])], immunities: [...(template?.immunities ?? [])],
    vulnerabilities: [...(template?.vulnerabilities ?? [])], conditionImmunities: [...(template?.conditionImmunities ?? [])],
    traits: [...(template?.traits ?? [])], specialActions: [...(template?.specialActions ?? [])],
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function whole(value, [min, max], label) {
  assert(Number.isInteger(value) && value >= min && value <= max, `${label} must be a whole number from ${min} to ${max}.`);
  return value;
}

function statText(value, limit, label, required = false) {
  assert(typeof value === 'string' && value.length <= limit, `Use up to ${limit} characters for ${label}.`);
  const text = value.trim();
  assert(!required || text.length, `Enter ${label}.`);
  return text;
}

function diceNotation(value, label, critical = false) {
  try {
    return parseDice(value, { critical }).expression;
  } catch (error) {
    throw new Error(`${label}. ${error.message}`);
  }
}

function validatedList(values, allowed, label) {
  assert(Array.isArray(values) && values.length <= allowed.size
    && values.every(value => allowed.has(value)), `Choose valid ${label}.`);
  return [...new Set(values)];
}

function damageDefenses(values, defaults, label) {
  const allowed = new Set([...defaults, ...DAMAGE_TYPES, ...DAMAGE_TYPES.map(type => `${type} from nonmagical attacks`)]);
  return validatedList(values, allowed, label);
}

function descriptions(values, label) {
  assert(Array.isArray(values) && values.length <= 20, `Enter up to 20 ${label}.`);
  return values.map(value => statText(value, 240, label)).filter(Boolean);
}

function modifiers(values, ids, label) {
  assert(record(values), `Enter valid ${label}.`);
  return Object.fromEntries(Object.entries(values).map(([id, value]) => {
    assert(ids.includes(id), `Choose valid ${label}.`);
    return [id, whole(value, CREATURE_NUMBERS.modifier, 'Roll modifier')];
  }));
}

function parseAttacks(attacks) {
  assert(Array.isArray(attacks) && attacks.length <= MAX_CREATURE_ATTACKS, `Enter up to ${MAX_CREATURE_ATTACKS} attacks.`);
  const ids = new Set();
  return attacks.map((attack, index) => {
    const label = `Attack ${index + 1}`;
    assert(record(attack), `Enter a valid profile for ${label.toLowerCase()}.`);
    const name = statText(attack.name, 60, `a name for ${label.toLowerCase()}`, true);
    const baseId = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'attack';
    let id = baseId;
    for (let suffix = 2; ids.has(id); suffix++) id = `${baseId}-${suffix}`;
    ids.add(id);
    const { mode } = attack;
    assert(mode === 'melee' || mode === 'ranged', `Choose melee or ranged for ${name}.`);
    const bonus = whole(attack.bonus, CREATURE_NUMBERS.modifier, `${name} hit bonus`);
    const range = whole(attack.range, CREATURE_NUMBERS.range, `${name} ${mode === 'melee' ? 'reach' : 'range'}`);
    const longRange = mode === 'ranged' && attack.longRange != null
      ? whole(attack.longRange, [range, CREATURE_NUMBERS.range[1]], `${name} long range`) : undefined;
    assert(Array.isArray(attack.damage) && attack.damage.length > 0 && attack.damage.length <= MAX_ATTACK_DAMAGE_PARTS,
      `Give ${name} between 1 and ${MAX_ATTACK_DAMAGE_PARTS} damage parts.`);
    const damage = attack.damage.map((part, partIndex) => {
      assert(record(part) && DAMAGE_TYPES.includes(part.type), `Choose a damage type for ${name}.`);
      const dice = diceNotation(part.dice, `${name} damage part ${partIndex + 1}`, true);
      return { dice, type: part.type };
    });
    return { id, name, mode, bonus, range, ...(longRange === undefined ? {} : { longRange }), damage };
  });
}

export function readCreatureStatBlock(statBlock, { template, catalog }) {
  assert(record(statBlock), 'Enter a creature stat block.');
  const defaults = creatureDefaults(template);
  const input = { ...defaults, ...statBlock };
  assert(CREATURE_TYPES.includes(input.creatureType), 'Choose a creature type.');
  assert(CREATURE_SIZES.includes(input.size), 'Choose a creature size.');
  assert(CREATURE_CHALLENGES.includes(input.challenge), 'Choose a challenge rating from 0 to 30.');
  assert(record(input.abilities) && Object.keys(input.abilities).every(id => abilityIds.includes(id)), 'Enter valid ability scores.');
  const scores = { ...defaults.abilities, ...input.abilities };
  const abilities = Object.fromEntries(abilityIds.map(id => [id, whole(scores[id], CREATURE_NUMBERS.ability, `${id.toUpperCase()} score`)]));
  return {
    creatureType: input.creatureType, size: input.size, challenge: input.challenge,
    hp: whole(input.hp, CREATURE_NUMBERS.hp, 'Hit points'),
    ac: whole(input.ac, CREATURE_NUMBERS.ac, 'Armor class'),
    speed: whole(input.speed, CREATURE_NUMBERS.speed, 'Speed'),
    proficiency: whole(input.proficiency, CREATURE_NUMBERS.proficiency, 'Proficiency bonus'),
    initiative: input.initiative === null ? null : whole(input.initiative, CREATURE_NUMBERS.initiative, 'Initiative modifier'),
    attacksPerAction: whole(input.attacksPerAction, CREATURE_NUMBERS.attacksPerAction, 'Attacks per action'),
    xpReward: whole(input.xpReward, CREATURE_NUMBERS.xpReward, 'XP reward'),
    hitDice: input.hitDice === '' ? '' : diceNotation(input.hitDice, 'Hit Dice'),
    senses: statText(input.senses, 250, 'senses'),
    abilities,
    saveBonuses: modifiers(input.saveBonuses, abilityIds, 'saving throw modifiers'),
    skillBonuses: modifiers(input.skillBonuses, catalog.skills.map(skill => skill.id), 'skill modifiers'),
    attacks: parseAttacks(input.attacks),
    resistances: damageDefenses(input.resistances, defaults.resistances, 'damage resistances'),
    immunities: damageDefenses(input.immunities, defaults.immunities, 'damage immunities'),
    vulnerabilities: damageDefenses(input.vulnerabilities, defaults.vulnerabilities, 'damage vulnerabilities'),
    conditionImmunities: validatedList(input.conditionImmunities, new Set(catalog.conditions.map(condition => condition.id)), 'condition immunities'),
    traits: descriptions(input.traits, 'traits'),
    specialActions: descriptions(input.specialActions, 'special actions'),
  };
}
