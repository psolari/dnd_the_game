export const OBJECT_DAMAGE_TYPES = Object.freeze([
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing',
  'poison', 'psychic', 'radiant', 'slashing', 'thunder',
]);

export const SCENERY_DIRECTIONS = Object.freeze({ north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] });

export function durabilityConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Enter object durability settings.');
  const { hp, maxHp, ac, breakDc } = input;
  if (!Number.isInteger(maxHp) || maxHp < 1 || maxHp > 1000 || !Number.isInteger(hp) || hp < 0 || hp > maxHp
    || !Number.isInteger(ac) || ac < 1 || ac > 40) throw new TypeError('Use 1–1000 maximum HP, current HP up to that maximum, and AC 1–40.');
  if (breakDc != null && (!Number.isInteger(breakDc) || breakDc < 1 || breakDc > 40)) {
    throw new TypeError('Use a Strength check DC of 1–40, or leave it blank.');
  }
  const config = { hp, maxHp, ac, ...(breakDc != null ? { breakDc } : {}) };
  const used = new Set();
  for (const field of ['immunities', 'resistances', 'vulnerabilities']) {
    if (input[field] === undefined) continue;
    if (!Array.isArray(input[field])) throw new TypeError('Choose damage types from the list.');
    const types = [...new Set(input[field])];
    for (const type of types) {
      if (!OBJECT_DAMAGE_TYPES.includes(type) || used.has(type)) throw new TypeError('Give each damage type at most one defense.');
      used.add(type);
    }
    if (types.length) config[field] = types;
  }
  return config;
}

export function objectDamageStage(object) {
  if (object.destroyed) return 'destroyed';
  if (!object.durability) return object.damageStage ?? (object.damaged ? 'damaged' : 'intact');
  const { hp, maxHp } = object.durability;
  return hp === maxHp ? 'intact' : hp <= maxHp / 2 ? 'badly-damaged' : 'damaged';
}

export function bodyWeight(actor) {
  return ({ Tiny: 15, Small: 60, Medium: 160, Large: 500, Huge: 2000, Gargantuan: 8000 })[actor.size] ?? 160;
}

export function validMoveWeight(weight) {
  return Number.isInteger(weight) && weight >= 1 && weight <= 100000;
}
