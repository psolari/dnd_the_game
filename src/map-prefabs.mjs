import { propTiles, propType, propBlocks } from '../public/prop-catalog.mjs';
import { elevationKey, linkKey, planDungeon } from '../public/map-geometry.mjs';

export const MAP_PRESETS = Object.freeze(['tavern', 'crypt', 'forest-camp', 'market', 'dungeon']);

export function standardObject(id, type, x, y, options = {}) {
  const definition = propType(type);
  return {
    id, type, x, y, rotation: 0, name: definition.name, text: '', hidden: false,
    open: false, locked: false, lit: definition.interaction === 'light', armed: definition.interaction === 'trap',
    discoverable: false, spent: false, dc: 13, items: [], coins: 0, ...options,
  };
}

function furnish(map, placements) {
  const objects = map.objects ??= [];
  for (const [type, x, y, options] of placements) {
    const object = standardObject(`${map.id}-furnishing-${objects.length + 1}`, type, x, y, options);
    const layer = propType(type).layer;
    const tiles = propTiles(object);
    const fits = tiles.every(tile => {
      const terrain = map.tiles[tile.y]?.[tile.x];
      const blockedSpawn = propBlocks(object) && tile.x === map.spawn.x && tile.y === map.spawn.y;
      return terrain && !['wall', 'water', 'tree'].includes(terrain) && !blockedSpawn
        && !objects.some(existing => propType(existing.type).layer === layer
          && propTiles(existing).some(point => point.x === tile.x && point.y === tile.y));
    });
    if (fits) objects.push(object);
  }
}

function room(map, floor, doorway) {
  const { width, height, tiles } = map;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const edge = x === 1 || y === 1 || x === width - 2 || y === height - 2;
      tiles[y][x] = edge ? 'wall' : floor;
    }
  }
  tiles[height - 2][doorway] = floor;
  map.spawn = { x: doorway, y: height - 1 };
}

