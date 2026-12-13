export function parseDice(notation, { critical = false } = {}) {
  const error = 'Enter dice such as d20, 2d6 + 3, or 2d6 + 1d4.';
  if (typeof notation !== 'string' || notation.length > 100) throw new Error(error);
  const expression = notation.toLowerCase().replaceAll(/\s/g, '');
  if (!/^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/.test(expression)) throw new Error(error);

  const dice = [];
  let modifier = 0;
  let diceCount = 0;
  for (const term of expression.match(/[+-]?[^+-]+/g)) {
    const sign = term[0] === '-' ? -1 : 1;
    const unsigned = term.replace(/^[+-]/, '');
    if (!unsigned.includes('d')) {
      modifier += sign * Number(unsigned);
      if (!Number.isSafeInteger(modifier) || Math.abs(modifier) > 10000) {
        throw new Error('Dice modifiers must stay between −10,000 and +10,000.');
      }
      continue;
    }
    const [quantity, die] = unsigned.split('d');
    const count = (quantity === '' ? 1 : Number(quantity)) * (critical ? 2 : 1);
    const sides = Number(die);
    diceCount += count;
    if (count < 1 || diceCount > 100 || sides < 2 || sides > 1000) {
      throw new Error(critical ? 'Use up to 50 dice with 2 to 1,000 sides. A critical hit doubles the dice.'
        : 'Roll up to 100 dice with 2 to 1,000 sides.');
    }
    dice.push({ count, sides, sign });
  }
  return { expression, dice, modifier };
}
