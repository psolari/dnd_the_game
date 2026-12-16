import {
  FLIGHT_STEP_FEET, MAX_FLIGHT_LEVEL, actorLevel, flightSpeed as listedFlightSpeed, isAirborne,
} from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { gridWidth, spacesOverlap, spaceTiles } from '../public/creature-size.mjs';
import { describeAirspace } from './airspace.mjs';
import { isWalkableSpace } from './maps.mjs';
import { catalog } from './rules.mjs';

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

export function findFlightPath(map, from, to, { occupied, airspace = describeAirspace(map), size = from.size, difficult } = {}) {
  if (!isAirborne(from)) return [];
  const goal = { x: to.x, y: to.y, altitude: from.altitude, size };
  if (!airspace.canHover(goal) || occupied?.(goal) || (from.x === to.x && from.y === to.y)) return [];
  const terrain = point => point.y * map.width + point.x;
  const first = terrain(from);
  const last = terrain(goal);
  const previous = new Map([[first, null]]);
  const costs = new Map([[first, 0]]);
  const frontier = [{ ...from, cost: 0 }];
  while (frontier.length) {
    let index = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].cost < frontier[index].cost) index = i;
    const [point] = frontier.splice(index, 1);
    const current = terrain(point);
    if (point.cost !== costs.get(current)) continue;
    if (current === last) {
      const path = [];
      for (let step = last; step !== first; step = previous.get(step)) {
        path.push({ x: step % map.width, y: Math.floor(step / map.width), altitude: goal.altitude });
      }
      return path.reverse();
    }
    for (const [dx, dy] of neighbors) {
      const neighbor = { x: point.x + dx, y: point.y + dy, altitude: goal.altitude };
      const key = terrain(neighbor);
      const cost = point.cost + flightMovementCost(difficultFlightTile(map, neighbor, size, difficult));
      if (cost >= (costs.get(key) ?? Infinity) || !canFlyStep(map, point, neighbor, { occupied, airspace, size })) continue;
      previous.set(key, current);
      costs.set(key, cost);
      frontier.push({ ...neighbor, cost });
    }
  }
  return [];
}

export const flightMovementCost = difficult => FLIGHT_STEP_FEET * (difficult ? 2 : 1);
