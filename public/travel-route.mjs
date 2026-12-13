import { propTiles, propType } from './prop-catalog.mjs';

export const TRAVEL_BLUEPRINTS = Object.freeze([
  ['forest-road', 'Forest road'], ['mountain-pass', 'Mountain pass'],
  ['desert-track', 'Desert track'], ['underpass', 'Stone underpass'],
  ['map', 'Repeat an existing map'],
]);

export const TRAVEL_PADDING = 2;
const PROJECTION_DELAY = 300;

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
  const anchor = travel.paceChangedAt ?? travel.startedAt;
  const elapsed = travel.startedAt == null ? 0 : Math.max(0, now - anchor) / 1000;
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

function shiftCells(target, cells, offset, height) {
  for (const [key, value] of Object.entries(cells ?? {})) {
    // Cell keys have one point. Elevation connections have two.
    const points = key.split(':').map(point => {
      const [x, y] = point.split(',').map(Number);
      return { x, y: y + offset };
    });
    if (points.every(({ y }) => y >= 0 && y < height)) {
      target[points.map(({ x, y }) => `${x},${y}`).join(':')] = value;
    }
  }
  return target;
}

function repeatObjects(scene, recipe, cycle, offset) {
  const ids = new Map();
  const objects = recipe.objects.flatMap((template, index) => {
    const id = cycle === 0 ? template.id : `${scene.id}-repeat-${recipe.windowStart}-${cycle}-${index}`;
    const object = { ...template, id, y: template.y + offset };
    if (!propTiles(object).every(({ y }) => y >= 0 && y < scene.height)) return [];
    ids.set(template.id, id);
    return [object];
  });
  for (const object of objects) {
    if (object.linkId) {
      const linkId = ids.get(object.linkId);
      if (linkId) object.linkId = linkId;
      else delete object.linkId;
    }
    if (object.trigger) {
      const effects = object.trigger.effects.flatMap(effect => {
        const targetId = ids.get(effect.targetId);
        return targetId ? [{ ...effect, targetId }] : [];
      });
      if (effects.length) object.trigger = { ...object.trigger, effects };
      else {
        delete object.trigger;
        delete object.triggerFired;
      }
    }
  }
  scene.objects.push(...objects);
}

function repeatEditedWindow(scene, recipe) {
  const period = recipe.tiles.length;
  const first = scene.travelRowOffset - recipe.windowStart;
  const last = first + scene.height;
  const { elevations, roofOverrides, elevationLinks } = recipe;
  for (let cycle = Math.floor(first / period); cycle * period < last; cycle++) {
    const offset = cycle * period - first;
    for (const [y, row] of recipe.tiles.entries()) {
      if (y + offset >= 0 && y + offset < scene.height) scene.tiles[y + offset] = [...row];
    }
    shiftCells(scene.elevations, elevations, offset, scene.height);
    shiftCells(scene.roofOverrides, roofOverrides, offset, scene.height);
    shiftCells(scene.elevationLinks, elevationLinks, offset, scene.height);
    repeatObjects(scene, recipe, cycle, offset);
  }
  return scene;
}

