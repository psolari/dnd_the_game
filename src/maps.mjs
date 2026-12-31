import { deepWaterAt } from '../public/swimming.mjs';
import { propBlocks, propCovers, propOccludes, propTiles, propType } from '../public/prop-catalog.mjs';
import { gridWidth, spaceTiles } from '../public/creature-size.mjs';
import { ELEVATION_LINKS, ELEVATION_MAX, ELEVATION_MIN, elevationAt, elevationKey, elevationLinkAt, linkKey, linkSpansRise } from '../public/map-geometry.mjs';
import { actorLevel, isAirborne } from '../public/flight.mjs';
import { describeAirspace } from './airspace.mjs';
import { searchMovement } from './movement-search.mjs';
import { applyPreset, furnishStarter } from './map-prefabs.mjs';

export { elevationAt } from '../public/map-geometry.mjs';
export const TILE_TYPES = Object.freeze(['grass', 'stone', 'wood', 'wall', 'water', 'tree', 'road', 'sand', 'rubble', 'shallow-water', 'ice', 'pit', 'lava', 'grate', 'void']);

const symbols = {
  '.': 'grass', s: 'stone', w: 'wood', '#': 'wall', '~': 'water', T: 'tree', '=': 'road', ':': 'sand',
};

const blockedTiles = new Set(['wall', 'water', 'tree', 'pit', 'lava', 'void']);
const bridgeableTiles = new Set(['water', 'pit']);
const difficultTiles = new Set(['sand', 'rubble', 'ice', 'shallow-water']);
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
  return tile !== undefined && (!blockedTiles.has(tile) || (bridge && bridgeableTiles.has(tile)));
}

export function isWalkable(map, x, y, { swim = false } = {}) {
  const at = (map.objects ?? []).filter(object => propCovers(object, x, y));
  const bridge = at.some(object => propType(object.type)?.bridge);
  return (acceptsProp(map, x, y, bridge) || swim && tileAt(map, x, y) === 'water') && !at.some(propBlocks);
}

function walkableSpace(map, point, walkable) {
  const width = gridWidth(point);
  const east = point.x + width - 1, south = point.y + width - 1;
  for (const tile of spaceTiles(point)) {
    if (!walkable(tile.x, tile.y)) return false;
    if (tile.x < east && !supportsSpace(map, tile, { x: tile.x + 1, y: tile.y })) return false;
    if (tile.y < south && !supportsSpace(map, tile, { x: tile.x, y: tile.y + 1 })) return false;
  }
  return true;
}

export function isWalkableSpace(map, point, options) {
  return walkableSpace(map, point, (x, y) => isWalkable(map, x, y, options));
}

export function movementCost(map, x, y) {
  return difficultTiles.has(tileAt(map, x, y)) ? 10 : 5;
}

function permittedElevation(map, from, to) {
  const rise = Math.abs(elevationAt(map, from.x, from.y) - elevationAt(map, to.x, to.y));
  if (!rise) return true;
  return linkSpansRise(elevationLinkAt(map, from, to), rise);
}

function supportsSpace(map, from, to) {
  return elevationAt(map, from.x, from.y) === elevationAt(map, to.x, to.y)
    || (elevationLinkAt(map, from, to) !== 'ladder' && permittedElevation(map, from, to));
}

function traversable(map, from, to, walkable, allowBlockedStart) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if ((!allowBlockedStart && !walkable(from.x, from.y)) || !walkable(to.x, to.y) || (!dx && !dy)
    || Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
  if (!dx || !dy) return permittedElevation(map, from, to);
  const sameElevation = (x, y) => elevationAt(map, x, y) === elevationAt(map, from.x, from.y);
  return walkable(from.x + dx, from.y) && walkable(from.x, from.y + dy)
    && sameElevation(to.x, to.y) && sameElevation(from.x + dx, from.y) && sameElevation(from.x, from.y + dy);
}

function traverseSpace(map, from, to, size, walkable, allowBlockedStart) {
  const destination = { ...to, size };
  const origin = { ...from, size };
  if (gridWidth(origin) === 1) return traversable(map, from, to, walkable, allowBlockedStart);
  if (!walkableSpace(map, destination, walkable) || (!allowBlockedStart && !walkableSpace(map, origin, walkable))) return false;
  return spaceTiles(origin).every(tile => traversable(map, tile,
    { x: tile.x + to.x - from.x, y: tile.y + to.y - from.y }, walkable, allowBlockedStart));
}

export function canTraverse(map, from, to, { fromSeat = false, size = from.size, swim = false } = {}) {
  return traverseSpace(map, from, to, size, (x, y) => isWalkable(map, x, y, { swim }), fromSeat);
}

