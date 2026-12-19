export const PROP_CATEGORIES = [
  'Furniture', 'Loot & storage', 'Architecture', 'Lighting', 'Dungeon', 'Outdoors', 'Details',
];

const furniture = { blocks: true };
const seat = { ...furniture, interaction: 'seat', seatHeight: .37 };
const surface = { ...furniture, surface: .63, interaction: 'read', verb: 'Inspect', description: 'An open surface where items can be set down.' };
const container = { blocks: true, interaction: 'loot' };
const door = { blocks: true, opaque: true, interaction: 'door' };
const light = { blocks: true, interaction: 'light' };
const clue = { interaction: 'read' };
const remote = { interaction: 'lever' };
const hazard = { layer: 'floor', interaction: 'trap' };
const exit = { interaction: 'travel' };

const definitions = [
  ['chair', 'Wooden chair', 0, '#b37a4f', seat],
  ['stool', 'Tavern stool', 0, '#a7744c', { ...seat, seatHeight: .31 }],
  ['bench', 'Long bench', 0, '#bc8553', { ...seat, size: [2, 1] }],
  ['throne', 'Carved throne', 0, '#b95d57', { ...seat, seatHeight: .45 }],
  ['table', 'Dining table', 0, '#b38359', surface],
  ['round-table', 'Round table', 0, '#aa7654', surface],
  ['banquet-table', 'Banquet table', 0, '#b7814e', { ...surface, size: [2, 1] }],
  ['bar-counter', 'Tavern counter', 0, '#b18660', { ...surface, size: [2, 1], surface: .77 }],
  ['bed', 'Bed', 0, '#8f756e', { ...furniture, size: [1, 2], interaction: 'seat', seatHeight: .31, sleepSurface: { height: .52, length: 1.52 } }],
  ['bookshelf', 'Bookshelf', 0, '#8e6b58', { ...furniture, opaque: true, ...clue }],
  ['desk', 'Writing desk', 0, '#ae815e', { ...surface, ...clue }],
  ['wardrobe', 'Wardrobe', 0, '#88654e', { ...container, opaque: true }],
  ['workbench', 'Crafting bench', 0, '#a48861', { ...surface, ...clue }],
  ['bedroll', 'Bedroll', 0, '#a88069', { layer: 'floor', interaction: 'seat', seatHeight: .10, sleepSurface: { height: .12, length: .86, reverse: true } }],

  ['chest', 'Ironbound chest', 1, '#cc9d51', container],
  ['ornate-chest', 'Gilded coffer', 1, '#ce923d', container],
  ['barrel', 'Barrel', 1, '#b68552', container],
  ['crate', 'Supply crate', 1, '#a77d54', container],
  ['sack', 'Canvas sack', 1, '#c4a170', { layer: 'detail', interaction: 'loot' }],
  ['urn', 'Clay urn', 1, '#b97153', { layer: 'detail', interaction: 'loot' }],
  ['weapon-rack', 'Weapon rack', 1, '#a49e8f', { ...container, size: [2, 1] }],
  ['strongbox', 'Strongbox', 1, '#a39879', { layer: 'detail', interaction: 'loot' }],

  ['wood-door', 'Wooden door', 2, '#b18662', door],
  ['iron-gate', 'Iron portcullis', 2, '#a1a4a1', { ...door, opaque: false }],
  ['stone-door', 'Stone door', 2, '#aaa89a', door],
  ['secret-door', 'Disguised stone door', 2, '#918e7c', door],
  ['chandelier', 'Hanging chandelier', 2, '#ba9258', { layer: 'overhead' }],
  ['pillar', 'Stone pillar', 2, '#a39b85', { blocks: true, opaque: true }],
  ['arch', 'Stone arch', 2, '#aa9d82', { layer: 'floor' }],
  ['fence', 'Fence section', 2, '#a98058', furniture],
  ['barricade', 'Barricade', 2, '#8e7958', furniture],
  ['stairs', 'Stairway', 2, '#9c9a89', exit],
  ['ladder', 'Ladder', 2, '#b08b57', exit],
  ['bridge', 'Wooden bridge', 2, '#b48661', { layer: 'floor', bridge: true, size: [1, 2] }],
  ['rope-anchor', 'Rope anchor', 2, '#b09a71', { layer: 'anchor', interaction: 'rope' }],
  ['trapdoor', 'Trapdoor', 2, '#a88357', { layer: 'floor', ...exit }],

  ['torch', 'Brazier torch', 3, '#e0a051', { ...light, blocks: false }],
  ['brazier', 'Iron brazier', 3, '#dc884d', light],
  ['lantern', 'Hooded lantern', 3, '#d2ae62', { ...light, blocks: false, layer: 'detail' }],
  ['bullseye-lantern', 'Bullseye lantern', 3, '#e2bb7a', { ...light, blocks: false, layer: 'detail' }],
  ['revealing-lantern', 'Lantern of revealing', 3, '#dece93', { ...light, blocks: false, layer: 'detail' }],
  ['lamp', 'Oil lamp', 3, '#b99760', { ...light, blocks: false, layer: 'detail' }],
  ['candle', 'Candelabrum', 3, '#e6c18b', { ...light, blocks: false, layer: 'detail' }],
  ['campfire', 'Campfire', 3, '#e77b4b', light],
  ['magic-crystal', 'Runelight crystal', 3, '#8d9add', light],

  ['lever', 'Iron lever', 4, '#999587', remote],
  ['rotary-dial', 'Rotary dial', 4, '#a88252', {}],
  ['pressure-plate', 'Pressure plate', 4, '#a58d75', { ...hazard, damage: '1d6' }],
  ['spike-trap', 'Spike trap', 4, '#bfa68d', { ...hazard, damage: '2d6' }],
  ['bear-trap', 'Steel jaw trap', 4, '#bbc0b3', { ...hazard, damage: '1d8' }],
  ['rune-trap', 'Warding glyph', 4, '#bf867a', { ...hazard, damage: '2d6' }],
  ['altar', 'Stone altar', 4, '#aa9bba', { ...surface, ...clue }],
  ['statue', 'Stone guardian', 4, '#aaa897', { ...furniture, ...clue }],
  ['sarcophagus', 'Sarcophagus', 4, '#ad9d8d', { ...container, size: [1, 2] }],
  ['portal', 'Runic portal', 4, '#9090dd', exit],
  ['magical-mirror', 'Magical mirror', 4, '#8fa5cb', { ...clue, blocks:true, verb:'Gaze into mirror', description:'The glass reflects a strange light.' }],
  ['fountain', 'Healing fountain', 4, '#7cb8ba', { blocks: true, interaction: 'drink' }],
  ['shrine', 'Roadside shrine', 4, '#b4a375', { ...furniture, ...clue }],
  ['cage', 'Iron cage', 4, '#a2a6aa', { ...door, opaque: false }],

  ['oak', 'Old oak', 5, '#7aa163', { blocks: true, opaque: true }],
  ['pine', 'Pine', 5, '#70a288', { blocks: true, opaque: true }],
  ['boulder', 'Boulder', 5, '#a5a69d', furniture],
  ['log', 'Fallen log', 5, '#a28261', seat],
  ['bush', 'Berry bush', 5, '#8eac66', { layer: 'detail', interaction: 'consume', verb: 'Pick berries', consumes: 'gathers berries from' }],
  ['flowers', 'Wildflowers', 5, '#c5a1b7', { layer: 'detail' }],
  ['tent', 'Canvas tent', 5, '#c7a17e', { ...clue, blocks: true, opaque: true, size: [2, 2], verb: 'Inspect', description: 'A place to shelter in during a rest.' }],
  ['well', 'Stone well', 5, '#a8a391', { ...furniture, ...clue }],
  ['cart', 'Handcart', 5, '#a38361', { ...container, size: [2, 1] }],
  ['market-stall', 'Market stall', 5, '#c88a73', { ...surface, size: [2, 1] }],
  ['signpost', 'Signpost', 5, '#b69a67', clue],
  ['gravestone', 'Gravestone', 5, '#a7a99b', { ...furniture, ...clue }],

  ['rug', 'Woven rug', 6, '#b77d7d', { layer: 'floor', size: [2, 1] }],
  ['banner', 'Hanging banner', 6, '#a9759a', clue],
  ['noticeboard', 'Noticeboard', 6, '#a5906b', clue],
  ['books', 'Stack of books', 6, '#a98e72', { layer: 'detail', ...clue }],
  ['scroll', 'Parchment scroll', 6, '#d5b787', { layer: 'detail', ...clue }],
  ['mug', 'Tankard', 6, '#b69574', { layer: 'detail', interaction: 'consume', verb: 'Drink ale', consumes: 'drinks ale from' }],
  ['feast', 'Food platter', 6, '#c19762', { layer: 'detail', interaction: 'consume', verb: 'Eat', consumes: 'eats from' }],
  ['bones', 'Scattered bones', 6, '#c7be9e', { ...clue, layer: 'detail', verb: 'Inspect', description: 'A scattering of old bones.' }],
  ['pottery', 'Painted pottery', 6, '#bd7f68', { ...clue, layer: 'detail', verb: 'Inspect', description: 'Painted pottery, perhaps left by an earlier visitor.' }],
  ['mushrooms', 'Wild mushrooms', 6, '#c38883', { ...clue, layer: 'detail', verb: 'Inspect', description: 'Wild mushrooms grow here. Ask the Dungeon Master before eating them.' }],
  ['anvil', 'Anvil', 6, '#9da7a9', { ...furniture, ...clue, verb: 'Inspect', description: 'A smith can use this anvil to work metal.' }],
];