export function materializeRoute(map, distance, padding = 0) {
  const route = map.travel;
  const height = map.height + padding * 2;
  const travelRowOffset = -distance - padding;
  const spawn = { ...route.spawn, y: route.spawn.y + padding };
  if (route.recipe?.windowStart != null) {
    return repeatEditedWindow({ ...map, height, tiles: Array(height), objects: [], elevations: {},
      roofOverrides: {}, elevationLinks: {}, spawn, travelRowOffset }, route.recipe);
  }

  const tiles = Array.from({ length: height }, (_, y) =>
    Array.from({ length: map.width }, (_, x) => roadsideTile(route, x, y + travelRowOffset)));
  const objects = [];
  const elevations = {};

  for (let y = 0; y < height; y++) {
    const worldY = y + travelRowOffset;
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

  return { ...map, height, tiles, objects, elevations, roofOverrides: {}, elevationLinks: {}, spawn, travelRowOffset };
}

export function travelScenery(map) {
  const padding = TRAVEL_PADDING;
  if (!map.travel.projected) return materializeRoute(map, -map.travelRowOffset, padding);

  const leading = map.travel.leadingRow;
  const height = map.height + padding * 2;
  const padRows = (rows, fill, first) => Array.from({ length: height }, (_, y) =>
    rows?.[y - padding] ?? (y === padding - 1 ? first : undefined) ?? Array(map.width).fill(fill));
  const elevations = shiftCells({}, map.elevations, padding, height);
  const roofOverrides = shiftCells({}, map.roofOverrides, padding, height);
  const elevationLinks = shiftCells({}, map.elevationLinks, padding, height);
  for (const [x, value] of Object.entries(leading?.elevations ?? {})) elevations[`${x},${padding - 1}`] = value;
  for (const [x, value] of Object.entries(leading?.roofOverrides ?? {})) roofOverrides[`${x},${padding - 1}`] = value;
  shiftCells(elevationLinks, leading?.elevationLinks, padding - 1, height);
  return { ...map, height,
    tiles: padRows(map.tiles, 'unseen', leading?.tiles), visibility: padRows(map.visibility, 0, leading?.visibility),
    elevations, roofOverrides, elevationLinks,
    objects: [...(map.objects ?? []).map(object => ({ ...object, y: object.y + padding })),
      ...(leading?.objects ?? []).map(object => ({ ...object, y: padding - 1 }))],
    spawn: { ...map.spawn, y: map.spawn.y + padding }, travelRowOffset: map.travelRowOffset - padding };
}

export function travelSightLevels(scenery, previous, next) {
  const { width, height, visibility, travelRowOffset } = scenery;
  const levels = new Uint8Array(width * height * 3);
  const rowAt = (view, worldRow) => {
    if (!view) return undefined;
    const row = worldRow - view.travelRowOffset;
    return row === -1 ? view.travel.leadingRow?.visibility : view.visibility?.[row];
  };
  const channel = level => Math.round(level * 255 / 4);
  for (let y = 0; y < height; y++) {
    const before = rowAt(previous, y + travelRowOffset);
    const after = rowAt(next, y + travelRowOffset);
    for (let x = 0; x < width; x++) {
      const current = visibility[y][x];
      const index = (y * width + x) * 3;
      levels[index] = channel(current);
      levels[index + 1] = channel(before?.[x] ?? current);
      levels[index + 2] = channel(after?.[x] ?? current);
    }
  }
  return levels;
}

export function createTravelPlayback() {
  const slices = [];
  let distance;
  let lastFrame;
  let previousView;

  function advance(now) {
    const { projectedAt, pace } = slices.at(-1).travel;
    // Keep the playhead continuous and cap it at authorized scenery.
    distance = Math.min(projectedAt + 1, distance + Math.max(0, now - lastFrame) / 1000 * pace);
    lastFrame = Math.max(lastFrame, now);
  }

  return {
    receive(map, now) {
      const { projectedAt, sampledAt, pace } = map.travel;
      const previous = slices.at(-1)?.travel;
      if (!previous) {
        distance = travelDistance(map.travel, sampledAt) - PROJECTION_DELAY / 1000 * pace;
        lastFrame = now;
      } else {
        if (projectedAt < previous.projectedAt || sampledAt < previous.sampledAt) return;
        if (pace !== previous.pace) advance(now);
        if (projectedAt === previous.projectedAt) slices.pop();
      }
      slices.push(map);
    },

    frame(now) {
      advance(now);
      while (slices.length > 1 && distance >= slices[0].travel.projectedAt + 1) {
        previousView = slices.shift();
        distance = Math.max(distance, slices[0].travel.projectedAt);
      }
      const map = slices[0];
      return { map, moving: true, shift: Math.max(0, distance - map.travel.projectedAt),
        previous: previousView, next: slices[1] };
    },
  };
}

export function travelFrame(map, now = Date.now(), cachedWindow) {
  const route = map?.travel;
  if (route?.startedAt == null) return { map, moving: false, shift: 0, window: null };

  const distance = travelDistance(route, now);
  // In restricted views, the server sends each visible slice as the party reaches it.
  const whole = route.projected ? route.projectedAt : Math.floor(distance);
  const window = `${map.id}:${route.startedAt}:${route.pace}:${whole}`;
  const scene = window === cachedWindow ? null : route.projected ? map : materializeRoute(map, whole);
  return { map: scene, moving: true, shift: Math.max(0, Math.min(1, distance - whole)), window };
}
