// Adapted from SRD 5.2.1, "XP Budget per Character", p. 202.
// Wizards of the Coast LLC, CC BY 4.0. See README attribution.
// Each row is a budget ceiling, not the start of a difficulty band.
const BUDGETS = [
  [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500],
  [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100],
  [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700],
  [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800],
  [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000],
];
export const DIFFICULTIES = ['low', 'moderate', 'high'];
const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;

export function budgetForLevel(level) {
  if (!whole(level, 1, 20)) throw new RangeError('Character level must be 1–20.');
  return Object.fromEntries(DIFFICULTIES.map((difficulty, i) => [difficulty, BUDGETS[level - 1][i]]));
}

export function estimateEncounter({ party = [], enemies = [], adjustment = 0, target = 'moderate' } = {}) {
  if (!Array.isArray(party) || !Array.isArray(enemies) || !DIFFICULTIES.includes(target)) throw new RangeError('Choose valid party, enemy groups and target difficulty.');
  const budgets = { low: 0, moderate: 0, high: 0 };
  let characters = 0, creatures = 0, rawXP = 0, minimumLevel = 20;
  for (const { level, count } of party) {
    if (!whole(count, 1, 128)) throw new RangeError('Each party group must contain 1–128 characters.');
    const row = budgetForLevel(level);
    characters += count;
    minimumLevel = Math.min(minimumLevel, level);
    for (const difficulty of DIFFICULTIES) budgets[difficulty] += row[difficulty] * count;
  }
  let highCR = false, zeroXP = false, unknownCR = false;
  for (const { xp, count, challenge } of enemies) {
    if (!whole(count, 1, 1000)) throw new RangeError('Each enemy group must contain 1–1,000 creatures.');
    if (!whole(xp, 0, 1000000)) throw new RangeError('Enter a known XP value of 0–1,000,000 for every enemy group.');
    creatures += count;
    rawXP += xp * count;
    if (xp === 0) zeroXP = true;
    if (typeof challenge === 'number' && Number.isFinite(challenge)) highCR ||= challenge > minimumLevel;
    else unknownCR = true;
  }
  if (!whole(adjustment, -1000000000, 1000000000)) throw new RangeError('Enter a whole-number manual XP adjustment between −1 billion and +1 billion.');
  const adjustedXP = rawXP + adjustment;
  if (adjustedXP < 0) throw new RangeError('Adjusted encounter XP cannot be negative.');
  if (![rawXP, adjustedXP, characters, creatures, ...Object.values(budgets)].every(Number.isSafeInteger)) throw new RangeError('Encounter exceeds the calculation limit.');
  const difficulty = !characters ? 'no-party' : !creatures ? 'no-enemies'
    : adjustedXP <= budgets.low ? 'low' : adjustedXP <= budgets.moderate ? 'moderate'
      : adjustedXP <= budgets.high ? 'high' : 'over-high';
  const warnings = [];
  if (characters && creatures > 2 * characters) warnings.push('More than two enemies per character: numbers and action economy can make this harder than the XP estimate.');
  if (characters && highCR) warnings.push('At least one creature has a CR above the lowest selected character level; a single hit or special ability may overwhelm a weaker character.');
  if (zeroXP) warnings.push('Zero-XP creatures still take actions and can pose a threat.');
  if (unknownCR) warnings.push('Some creatures have no known CR; review their abilities manually.');
  if (adjustment) warnings.push('Manual XP adjustment affects this estimate only, not creature rewards.');
  return { budgets, characters, creatures, rawXP, adjustedXP, adjustment, target, difficulty,
    remaining: characters ? budgets[target] - adjustedXP : null, warnings };
}

// Actor values take precedence over template values, including an intentional 0 XP.
export function enemySnapshot(actor, template) {
  const xp = actor.xpReward ?? actor.xp ?? template?.xp;
  const challenge = actor.challenge ?? template?.challenge;
  return { name: actor.name, count: 1,
    xp: whole(xp, 0, 1000000) ? xp : null,
    challenge: typeof challenge === 'number' && Number.isFinite(challenge) ? challenge : null };
}
