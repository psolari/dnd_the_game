export const MINIATURE_HEIGHT = Object.freeze({ min: 36, max: 96 });

const choices = entries => entries.map(([id, name]) => ({ id, name }));

export const MINIATURE_OPTIONS = {
  frame: choices([['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]),
  build: choices([['slender', 'Slender'], ['balanced', 'Balanced'], ['athletic', 'Athletic'], ['stocky', 'Stocky']]),
  outfit: choices([
    ['cloak', 'Travel cloak'], ['tunic', 'Belted tunic'], ['robe', 'Long robes'], ['mantle', 'Scout mantle'],
    ['coat', 'Long coat'], ['vest', 'Fitted vest'], ['tabard', 'Heraldic tabard'],
  ]),
  hairStyle: choices([
    ['short', 'Short'], ['bald', 'Shaved'], ['crop', 'Cropped'], ['swept', 'Side swept'], ['mohawk', 'Mohawk'],
    ['long', 'Long'], ['tied', 'Tied back'], ['braided', 'Braided'], ['bun', 'High bun'],
  ]),
  facialHair: choices([
    ['none', 'Clean-shaven'], ['stubble', 'Stubble'], ['mustache', 'Mustache'],
    ['goatee', 'Goatee'], ['beard', 'Full beard'], ['braided-beard', 'Braided beard'],
  ]),
  headDetail: choices([['none', 'None'], ['scar', 'Cheek scar'], ['paint', 'Warpaint'], ['earrings', 'Earrings']]),
};

export const DEFAULT_MINIATURE = Object.freeze({
  height: 70, frame: 'medium', build: 'balanced', outfit: 'cloak',
  skinTone: '#bf8f64', hairStyle: 'short', hairColor: '#3d302b', facialHair: 'none', headDetail: 'none',
  eyeColor: '#382820', showHelmet: true,
});

const speciesHeights = new Map([
  ['dragonborn', 77], ['dwarf', 54], ['elf', 68], ['gnome', 41], ['goliath', 89], ['halfling', 38], ['orc', 75], ['tiefling', 67],
]);
const dragonbornScales = new Map([
  ['black', '#424849'], ['blue', '#536da8'], ['brass', '#b89855'], ['bronze', '#a2784d'], ['copper', '#b46c4d'],
  ['gold', '#c19a48'], ['green', '#627d49'], ['red', '#a94d43'], ['silver', '#a7b7bd'], ['white', '#e0d9cd'],
].map(([lineage, tint]) => [`draconic-ancestor-${lineage}`, tint]));

export const MINIATURE_PALETTES = {
  skinTone: choices([
    ['#f1d1ae', 'Porcelain'], ['#dfac89', 'Sand'], ['#bf8f64', 'Tan'], ['#ae7755', 'Copper brown'], ['#87583f', 'Umber'],
    ['#573d35', 'Deep brown'], ['#839368', 'Olive'], ['#9b655e', 'Rose'], ['#878bb0', 'Lavender'],
  ]),
  scales: choices([...dragonbornScales].map(([lineage, tint]) => {
    const name = lineage.split('-').at(-1);
    return [tint, name[0].toUpperCase() + name.slice(1)];
  })),
  hairColor: choices([
    ['#2a2528', 'Black'], ['#3d302b', 'Dark brown'], ['#714a36', 'Chestnut'], ['#a45935', 'Copper'], ['#cb985e', 'Blond'],
    ['#d6cec0', 'Silver'], ['#415467', 'Indigo'], ['#6f4877', 'Plum'], ['#536b57', 'Moss'],
  ]),
  eyeColor: choices([
    ['#382820', 'Dark brown'], ['#95683a', 'Amber'], ['#799260', 'Green'], ['#5b9aab', 'Blue'],
    ['#a29ba3', 'Gray'], ['#9e78ad', 'Violet'], ['#aa4b47', 'Red'],
  ]),
  color: choices([
    ['#c9a35c', 'Ochre'], ['#a75d49', 'Rust'], ['#a4494d', 'Crimson'], ['#768e66', 'Fern'], ['#5a8b87', 'Teal'],
    ['#5c7498', 'Blue'], ['#765d8c', 'Plum'], ['#b1a692', 'Linen'], ['#56595b', 'Charcoal'],
  ]),
};

const validHeight = value => Number.isInteger(value) && value >= MINIATURE_HEIGHT.min && value <= MINIATURE_HEIGHT.max;
const validColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function validMiniatureField(key, value) {
  if (Object.hasOwn(MINIATURE_OPTIONS, key)) return MINIATURE_OPTIONS[key].some(option => option.id === value);
  if (['skinTone', 'hairColor', 'eyeColor'].includes(key)) return validColor(value);
  if (key === 'height') return validHeight(value);
  return key === 'showHelmet' && typeof value === 'boolean';
}

export function normalizeMiniature(input, { ancestryId, lineageId } = {}) {
  const height = speciesHeights.get(ancestryId) ?? DEFAULT_MINIATURE.height;
  const skinTone = ancestryId === 'dragonborn' ? dragonbornScales.get(lineageId) ?? '#9b6959' : DEFAULT_MINIATURE.skinTone;
  const defaults = height === DEFAULT_MINIATURE.height && skinTone === DEFAULT_MINIATURE.skinTone
    ? DEFAULT_MINIATURE : { ...DEFAULT_MINIATURE, height, skinTone };
  if (!input || typeof input !== 'object') return defaults;
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key,
    Object.hasOwn(input, key) && validMiniatureField(key, input[key]) ? input[key] : fallback,
  ]));
}

export function miniatureHeight(input) {
  return validHeight(input?.height) ? input.height / DEFAULT_MINIATURE.height : 1;
}

export function formatMiniatureHeight(inches) {
  return `${Math.floor(inches / 12)} ft ${inches % 12} in`;
}
