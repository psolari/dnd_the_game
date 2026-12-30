// The first character level uses the maximum of its Hit Die. A later
// multiclass level uses that class's die without another first-level maximum.
export function startingHitDice(classes, classFor) {
  if (!classes.length || classes.some(entry => !Number.isInteger(entry.level) || entry.level < 1)
      || classes.reduce((sum, entry) => sum + entry.level, 0) > 20) return [];
  const dice = classes.map(entry => classFor(entry.classId)?.hitDie);
  if (dice.some(sides => !Number.isInteger(sides) || sides < 2)) return [];
  return classes.flatMap(({ level }, index) => Array(level).fill(dice[index]));
}

export function fixedHitDie(sides) {
  return Math.floor(sides / 2) + 1;
}

export function startingHp(dice, constitution, dwarf, rolls) {
  if (!dice.length || !Number.isInteger(constitution)) return null;
  if (rolls !== undefined && (!Array.isArray(rolls) || rolls.length !== dice.length - 1
      || dice.slice(1).some((sides, index) => !Number.isInteger(rolls[index]) || rolls[index] < 1 || rolls[index] > sides))) return null;
  const modifier = Math.floor((constitution - 10) / 2);
  const ancestryBonus = dwarf ? 1 : 0;
  const faces = dice.map((sides, index) => index === 0 ? sides : rolls?.[index - 1] ?? fixedHitDie(sides));
  const gains = faces.map(face => Math.max(1, face + modifier) + ancestryBonus);
  return { faces, gains, modifier, ancestryBonus, total: gains.reduce((sum, gain) => sum + gain, 0) };
}