export const PROP_CATALOG = definitions.map(([id, name, category, color, options]) => Object.freeze({
  id, name, category: PROP_CATEGORIES[category], color, layer: 'object', ...options,
}));
const byId = new Map(PROP_CATALOG.map(definition => [definition.id, definition]));
export const propType = id => byId.get(id);

export const canDamageProp = object => {
  const def = propType(object.type);
  return Boolean(def?.blocks && !def.bridge && (!def.interaction || ['read', 'seat', 'door', 'loot'].includes(def.interaction))
    && !object.illusion && !object.mimic && !object.placementPuzzle && !object.switchPuzzle);
};

export const canMoveProp = object => ['Furniture', 'Loot & storage'].includes(propType(object.type)?.category)
  && !object.illusion && !object.mimic && !object.destroyed && !object.targetMapId;

export function canConfigureEnvironmentalAttack(object) {
  const definition = propType(object.type);
  return !object.illusion && !object.mimic && (object.type === 'chandelier'
    || definition?.layer === 'object' && !['door', 'travel'].includes(definition.interaction));
}

export function propSupport(object, objects) {
  if (propType(object.type)?.layer !== 'detail') return undefined;
  return objects.find(other => !other.destroyed && propType(other.type)?.surface && propCovers(other, object.x, object.y));
}

export function propWeight(object) {
  return object.moveWeight ?? ({ chair: 15, stool: 10, barrel: 45, crate: 30, chest: 45, cart: 150,
    bookshelf: 100, wardrobe: 120, bed: 85, 'bar-counter': 140 })[object.type] ?? 30 * propTiles(object).length;
}

export function propSize(object) {
  const [width, height] = propType(object.type)?.size ?? [1, 1];
  return object.rotation % 2 ? [height, width] : [width, height];
}

export function propCovers(object, x, y) {
  const [width, height] = propSize(object);
  return x >= object.x && y >= object.y && x < object.x + width && y < object.y + height;
}

export function propTiles(object) {
  const [width, height] = propSize(object);
  return Array.from({ length: width * height }, (_, index) => ({
    x: object.x + index % width, y: object.y + Math.floor(index / width),
  }));
}

export function propBlocks(object) {
  const definition = propType(object.type);
  return Boolean(!object.destroyed && definition?.blocks && !(definition.interaction === 'door' && object.open));
}

export function propOccludes(object) {
  const definition = propType(object.type);
  return Boolean(!object.destroyed && definition?.opaque && !(definition.interaction === 'door' && object.open));
}