function cellStepMovement(map, from, to, difficult, swim, nativeSwim) {
  const rise = Math.abs(elevationAt(map, from.x, from.y) - elevationAt(map, to.x, to.y));
  const ladder = rise > 0 && elevationLinkAt(map, from, to) === 'ladder';
  const climbing = ladder ? rise * 10 : 0;
  const elevation = ladder ? 0 : Math.max(0, rise - 1) * 5;
  const terrain = difficult?.has(to.y * map.width + to.x) ? 10 : movementCost(map, to.x, to.y);
  const swimming = swim && !nativeSwim && deepWaterAt(map, to.x, to.y) ? 5 : 0;
  return { cost: terrain + climbing + elevation + swimming, difficult: terrain - 5, climbing, elevation, swimming };
}

export function stepMovement(map, from, to, { prone = false, size = from.size, difficult, swim = false, nativeSwim = false } = {}) {
  let most;
  for (const tile of spaceTiles({ ...from, size })) {
    const step = cellStepMovement(map, tile, { x: tile.x + to.x - from.x, y: tile.y + to.y - from.y }, difficult, swim, nativeSwim);
    if (!most || step.cost > most.cost) most = step;
  }
  const crawling = prone ? 5 : 0;
  return { ...most, cost: most.cost + crawling, crawling };
}

export function stepCost(map, from, to, options) {
  return stepMovement(map, from, to, options).cost;
}

export function paintElevation(map, tiles, height) {
  if (!Number.isInteger(height) || height < ELEVATION_MIN || height > ELEVATION_MAX) {
    throw new Error(`Elevation must be between ${ELEVATION_MIN * 5} and ${ELEVATION_MAX * 5} feet, in 5-foot steps.`);
  }
  if (tiles.some(({ x, y }) => tileAt(map, x, y) === undefined)) throw new Error('Choose tiles on this map.');
  let changed = false;
  for (const { x, y } of tiles) {
    if (elevationAt(map, x, y) === height) continue;
    const elevations = map.elevations ??= {};
    const key = elevationKey(x, y);
    if (height === 0) delete elevations[key];
    else elevations[key] = height;
    changed = true;
  }
  return changed;
}

export function setElevationLink(map, from, to, type) {
  if (!from || !to || tileAt(map, from.x, from.y) === undefined || tileAt(map, to.x, to.y) === undefined
    || Math.abs(to.x - from.x) + Math.abs(to.y - from.y) !== 1) {
    throw new Error('Choose two adjacent squares sharing an edge.');
  }
  const key = linkKey(from, to);
  if (type === null || type === 'remove') {
    if (!Object.hasOwn(map.elevationLinks ?? {}, key)) return false;
    delete map.elevationLinks[key];
    return true;
  }
  if (!ELEVATION_LINKS.includes(type)) throw new Error('Choose stairs, a ladder, or a slope.');
  if (!acceptsProp(map, from.x, from.y) || !acceptsProp(map, to.x, to.y)) throw new Error('Both ends need a walkable floor.');
  const rise = Math.abs(elevationAt(map, from.x, from.y) - elevationAt(map, to.x, to.y));
  if (!linkSpansRise(type, rise)) {
    throw new Error('Change one tile’s elevation first. Slopes span 5 feet, stairs 5 or 10 feet, and ladders can span any height.');
  }
  if (map.elevationLinks?.[key] === type) return false;
  (map.elevationLinks ??= {})[key] = type;
  return true;
}

export function findPath(map, from, to, isOccupied = () => false, allowBlockedStart = false, options = {}) {
  return groundSearch(map, from, to, isOccupied, allowBlockedStart, options);
}

export function reachableGround(map, from, budget, isOccupied, allowBlockedStart, options = {}) {
  return groundSearch(map, from, null, isOccupied, allowBlockedStart, { ...options, budget });
}

function groundSearch(map, from, to, isOccupied, allowBlockedStart, { prone = false, difficult, budget, allowStep, extra = 0, swim = false, nativeSwim = false, allowCost }) {
  const keyOf = (x, y) => y * map.width + x;
  const props = (map.objects ?? []).filter(object => propBlocks(object) || propType(object.type)?.bridge);
  const covers = filter => new Set(props.filter(filter).flatMap(propTiles).map(({ x, y }) => keyOf(x, y)));
  const blocked = covers(propBlocks);
  const bridges = covers(object => propType(object.type).bridge);
  const walkable = (x, y) => !blocked.has(keyOf(x, y))
    && (acceptsProp(map, x, y, bridges.has(keyOf(x, y))) || swim && tileAt(map, x, y) === 'water');
  const { size } = from;
  if (!allowBlockedStart && !walkableSpace(map, from, walkable)) return [];
  if (to && (!walkableSpace(map, { ...to, size }, walkable) || isOccupied(to.x, to.y))) return [];
  return searchMovement(map, from, to, {
    budget,
    estimate: to ? ({ x, y }) => 5 * Math.max(Math.abs(to.x - x), Math.abs(to.y - y)) : undefined,
    *neighbors(current) {
      const atStart = current.x === from.x && current.y === from.y;
      for (const [dx, dy] of neighborOffsets) {
        const x = current.x + dx, y = current.y + dy;
        const next = { x, y };
        if (isOccupied(x, y) || (gridWidth(from) > 1 && dx && dy && (isOccupied(x, current.y) || isOccupied(current.x, y)))) continue;
        if (!traverseSpace(map, current, next, size, walkable, allowBlockedStart && atStart)) continue;
        if (allowStep && !allowStep(current, next)) continue;
        const cost = stepCost(map, current, next, { size, prone, difficult, swim, nativeSwim }) + extra;
        if (!allowCost || allowCost(next, current.cost + cost)) yield { point: next, cost };
      }
    },
  });
}

