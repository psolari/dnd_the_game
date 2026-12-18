import { elevationAt } from '../public/map-geometry.mjs';
import { actorLevel } from '../public/flight.mjs';
import { describeAirspace } from './airspace.mjs';
import { hasLineOfSight } from './maps.mjs';

const eyeHeight = .6;
const tolerance = 1e-7;
const coordinates = (map, point) => [point.x, point.y, actorLevel(map, point)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Return the interval of a sight ray inside a sphere, in units of ray length.
function intersects(from, direction, lengthSquared, center, radius) {
  const relative = from.map((value, axis) => value - center[axis]);
  const offsetSquared = dot(relative, relative) - radius ** 2;
  if (!lengthSquared) return offsetSquared <= tolerance ? [0, 0] : undefined;
  const approach = dot(relative, direction);
  const discriminant = approach ** 2 - lengthSquared * offsetSquared;
  if (discriminant < -tolerance) return;
  const root = Math.sqrt(Math.max(0, discriminant));
  const enter = Math.max(0, (-approach - root) / lengthSquared);
  const exit = Math.min(1, (-approach + root) / lengthSquared);
  if (exit >= enter - tolerance) return [enter, exit];
}

export function obscurementSurfaceCell(map, area, x, y, airspace = describeAirspace(map)) {
  const { x: cx, y: cy, elevation: origin, radius } = area.obscurement;
  const terrain = map.tiles[y]?.[x];
  if (!terrain || ['wall', 'tree', 'void', 'unseen'].includes(terrain)) return;
  const elevation = elevationAt(map, x, y);
  if (5 * Math.hypot(x - cx, y - cy, elevation - origin) > radius + tolerance) return;
  if (!hasLineOfSight(map, { x: cx, y: cy, altitude: origin }, { x, y }, { checkRoofs: true, airspace })) return;
  return { x, y, elevation };
}

export function obscurementSurface(map, area) {
  const { x: cx, y: cy, radius } = area.obscurement;
  const limit = radius / 5;
  const airspace = describeAirspace(map);
  const cells = [];
  for (let y = Math.max(0, cy - limit); y <= Math.min(map.height - 1, cy + limit); y++) {
    for (let x = Math.max(0, cx - limit); x <= Math.min(map.width - 1, cx + limit); x++) {
      const cell = obscurementSurfaceCell(map, area, x, y, airspace);
      if (cell) cells.push(cell);
    }
  }
  return cells;
}

export function prepareObscurement(map, spellAreas) {
  const areas = spellAreas.filter(area => area.obscurement).map(area => {
    const { x, y, elevation, radius } = area.obscurement;
    return { id: area.id, spellId: area.spellId, center: [x, y, elevation], radius: radius / 5 };
  });
  const walls = spellAreas.filter(area => area.wall);
  if (!areas.length && !walls.length) return;
  const airspace = describeAirspace(map);
  const reached = new Map();
  for (const area of areas) reached.set(area.id, new Map());

  // Sample crossed cubes rather than letting the volume pass through walls or roofs.
  // Quantized height is also used in the cache so actor and tile rays share work.
  function hasVolume(area, [x, y, elevation]) {
    const tx = Math.round(x), ty = Math.round(y);
    const height = Math.round(elevation * 2) / 2;
    const key = `${tx},${ty},${height}`;
    const seen = reached.get(area.id);
    if (!seen.has(key)) {
      const [cx, cy, floor] = area.center;
      const clear = tx >= 0 && ty >= 0 && tx < map.width && ty < map.height
        && hasLineOfSight(map, { x: cx, y: cy, altitude: floor }, { x: tx, y: ty, altitude: Math.ceil(height) },
          { fromHeight: floor + eyeHeight, toHeight: height + eyeHeight, checkRoofs: true, airspace });
      seen.set(key, clear);
    }
    return seen.get(key);
  }

  function first(fromPoint, toPoint, { throughDarkness = false } = {}) {
    const from = coordinates(map, fromPoint);
    const to = coordinates(map, toPoint);
    const direction = to.map((value, axis) => value - from[axis]);
    const lengthSquared = dot(direction, direction);
    const length = Math.sqrt(lengthSquared);
    let nearest;
    for (const area of areas) {
      if (throughDarkness && area.spellId === 'darkness') continue;
      const interval = intersects(from, direction, lengthSquared, area.center, area.radius);
      if (!interval || nearest && interval[0] * length >= nearest.distance) continue;
      const [enter, exit] = interval;
      const samples = Math.ceil((exit - enter) * length * 2);
      for (let index = 0; index <= samples; index++) {
        const step = samples ? enter + (exit - enter) * index / samples : enter;
        const distance = step * length;
        if (nearest && distance >= nearest.distance) break;
        const point = from.map((value, axis) => value + direction[axis] * step);
        if (!hasVolume(area, point)) continue;
        nearest = { id: area.id, spellId: area.spellId, distance };
        break;
      }
    }
    for (const wall of walls) for (const cell of wall.cells) {
      let enter = 0, exit = 1;
      const bounds = [[cell.x - .5, cell.x + .5], [cell.y - .5, cell.y + .5], [cell.elevation, cell.elevation + 4]];
      for (const [axis, [min, max]] of bounds.entries()) {
        if (!direction[axis]) {
          if (from[axis] < min || from[axis] >= max) exit = -1;
          continue;
        }
        const a = (min - from[axis]) / direction[axis], b = (max - from[axis]) / direction[axis];
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
      }
      if (enter <= exit && (!nearest || enter * length < nearest.distance)) {
        nearest = { id: wall.id, spellId: wall.spellId, distance: enter * length };
      }
    }
    return nearest;
  }

  return { first };
}
