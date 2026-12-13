import { spaceContains, spaceTiles, spacesOverlap } from '../public/creature-size.mjs';
import { isAirborne } from '../public/flight.mjs';
import { propCovers } from '../public/prop-catalog.mjs';
import { isWalkableSpace } from './maps.mjs';

export function occupied(state, mapId, x, y, except) {
  return state.actors.some(actor => actor.mapId === mapId && actor.id !== except && actor.hp > 0
    && !isAirborne(actor) && spaceContains(actor, x, y));
}

export function groundObstructed(state, map, point, except = point.id, reserved) {
  return reserved?.some(actor => spacesOverlap(actor, point)) || state.actors.some(actor => actor.mapId === map.id
    && actor.id !== except && actor.hp > 0 && !isAirborne(actor) && spacesOverlap(actor, point));
}

export function groundSpaceOpen(state, map, point, except = point.id, reserved) {
  return isWalkableSpace(map, point) && !groundObstructed(state, map, point, except, reserved);
}

export function nearestGroundSpace(state, map, point, { except = point.id, reserved, origin = point } = {}) {
  let best, distance = Infinity;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const steps = Math.max(Math.abs(x - origin.x), Math.abs(y - origin.y));
      if (steps >= distance || !groundSpaceOpen(state, map, { x, y, size: point.size }, except, reserved)) continue;
      best = { x, y };
      distance = steps;
    }
  }
  return best;
}

export function standsOn(actor, object) {
  return !isAirborne(actor) && spaceTiles(actor).some(({ x, y }) => propCovers(object, x, y));
}