export const sightObstacleHeight = tile => tile === 'wall' ? 1.05 : tile === 'tree' ? 2.35 : 0;

export function hasLineOfSight(map, from, to, {
  ignoreObjectId, fromSeat, allowOpaqueTarget = false, obstacles, fromHeight, toHeight, airspace, checkRoofs = false,
  architectureOnly = false,
} = {}) {
  const keyOf = (x, y) => y * map.width + x;
  const fromAir = isAirborne(from);
  const toAir = isAirborne(to);
  const fromEye = fromHeight ?? actorLevel(map, from) + (fromAir ? .60 : .75);
  const toEye = toHeight ?? actorLevel(map, to) + (toAir ? .60 : .75);
  const architecturalAirspace = fromAir || toAir || checkRoofs ? airspace ?? describeAirspace(map) : null;
  const eyeAt = progress => fromEye + (toEye - fromEye) * progress;
  const roofBlocks = (x, y, enter, exit) => architecturalAirspace?.crossesRoof(x, y, eyeAt(enter), eyeAt(exit));
  const props = obstacles ? [] : (map.objects ?? []).filter(object => object.id !== ignoreObjectId && propOccludes(object)
    && (!architectureOnly || propType(object.type)?.interaction === 'door'));
  const opaque = (x, y, progress, endpoint = false) => {
    const tile = tileAt(map, x, y);
    if (tile === undefined) return true;
    if (allowOpaqueTarget && !toAir && x === to.x && y === to.y) return false;
    const terrainHeight = elevationAt(map, x, y);
    const eye = eyeAt(progress);
    const wallHeight = architectureOnly && tile !== 'wall' ? 0 : sightObstacleHeight(tile);
    if (wallHeight && (endpoint || eye < terrainHeight + wallHeight)) return true;
    if (!architectureOnly && eye < terrainHeight) return true;
    return !(fromSeat && x === from.x && y === from.y) && (endpoint || eye < terrainHeight + 1.55)
      && (obstacles ? obstacles.has(keyOf(x, y)) : props.some(object => propCovers(object, x, y)));
  };
  if (opaque(from.x, from.y, 0, !fromAir) || opaque(to.x, to.y, 1, !toAir)) return false;

  let { x, y } = from;
  const width = Math.abs(to.x - x);
  const height = Math.abs(to.y - y);
  const dx = Math.sign(to.x - x);
  const dy = Math.sign(to.y - y);
  let crossedX = 0;
  let crossedY = 0;
  let enter = 0;

  // Walk the cells crossed by a ray joining the centers of the two tiles.
  while (crossedX < width || crossedY < height) {
    const nextBoundary = (2 * crossedX + 1) * height - (2 * crossedY + 1) * width;
    const progress = nextBoundary <= 0 ? (crossedX + .5) / width : (crossedY + .5) / height;
    if (roofBlocks(x, y, enter, progress)) return false;
    enter = progress;
    if (nextBoundary === 0 && opaque(x + dx, y, progress) && opaque(x, y + dy, progress)) return false;
    if (nextBoundary <= 0) {
      x += dx;
      crossedX += 1;
    }
    if (nextBoundary >= 0) {
      y += dy;
      crossedY += 1;
    }
    const exit = Math.min(width ? (crossedX + .5) / width : 1, height ? (crossedY + .5) / height : 1, 1);
    if (opaque(x, y, toEye < fromEye ? exit : progress)) return false;
  }

  return !roofBlocks(x, y, enter, 1);
}
export function hasSpaceLineOfSight(map, from, to, { reach = Infinity, ...options } = {}) {
  const height = Math.abs(actorLevel(map, from) - actorLevel(map, to));
  if (height * 5 > reach) return false;
  const targets = spaceTiles(to);
  return spaceTiles(from).some(source => targets.some(target =>
    Math.max(Math.abs(source.x - target.x), Math.abs(source.y - target.y)) * 5 <= reach
      && hasLineOfSight(map, { ...source, altitude: from.altitude }, { ...target, altitude: to.altitude }, options)));
}
