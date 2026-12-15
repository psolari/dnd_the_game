import { COVER_LEVELS } from '../public/cover.mjs';
import { gridWidth, spaceTiles, spaceWidth } from '../public/creature-size.mjs';
import { actorLevel, isAirborne } from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { propBlocks, propSize, propType } from '../public/prop-catalog.mjs';
import { propAnchor } from '../public/world-props.mjs';
import { describeAirspace } from './airspace.mjs';
import { sightObstacleHeight } from './maps.mjs';

const HEIGHTS = { Tiny: .42, Small: .79, Medium: 1.1, Large: 1.7, Huge: 2.25, Gargantuan: 2.9 };

function bodyHeight(actor) {
  const height = HEIGHTS[actor.size] ?? HEIGHTS.Medium;
  return actor.hp === 0 || actor.conditions?.includes('prone') ? height * .3 : actor.seatedAt ? height * .76 : height;
}

// Clip the ray to the obstruction's three axes. A grazing edge has no area.
function rayInterval(from, delta, minimum, maximum) {
  let enter = 0, exit = 1;
  for (let axis = 0; axis < minimum.length; axis++) {
    const position = from[axis], step = delta[axis];
    if (Math.abs(step) < 1e-9) {
      if (position <= minimum[axis] || position >= maximum[axis]) return;
      continue;
    }
    const first = (minimum[axis] - position) / step, second = (maximum[axis] - position) / step;
    enter = Math.max(enter, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
    if (exit - enter <= 1e-8) return;
  }
  return [enter, exit];
}

function obstacles(map, source, target, actors, bounds, lowestLevel) {
  const { left, right, north, south } = bounds;
  const solid = [], soft = [];
  for (let y = north; y <= south; y++) for (let x = left; x <= right; x++) {
    const floor = elevationAt(map, x, y);
    const height = sightObstacleHeight(map.tiles[y]?.[x]);
    if (floor + height > lowestLevel) solid.push([[x, y, -Infinity], [x + 1, y + 1, floor + height]]);
  }
  for (const object of map.objects ?? []) {
    if (!propBlocks(object) || object.id === source.seatedAt || object.id === target.seatedAt) continue;
    const base = elevationAt(map, object.x, object.y);
    const { x, z: y, height, radius } = propAnchor(object, base);
    const definition = propType(object.type);
    const door = definition.interaction === 'door';
    const [width, depth] = propSize(object);
    const halfX = door ? .5 : Math.min(width / 2, radius);
    const halfY = door ? .5 : Math.min(depth / 2, radius);
    const top = definition.surface !== undefined ? base + definition.surface : height + .02;
    const box = [[x - halfX, y - halfY, base], [x + halfX, y + halfY, top]];
    if (door && !definition.opaque) soft.push({ box, level: 2 });
    else solid.push(box);
  }
  for (const actor of actors) {
    if (actor.id === source.id || actor.id === target.id || actor.mapId !== map.id || actor.hp <= 0) continue;
    const center = gridWidth(actor) / 2;
    const radius = spaceWidth(actor) * (actor.size === 'Small' ? .34 : .42);
    const x = actor.x + center, y = actor.y + center, floor = actorLevel(map, actor);
    soft.push({ box: [[x - radius, y - radius, floor], [x + radius, y + radius, floor + bodyHeight(actor)]], level: 1 });
  }
  return { solid, soft };
}

function roofHits(airspace, from, delta, bounds) {
  if (!airspace) return false;
  const { left, right, north, south } = bounds;
  for (let y = north; y <= south; y++) for (let x = left; x <= right; x++) {
    const crossed = rayInterval(from, delta, [x, y], [x + 1, y + 1]);
    if (crossed && airspace.crossesRoof(x, y, ...crossed.map(t => from[2] + delta[2] * t))) return true;
  }
  return false;
}

export function attackCover(map, source, target, actors, reach = Infinity) {
  if (source === target || (source.id && source.id === target.id)) return 'none';
  return coverBetween(map, source, target, actors, { reach });
}

export function pointCover(map, origin, target, actors, options) {
  return coverBetween(map, origin, target, actors, { ...options, point: true });
}

function coverBetween(map, source, target, actors, { reach = Infinity, tiles = spaceTiles(target), point, airspace } = {}) {
  if (COVER_LEVELS.includes(target.coverOverride)) return target.coverOverride;

  const sourceTiles = point ? [source] : spaceTiles(source);
  const bounds = {
    left: Math.min(source.x, target.x), right: Math.max(source.x + gridWidth(source), target.x + gridWidth(target)) - 1,
    north: Math.min(source.y, target.y), south: Math.max(source.y + gridWidth(source), target.y + gridWidth(target)) - 1,
  };
  const fromLevel = actorLevel(map, source), toLevel = actorLevel(map, target);
  const { solid, soft } = obstacles(map, source, target, actors, bounds, Math.min(fromLevel, toLevel));
  if (!airspace && (point || isAirborne(source) || isAirborne(target) || fromLevel !== toLevel)) airspace = describeAirspace(map);
  const halfWidth = Math.min(spaceWidth(target), 1) * (target.size === 'Small' ? .23 : .28);
  let best = 3;
  for (const start of sourceTiles) {
    const from = [start.originX ?? start.x + .5, start.originY ?? start.y + .5,
      fromLevel + (point ? .75 : bodyHeight(source) * .62)];
    let covered = 0, count = 0, softLevel = 0;
    for (const end of tiles) {
      const dx = end.x + .5 - from[0], dy = end.y + .5 - from[1];
      if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(fromLevel - toLevel)) * 5 > reach) continue;
      const span = Math.hypot(dx, dy) || 1;
      for (const side of [-1, 1]) for (const height of [.26, .76]) {
        const inset = side * halfWidth / span;
        const delta = [dx - dy * inset, dy + dx * inset, toLevel + bodyHeight(target) * height - from[2]];
        count++;
        if (solid.some(box => rayInterval(from, delta, ...box)) || roofHits(airspace, from, delta, bounds)) covered++;
        else for (const { box, level } of soft) {
          if (level > softLevel && rayInterval(from, delta, ...box)) softLevel = level;
        }
      }
    }
    if (!count) continue;
    const level = covered === count ? 3 : covered / count >= .75 ? 2 : covered / count >= .5 ? 1 : 0;
    best = Math.min(best, Math.max(level, softLevel));
    if (!best) break;
  }
  return COVER_LEVELS[best];
}