export function applyPreset(map, theme) {
  if (!MAP_PRESETS.includes(theme)) return;
  const { width, height, tiles } = map;
  const middle = Math.floor(width / 2);

  if (theme === 'dungeon' && width >= 12 && height >= 10) {
    const division = Math.max(5, Math.floor(height * .54));
    const left = Math.floor(middle / 2);
    const right = Math.min(width - 4, middle + 2);
    for (const row of tiles) row.fill('wall');
    const carve = (from, to, tool = 'room') => {
      for (const { x, y, tile } of planDungeon(map, from, to, tool, 'stone', 1, { wallSides: false })) tiles[y][x] = tile;
    };
    carve({ x: 1, y: division }, { x: width - 2, y: height - 2 });
    carve({ x: 1, y: 1 }, { x: middle - 1, y: division });
    carve({ x: middle + 1, y: 1 }, { x: width - 2, y: division });
    carve({ x: left, y: division - 1 }, { x: left, y: division + 1 }, 'corridor');
    carve({ x: right, y: division - 1 }, { x: right, y: division + 1 }, 'corridor');
    tiles[height - 1][middle] = 'stone';
    tiles[height - 2][middle] = 'stone';
    map.spawn = { x: middle, y: height - 1 };
    map.lighting = 'night';
    map.elevations = { [elevationKey(right, 2)]: 1, [elevationKey(right + 1, 2)]: 1 };
    map.elevationLinks = {
      [linkKey({ x: right, y: 3 }, { x: right, y: 2 })]: 'stairs',
      [linkKey({ x: right + 1, y: 3 }, { x: right + 1, y: 2 })]: 'ladder',
    };
    tiles[division + 1][left + 1] = 'rubble';
    tiles[division - 1][left - 1] = 'shallow-water';
    tiles[2][left] = 'grate';
    tiles[division + 1][right + 1] = 'pit';
    furnish(map, [
      ['arch', middle, height - 2], ['brazier', middle - 1, division + 1], ['lantern', right, division - 1],
      ['iron-gate', left, division, { name: 'Crypt gate', open: true }],
      ['pressure-plate', left, division - 1, { hidden: true, discoverable: true }],
      ['rune-trap', right, division, { hidden: true, discoverable: true }],
      ['bones', left, 3], ['sarcophagus', left - 1, 2, { locked: true, coins: 16 }],
      ['ornate-chest', right + 1, 4, { name: 'Watch vault coffer', items: ['potion-of-healing'], coins: 24 }],
      ['torch', right + 1, 3], ['lever', middle - 1, division + 2, { name: 'Crypt gate lever' }],
      ['noticeboard', middle + 1, division + 1, { name: 'Guard’s notice', text: 'Use the stair at the watch vault. Mind the marked stones underfoot.' }],
    ]);
    const lever = map.objects.find(object => object.type === 'lever');
    const gate = map.objects.find(object => object.type === 'iron-gate');
    if (lever && gate) lever.linkId = gate.id;
    return;
  }

  if (theme === 'dungeon') {
    room(map, 'stone', middle);
    map.lighting = 'night';
    furnish(map, [
      ['iron-gate', middle, height - 2, { open: true }],
      ['lantern', middle, height - 3],
      ['ornate-chest', 2, 2, { name: 'Vault coffer', items: ['potion-of-healing'] }],
      ['rune-trap', middle, 2, { hidden: true, discoverable: true }],
      ['lever', width - 3, height - 3, { name: 'Vault gate lever' }],
    ]);
    const gate = map.objects.find(object => object.type === 'iron-gate');
    const lever = map.objects.find(object => object.type === 'lever');
    if (gate && lever) lever.linkId = gate.id;
    return;
  }

  if (theme === 'tavern') {
    room(map, 'wood', middle);
    if (width < 14 || height < 12) {
      furnish(map, [
        ['wood-door', middle, height - 2, { name: 'Inn entrance', open: true }],
        ['round-table', 2, 2], ['candle', 2, 2], ['mug', 2, 2],
        ['chair', 2, 3],
        ...(width >= 8 ? [['bar-counter', width - 4, 2], ['stool', width - 4, 3], ['lantern', width - 3, 2]] : []),
        ['noticeboard', Math.min(width - 3, middle + 1), height - 3, { text: 'Room and supper: 5 sp.' }],
      ]);
      return;
    }
    furnish(map, [
      ['wood-door', middle, height - 2, { name: 'Inn entrance', open: true }],
      ['rug', middle - 1, height - 4, { rotation: 0 }],
      ['bar-counter', 2, 3], ['mug', 2, 3], ['feast', 3, 3],
      ['stool', 3, 4],
      ['round-table', width - 4, 4], ['candle', width - 4, 4], ['chair', width - 4, 5],
      ['chair', width - 5, 4, { rotation: 1 }], ['lantern', 2, 5], ['chest', width - 3, 2, { name: 'Travelers’ coffer', items: ['potion-of-healing', 'rope'], coins: 12 }],
      ['barrel', 2, height - 4], ['crate', 3, 2], ['bookshelf', width - 3, 3, { text: 'The innkeeper keeps journals for travelers heading north.' }],
      ['noticeboard', width - 3, height - 3, { text: 'Room and supper: 5 sp. Adventurers wanted at the old watchtower.' }],
      ['bed', width - 3, 5], ['bedroll', 2, height - 3], ['sack', 3, height - 4], ['banner', width - 4, 2],
      ['table', middle - 2, 5], ['feast', middle - 2, 5],
      ['chair', middle - 2, 6], ['chair', middle - 2, 4, { rotation: 2 }],
      ['round-table', middle + 2, height - 5], ['lantern', middle + 2, height - 5],
      ['stool', middle + 2, height - 4], ['stool', middle + 3, height - 5, { rotation: 3 }],
      ['banquet-table', middle - 1, 2], ['candle', middle - 1, 2], ['bench', middle - 1, 3],
      ['brazier', 2, height - 5], ['scroll', width - 5, 2, { text: 'A sketch marks a tunnel below the watchtower.' }],
    ]);
    return;
  }

  if (theme === 'crypt') {
    room(map, 'stone', middle);
    if (width < 10 || height < 9) {
      furnish(map, [
        ['iron-gate', middle, height - 2, { open: true }],
        ['altar', 2, 2, { text: 'The inscription remembers the keepers of the crypt.' }],
        ['brazier', 2, height - 3],
        ['bones', width - 3, 2],
      ]);
      return;
    }
    furnish(map, [
      ['iron-gate', middle, height - 2, { open: true }],
      ['pillar', 3, 4], ['pillar', width - 4, 4],
      ['brazier', 3, height - 3], ['brazier', width - 4, height - 3],
      ['sarcophagus', 2, 3, { items: ['potion-of-healing'], coins: 15, locked: true }],
      ['sarcophagus', width - 3, 3], ['altar', middle, 2, { text: 'The inscription reads: Only the lantern can guide the sleepers home.' }],
      ['spike-trap', middle - 1, height - 4, { hidden: true, discoverable: true }],
      ['lever', width - 3, height - 4, { name: 'Gate lever' }], ['bones', 3, 2], ['bones', width - 4, 3],
      ['magic-crystal', middle + 1, 2], ['urn', middle - 2, 3], ['gravestone', 2, height - 4],
      ['pressure-plate', middle + 1, 3], ['stairs', width - 3, 2, { rotation: 2 }],
    ]);
    const lever = map.objects.find(object => object.type === 'lever');
    const gate = map.objects.find(object => object.type === 'iron-gate');
    if (lever && gate) lever.linkId = gate.id;
    return;
  }

  const lane = Math.floor(height / 2);
  for (let x = 0; x < width; x += 1) tiles[lane][x] = 'road';
  map.spawn = { x: middle, y: height - 2 };
  for (let y = lane + 1; y <= map.spawn.y; y++) tiles[y][middle] = 'road';

  if (theme === 'forest-camp') {
    furnish(map, [
      ['tent', width < 9 ? 0 : 2, Math.max(0, lane - 3), { rotation: 1 }], ['tent', width < 9 ? width - 2 : width - 4, Math.max(0, lane - 3), { rotation: 1 }],
      ['campfire', middle, lane - 1], ['log', middle + 1, lane - 1, { rotation: 3 }],
      ['bedroll', middle - 1, lane + 1], ['crate', 2, lane + 1, { items: ['rations'], coins: 3 }],
      ['sack', width - 3, lane - 1], ['oak', 1, 2], ['pine', 1, 3], ['pine', width - 2, 2],
      ['pine', width - 2, height - 3], ['boulder', 2, height - 2], ['mushrooms', width - 3, height - 2],
      ['flowers', middle - 2, 1], ['bush', 1, height - 3], ['signpost', middle + 2, height - 2],
    ]);
    return;
  }

  const eastStall = width < 9 ? width - 2 : width - 4;
  furnish(map, [
    ['market-stall', 2, lane - 1], ['market-stall', eastStall, lane + 1, { rotation: 2 }],
    ['feast', 2, lane - 1], ['lantern', eastStall, lane + 1],
    ['cart', 2, lane + 1],
    ['well', middle, 2, { text: 'A copper plaque thanks the townsfolk for rebuilding the square.' }],
    ['noticeboard', middle + 2, lane + 1, { text: 'Weekly market, from dawn until the bells.' }],
    ['barrel', width - 3, 3], ['crate', 2, 2], ['oak', 1, 1], ['oak', width - 2, 1],
    ['fountain', width - 3, lane + 3], ['stool', 3, lane - 1], ['brazier', 2, height - 2],
    ['rug', width - 5, lane + 2], ['signpost', middle + 2, 2],
  ]);
}

