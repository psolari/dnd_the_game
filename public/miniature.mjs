export const MINIATURE_HEIGHT = Object.freeze({ min: 36, max: 96 });

const choices = entries => entries.map(([id, name]) => ({ id, name }));

export const MINIATURE_OPTIONS = {
  frame: choices([['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]),
  build: choices([['slender', 'Slender'], ['balanced', 'Balanced'], ['athletic', 'Athletic'], ['stocky', 'Stocky']]),
  outfit: choices([['cloak', 'Travel cloak'], ['tunic', 'Belted tunic'], ['robe', 'Long robes'], ['mantle', 'Scout mantle']]),
  hairStyle: choices([['short', 'Short'], ['bald', 'Shaved'], ['long', 'Long'], ['tied', 'Tied back'], ['braided', 'Braided']]),
  facialHair: choices([['none', 'Clean-shaven'], ['goatee', 'Goatee'], ['beard', 'Full beard']]),
};

export const DEFAULT_MINIATURE = Object.freeze({
  height: 70, frame: 'medium', build: 'balanced', outfit: 'cloak',
  skinTone: '#bf8f64', hairStyle: 'short', hairColor: '#3d302b', facialHair: 'none', eyeColor: '#382820', showHelmet: true,
});

const validHeight = value => Number.isInteger(value) && value >= MINIATURE_HEIGHT.min && value <= MINIATURE_HEIGHT.max;
const validColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function validMiniatureField(key, value) {
  if (Object.hasOwn(MINIATURE_OPTIONS, key)) return MINIATURE_OPTIONS[key].some(option => option.id === value);
  if (['skinTone', 'hairColor', 'eyeColor'].includes(key)) return validColor(value);
  if (key === 'height') return validHeight(value);
  return key === 'showHelmet' && typeof value === 'boolean';
}

export function normalizeMiniature(input) {
  if (!input || typeof input !== 'object') return DEFAULT_MINIATURE;
  return Object.fromEntries(Object.entries(DEFAULT_MINIATURE).map(([key, fallback]) => [key,
    Object.hasOwn(input, key) && validMiniatureField(key, input[key]) ? input[key] : fallback,
  ]));
}

export function miniatureHeight(input) {
  return validHeight(input?.height) ? input.height / DEFAULT_MINIATURE.height : 1;
}

export function formatMiniatureHeight(inches) {
  return `${Math.floor(inches / 12)} ft ${inches % 12} in`;
}
