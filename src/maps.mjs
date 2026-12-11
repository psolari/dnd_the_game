import { propBlocks, propCovers, propOccludes, propTiles, propType } from '../public/prop-catalog.mjs';
import { applyPreset, furnishStarter } from './map-prefabs.mjs';

export const TILE_TYPES = Object.freeze(['grass', 'stone', 'wood', 'wall', 'water', 'tree', 'road', 'sand']);

const symbols = {
  '.': 'grass', s: 'stone', w: 'wood', '#': 'wall', '~': 'water', T: 'tree', '=': 'road', ':': 'sand',
};

const blockedTiles = new Set(['wall', 'water', 'tree']);
const opaqueTiles = new Set(['wall', 'tree']);
const tilesByTheme = {
  grass: 'grass', forest: 'grass', meadow: 'grass', stone: 'stone', dungeon: 'stone',
  wood: 'wood', tavern: 'wood', sand: 'sand', desert: 'sand',
};

const neighborOffsets = [
  [0, -1], [-1, 0], [1, 0], [0, 1],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
];

const crossingRows = [
  'TT..T.T..T..T:~~~:.TTT',
  'T.TT........TT~~~:.T.T',
  'TT.T########.T:~~~:.T.',
  '.TT.#wwwwww#TT:~~~:..T',
  'T.T.wwwwwwww..T:~~~:TT',
  'TTT.#wwwwwwTT..T~~~:.T',
  'T...###ww###.TT.:~~:sT',
  '.TTT.sssssss..TT:~~:ss',
  'T...sws==swsTT.T:~~:TT',
  'TTT..ss==ssws..:~~~:T.',
  '.TT.wss==s======www===',
  '...Tw.s==ss....:www.T.',
  'TTT.ssT==s.ssss~~~:.TT',
  'T..T.sT==s..sss~~:.T.T',
  '.TT.T..==.TT..:~~:T..T',
  'T.TT.T.==.T..T~~~:T.TT',
  'TTT.T..==.T.TT~~:T.T..',
  'TT.T.T.==...T:~~:TT.TT',
];

const vaultRows = [
  '..T...T.......T.T.TT',
  'TT################T.',
  '..#ssssssssssssss#.T',
  'T.#sww#wsssw#wwss#..',
  'T.#swwss###sswwss#.T',
  '.T##wws#sss#swws##T.',
  '..#s###s===ss###s#..',
  'T.#wwwws===ss#####.T',
  '..#wwwws===sswwww#..',
  '.T#####s===sswwww#..',
  '..#s###s===ss#####T.',
  'T.#ssw#s===sswwss#..',
  '..#sswws===s#wwss#.T',
  'TT#####s===s######TT',
  'T.TT...#===#...T.T.T',
  'TT..T..s===s..T.T.TT',
];

function loadBlueprint(id, name, rows, spawn) {
  const width = rows[0].length;
  const tiles = rows.map(row => Array.from(row, symbol => symbols[symbol]));
  if (tiles.some(row => row.length !== width || row.some(tile => !tile))) {
    throw new Error(`Invalid map blueprint: ${name}`);
  }

  const map = { id, name, width, height: rows.length, tiles, spawn, objects: [] };
  if (!isWalkable(map, spawn.x, spawn.y)) throw new Error(`Blocked spawn on ${name}`);
  return map;
}

export function createMap({ id, name, width, height, theme = 'grass' }) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error('Map dimensions must be positive integers.');
  }

  const tile = Object.hasOwn(tilesByTheme, theme) ? tilesByTheme[theme] : 'grass';
  const tiles = Array.from({ length: height }, () => Array(width).fill(tile));
  const spawn = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const map = { id, name, width, height, tiles, spawn, objects: [] };
  applyPreset(map, theme);
  return map;
}

export function createStarterCampaign() {
  const crossing = loadBlueprint('hollowwatch-crossing', 'Hollowwatch Crossing', crossingRows, { x: 8, y: 14 });
  const vault = loadBlueprint('lantern-vault', 'The Lantern Vault', vaultRows, { x: 9, y: 14 });
  furnishStarter(crossing, vault);
  const placements = [
    {
      mapId: crossing.id, x: 9, y: 10, name: 'Watchkeeper Iona', kind: 'npc', monsterId: 'commoner',
      color: '#d6a953', hidden: false,
      notes: 'Iona asks the party to recover the brass signal lantern from the vault. She has disabled the watch signal to spare nearby farms from raiders, and regrets leaving travelers in the dark.',
    },
    {
      mapId: crossing.id, x: 11, y: 11, name: 'Briar Scout', kind: 'enemy', monsterId: 'goblin-warrior',
      color: '#c76d52', hidden: false,
      notes: 'The scout is testing the watchkeeper’s patience. They may parley if offered safe passage. Start combat with the party and this scout for a short training encounter.',
    },
    {
      mapId: crossing.id, x: 14, y: 12, name: 'Briar Hound', kind: 'enemy', monsterId: 'wolf',
      color: '#ad6a79', hidden: true,
      notes: 'Reveal the hound if the party approaches the riverbank or the scout calls for help.',
    },
    {
      mapId: crossing.id, x: 19, y: 9, name: 'Bridge Lookout', kind: 'enemy', monsterId: 'bandit',
      color: '#9e6658', hidden: true,
      notes: 'The lookout watches the east end of the wooden bridge. They know the lantern is below the old keep.',
    },
    {
      mapId: vault.id, x: 8, y: 8, name: 'Fallen Lamplighter', kind: 'enemy', monsterId: 'skeleton',
      color: '#ad7866', hidden: true,
      notes: 'Reveal the lamplighter when someone enters the main hall. It raises a hand in warning before attacking.',
    },
    {
      mapId: vault.id, x: 10, y: 5, name: 'Ashen Sentinel', kind: 'enemy', monsterId: 'skeleton',
      color: '#ac706a', hidden: true,
      notes: 'The sentinel protects an empty plinth. The brass signal lantern lies in the cabinet to its east. A character can search the room with an Investigation check.',
    },
  ];
  return { name: 'The Hollowwatch Crossing', mapId: crossing.id, maps: [crossing, vault], placements };
}