export function furnishStarter(crossing, vault) {
  furnish(crossing, [
    ['signpost', 7, 13, { name: 'Crossing sign', text: 'Hollowwatch · North to the old signal vault. The watchkeeper keeps the crossing.' }],
    ['campfire', 9, 13], ['log', 9, 14, { name: 'Fireside log' }],
    ['chest', 7, 12, { name: 'Abandoned traveler’s chest', items: ['potion-of-healing'], coins: 6 }],
    ['lantern', 7, 6], ['chair', 7, 4], ['table', 8, 3], ['mug', 8, 3],
    ['barrel', 5, 3], ['crate', 5, 4], ['rug', 6, 5], ['banner', 9, 3],
    ['flowers', 10, 14],
  ]);
  furnish(vault, [
    ['brazier', 8, 12], ['brazier', 11, 12], ['altar', 11, 3, { text: 'A lantern is carved into the worn stone.' }],
    ['ornate-chest', 13, 4, { name: 'Signal keeper’s coffer', items: ['lantern-hooded', 'potion-of-healing'], coins: 32 }],
    ['urn', 7, 7], ['urn', 12, 7], ['bones', 8, 6], ['gravestone', 4, 8],
    ['rune-trap', 9, 6, { hidden: true, discoverable: true }], ['magic-crystal', 10, 4],
  ]);
}
