// Ability score generation: six independent 4d6 rolls, discard exactly one lowest die.
// Rolls are local to the draft, not proof of a server-authorised dice result.
export const abilityIds = ['str','dex','con','int','wis','cha'];
export function scoreRoll(dice) {
  if (!Array.isArray(dice) || dice.length !== 4 || !dice.every(n=>Number.isInteger(n)&&n>=1&&n<=6)) throw new Error('Each ability roll requires four d6 results.');
  const dropped = dice.indexOf(Math.min(...dice));
  return { dice:[...dice], dropped, total:dice.reduce((sum,n)=>sum+n,0)-dice[dropped] };
}
export function randomDie(sides, random = globalThis.crypto) {
  const range = 2 ** 32;
  if (!Number.isInteger(sides) || sides < 2 || sides > range) throw new RangeError('Choose a valid die size.');
  const limit = range - range % sides;
  const sample = new Uint32Array(1);
  do { random.getRandomValues(sample); } while (sample[0] >= limit);
  return sample[0] % sides + 1;
}

export function randomD6(random = globalThis.crypto) {
  return randomDie(6, random);
}
export function rollAbilityScores(roll = randomD6) {
  return Array.from({length:6},()=>scoreRoll(Array.from({length:4},()=>roll())));
}
export function assignedAbilityScores(rolls, assignments) {
  return Object.fromEntries(abilityIds.map(id=>{
    const index=assignments[id];
    return [id,Number.isInteger(index)&&index>=0&&index<rolls.length?rolls[index].total:null];
  }));
}
export function completeAbilityAssignment(rolls, assignments) {
  return rolls.length===6 && abilityIds.every(id=>Number.isInteger(assignments[id])&&assignments[id]>=0&&assignments[id]<6)
    && new Set(abilityIds.map(id=>assignments[id])).size===6;
}

export const manualAbilityScoreRange = [0, 30];

export function startingAbilityScore(score, bonus, method) {
  const total = score + bonus;
  return method === 'manual' ? Math.min(total, manualAbilityScoreRange[1]) : total;
}
