import {
  FLIGHT_STEP_FEET, MAX_FLIGHT_LEVEL, actorLevel, flightSpeed as listedFlightSpeed, isAirborne,
} from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { gridWidth, spacesOverlap, spaceTiles } from '../public/creature-size.mjs';
import { describeAirspace } from './airspace.mjs';
import { isWalkableSpace } from './maps.mjs';
import { catalog } from './rules.mjs';
import { searchMovement } from './movement-search.mjs';

const bestiary = new Map(catalog.monsters.map(creature => [creature.id, creature]));
const neighbors = [
  [0, -1], [-1, 0], [1, 0], [0, 1],
  [-1, -1], [1, -1], [-1, 1], [1, 1],
];

export function flightSpeed(actor) {
  if (actor.flySpeed !== undefined || actor.speeds) return listedFlightSpeed(actor);
  return listedFlightSpeed(bestiary.get(actor.monsterId));
}

export function flightDestination(map, from, dz) {
  if (dz !== 1 && (dz !== -1 || !isAirborne(from))) return null;
  const floor = elevationAt(map, from.x, from.y);
  const level = actorLevel(map, from) + dz;
  if (level < floor || level > MAX_FLIGHT_LEVEL) return null;
  return { x: from.x, y: from.y, altitude: level === floor ? null : level };
}

export function sameLevelOccupied(state, map, point, except) {
  const level = actorLevel(map, point);
  return state.actors.some(actor => actor.mapId === map.id && actor.id !== except && actor.hp > 0
    && spacesOverlap(actor, point) && actorLevel(map, actor) === level);
}

export function canFlyStep(map, from, to, { occupied, airspace = describeAirspace(map), size = from.size } = {}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (!Number.isInteger(to.x) || !Number.isInteger(to.y) || Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
  const destination = { ...to, size };
  if (occupied?.(destination)) return false;

  if (dx || dy) {
    if (!isAirborne(from) || to.altitude !== from.altitude || !airspace.canHover(destination)) return false;
    if (!dx || !dy) return true;
    const sides = [{ ...destination, y: from.y }, { ...destination, x: from.x }];
    return sides.every(side => airspace.canHover(side) && (gridWidth(destination) === 1 || !occupied?.(side)));
  }

  const level = actorLevel(map, to);
  const previous = actorLevel(map, from);
  if (Math.abs(previous - level) !== 1 || spaceTiles(destination).some(({ x, y }) => airspace.crossesRoof(x, y, previous, level))) return false;
  return isAirborne(to) ? airspace.canHover(destination) : isAirborne(from) && isWalkableSpace(map, destination)
    && spaceTiles(destination).every(({ x, y }) => elevationAt(map, x, y) === level);
}

export const difficultFlightTile = (map, point, size, difficult) =>
  Boolean(difficult?.size && spaceTiles({ ...point, size }).some(tile => difficult.has(tile.y * map.width + tile.x)));

export function findFlightPath(map, from, to, options = {}) {
  return flightSearch(map, from, to, options);
}

export function reachableFlight(map, from, budget, options = {}) {
  return flightSearch(map, from, null, { ...options, budget });
}

function flightSearch(map, from, to, { occupied, airspace = describeAirspace(map), size = from.size, difficult, budget, allowStep }) {
  if (!isAirborne(from)) return [];
  if (to) {
    const goal = { x: to.x, y: to.y, altitude: from.altitude, size };
    if (!airspace.canHover(goal) || occupied?.(goal)) return [];
  }
  const options = { occupied, airspace, size };
  return searchMovement(map, from, to, {
    budget,
    *neighbors(current) {
      for (const [dx, dy] of neighbors) {
        const point = { x: current.x + dx, y: current.y + dy, altitude: from.altitude };
        if (!canFlyStep(map, current, point, options) || (allowStep && !allowStep(current, point))) continue;
        yield { point, cost: flightMovementCost(difficultFlightTile(map, point, size, difficult)) };
      }
    },
  });
}

export const flightMovementCost = difficult => FLIGHT_STEP_FEET * (difficult ? 2 : 1);
