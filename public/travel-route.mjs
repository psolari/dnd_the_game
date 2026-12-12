import { propTiles, propType } from './prop-catalog.mjs';

export const TRAVEL_BLUEPRINTS = Object.freeze([
  ['forest-road', 'Forest road'], ['mountain-pass', 'Mountain pass'],
  ['desert-track', 'Desert track'], ['underpass', 'Stone underpass'],
  ['map', 'Repeat an existing map'],
]);

const bands = {
  'forest-road': ['road', 'grass', 'tree'],
  'mountain-pass': ['stone', 'grass', 'wall'],
  'desert-track': ['road', 'sand', 'stone'],
  underpass: ['stone', 'stone', 'wall'],
};

const modulo = (value, size) => ((value % size) + size) % size;

function noise(seed, x, y) {
  let code = seed ^ Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y, 0x85ebca6b);
  code = Math.imul(code ^ code >>> 16, 0x7feb352d);
  code = Math.imul(code ^ code >>> 15, 0x846ca68b);
  return ((code ^ code >>> 16) >>> 0) / 4294967296;
}

export function travelDistance(travel, now = Date.now()) {
  const elapsed = travel.startedAt == null ? 0 : Math.max(0, now - travel.startedAt) / 1000;
  return (travel.distance ?? 0) + elapsed * travel.pace;
}

function roadsideTile(route, x, worldY) {
  const lateral = Math.abs(x - route.pathX);
  if (route.recipe) {
    if (lateral <= 1) return route.recipe.tiles[modulo(worldY, route.recipe.tiles.length)][x] === 'stone' ? 'stone' : 'road';
    return route.recipe.tiles[modulo(worldY, route.recipe.tiles.length)][x];
  }

  const [road, margin, obstacle] = bands[route.blueprint] ?? bands['forest-road'];
  const patch = noise(route.seed, x, worldY);
  const section = noise(route.seed, x < route.pathX ? 1 : 2, Math.floor(worldY / 7));
  if (lateral <= 1) return road;
  if (route.blueprint === 'underpass') {
    const edge = 3 + Math.floor(section * 3);
    return lateral >= edge ? obstacle : margin;
  }
  if (route.blueprint === 'desert-track' && lateral > 2 && section > 0.65 && patch < 0.12) return obstacle;
  return lateral > 2 && patch < 0.13 + section * 0.62 ? obstacle : margin;
}

function roadsideProps(route, worldY) {
  if (route.recipe) return route.recipe.props[modulo(worldY, route.recipe.tiles.length)] ?? [];
  const pick = noise(route.seed, 46, worldY);
  if (pick > 0.12) return [];
  const x = route.pathX + (noise(route.seed, 47, worldY) > 0.5 ? 2 : -2);
  const decor = {
    'forest-road': ['bush', 'flowers', 'boulder', 'mushrooms'],
    'mountain-pass': ['boulder', 'pine', 'flowers', 'boulder'],
    'desert-track': ['boulder', 'boulder', 'bush', 'boulder'],
    underpass: ['boulder', 'bones', 'brazier', 'mushrooms'],
  };
  const choices = decor[route.blueprint] ?? decor['forest-road'];
  return [{ x, type: choices[Math.floor(noise(route.seed, 48, worldY) * choices.length)], rotation: 0 }];
}

export function materializeRoute(map, distance) {
  const route = map.travel;
  const tiles = Array.from({ length: map.height }, (_, y) =>
    Array.from({ length: map.width }, (_, x) => roadsideTile(route, x, y - distance)));
  const objects = [];
  const elevations = {};

  for (let y = 0; y < map.height; y++) {
    const worldY = y - distance;
    if (route.recipe?.elevations) {
      const sourceY = modulo(worldY, route.recipe.tiles.length);
      for (let x = 0; x < map.width; x++) {
        if (Math.abs(x - route.pathX) <= 1) continue;
        const elevation = route.recipe.elevations[`${x},${sourceY}`];
        if (elevation) elevations[`${x},${y}`] = elevation;
      }
    }
    const decoration = roadsideProps(route, worldY);
    for (const [index, prop] of decoration.entries()) {
      if (!propType(prop.type)) continue;
      const { x, type, rotation = 0 } = prop;
      const kind = propType(type);
      const object = {
        id: `${map.id}-roadside-${worldY}-${index}`, type, x, y, rotation,
        name: kind.name, lit: kind.interaction === 'light',
      };
      if (propTiles(object).every(cell => {
        const tile = tiles[cell.y]?.[cell.x];
        return tile && !['wall', 'water', 'tree', 'pit', 'chasm', 'lava'].includes(tile)
          && Math.abs(cell.x - route.pathX) > 1;
      })) objects.push(object);
    }
  }

  return { ...map, tiles, objects, elevations, spawn: { ...route.spawn }, travelRowOffset: -distance };
}

export function travelFrame(map, now = Date.now(), cachedWindow) {
  const route = map?.travel;
  if (route?.startedAt == null) return { map, moving: false, shift: 0, window: null };

  const distance = travelDistance(route, now);
  // In restricted views, the server sends each visible slice as the party reaches it.
  const whole = route.projected ? route.projectedAt : Math.floor(distance);
  const window = `${map.id}:${route.startedAt}:${whole}`;
  const scene = window === cachedWindow ? null : route.projected ? map : materializeRoute(map, whole);
  return { map: scene, moving: true, shift: Math.max(0, Math.min(1, distance - whole)), window };
}