function tileAt(map, x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return undefined;
  return map.tiles[y]?.[x];
}

export function acceptsProp(map, x, y, bridge = false) {
  const tile = tileAt(map, x, y);
  return tile !== undefined && (!blockedTiles.has(tile) || (bridge && tile === 'water'));
}

export function isWalkable(map, x, y) {
  const at = (map.objects ?? []).filter(object => propCovers(object, x, y));
  const bridge = at.some(object => propType(object.type)?.bridge);
  return acceptsProp(map, x, y, bridge) && !at.some(propBlocks);
}

export function movementCost(map, x, y) {
  return tileAt(map, x, y) === 'sand' ? 10 : 5;
}

export function findPath(map, from, to, isOccupied = () => false, allowBlockedStart = false) {
  const keyOf = (x, y) => y * map.width + x;
  const props = (map.objects ?? []).filter(object => propBlocks(object) || propType(object.type)?.bridge);
  const covers = (filter) => new Set(props.filter(filter).flatMap(propTiles).map(({ x, y }) => keyOf(x, y)));
  const blocked = covers(propBlocks);
  const bridges = covers(object => propType(object.type).bridge);
  const walkable = (x, y) => acceptsProp(map, x, y, bridges.has(keyOf(x, y))) && !blocked.has(keyOf(x, y));
  if ((!allowBlockedStart && !walkable(from.x, from.y)) || !walkable(to.x, to.y)) return [];
  if ((from.x === to.x && from.y === to.y) || isOccupied(to.x, to.y)) return [];

  const estimatedRemainingCost = (x, y) => 5 * Math.max(Math.abs(to.x - x), Math.abs(to.y - y));
  const start = keyOf(from.x, from.y);
  const goal = keyOf(to.x, to.y);
  const costs = new Map([[start, 0]]);
  const previous = new Map();
  const frontier = [{ ...from, key: start, cost: 0, estimate: estimatedRemainingCost(from.x, from.y) }];

  while (frontier.length) {
    let best = 0;
    for (let index = 1; index < frontier.length; index += 1) {
      if (frontier[index].estimate < frontier[best].estimate) best = index;
    }
    const [current] = frontier.splice(best, 1);
    if (current.cost !== costs.get(current.key)) continue;

    if (current.key === goal) {
      const path = [];
      for (let key = goal; key !== start; key = previous.get(key)) {
        path.push({ x: key % map.width, y: Math.floor(key / map.width) });
      }
      return path.reverse();
    }

    for (const [dx, dy] of neighborOffsets) {
      const x = current.x + dx;
      const y = current.y + dy;
      if (!walkable(x, y) || isOccupied(x, y)) continue;
      if (dx && dy && (!walkable(x, current.y) || !walkable(current.x, y))) continue;

      const key = keyOf(x, y);
      const cost = current.cost + movementCost(map, x, y);
      if (cost >= (costs.get(key) ?? Infinity)) continue;
      costs.set(key, cost);
      previous.set(key, current.key);
      frontier.push({ x, y, key, cost, estimate: cost + estimatedRemainingCost(x, y) });
    }
  }

  return [];
}

export function hasLineOfSight(map, from, to, { ignoreObjectId, fromSeat } = {}) {
  const obstacles = (map.objects ?? []).filter(object => object.id !== ignoreObjectId && propOccludes(object));
  const opaque = (x, y) => {
    const tile = tileAt(map, x, y);
    return tile === undefined || opaqueTiles.has(tile)
      || (!(fromSeat && x === from.x && y === from.y) && obstacles.some(object => propCovers(object, x, y)));
  };
  if (opaque(from.x, from.y) || opaque(to.x, to.y)) return false;

  let { x, y } = from;
  const width = Math.abs(to.x - x);
  const height = Math.abs(to.y - y);
  const dx = Math.sign(to.x - x);
  const dy = Math.sign(to.y - y);
  let crossedX = 0;
  let crossedY = 0;

  // Walk the cells crossed by a ray joining the centers of the two tiles.
  while (crossedX < width || crossedY < height) {
    const nextBoundary = (2 * crossedX + 1) * height - (2 * crossedY + 1) * width;
    if (nextBoundary === 0 && opaque(x + dx, y) && opaque(x, y + dy)) return false;
    if (nextBoundary <= 0) {
      x += dx;
      crossedX += 1;
    }
    if (nextBoundary >= 0) {
      y += dy;
      crossedY += 1;
    }
    if (opaque(x, y)) return false;
  }

  return true;
}
