import { randomUUID } from 'node:crypto';
import { spaceContains } from '../public/creature-size.mjs';
import { planBuilding } from '../public/building-catalog.mjs';
import { storeyLabel, storeyOf, storeysOf } from '../public/storeys.mjs';
import { BuildingPlacementError, stageBuildingFloor } from './building-placement.mjs';
import { acceptsProp, isWalkable } from './maps.mjs';
import { standardObject } from './map-prefabs.mjs';

const MAP_LIMIT = 24;

function blankFloor(root, level, spawn, name = `${root.name} · ${storeyLabel(level)}`) {
  return {
    id: randomUUID(), name: name.slice(0, 64), width: root.width, height: root.height,
    tiles: Array.from({ length: root.height }, () => Array(root.width).fill('void')),
    spawn: { x: spawn.x, y: spawn.y }, objects: [], storey: { rootId: root.id, level },
    ...(root.vision ? { vision: { ...root.vision } } : {}),
  };
}

function passageTo(map, point) {
  return { targetMapId: map.id, targetPoint: { x: point.x, y: point.y }, travelScope: 'actor' };
}

function pairStairs(first, second) {
  first.targetStairId = second.id;
  second.targetStairId = first.id;
}

export function stairArrival(map, stair) {
  return map.objects?.find(object => object.id === stair.targetStairId) ?? stair.targetPoint ?? map.spawn;
}

export function clearStairLink(state, stair) {
  const partner = state.maps.find(map => map.id === stair.targetMapId)?.objects?.find(object => object.id === stair.targetStairId);
  if (partner?.targetStairId === stair.id) {
    delete partner.targetMapId;
    delete partner.targetPoint;
    delete partner.targetStairId;
  }
}

export function storeyActions({ requireGame, findMap, coordinates, integer, text, validateObjectPosition }) {
  return {
    addStorey(state, _session, data) {
      const base = findMap(state, data.mapId);
      requireGame(!base.travel, 'Storeys need a stationary map.', 409);
      requireGame(state.maps.length < MAP_LIMIT, 'This campaign already has 24 maps and floors.', 409);
      requireGame(data.direction === 1 || data.direction === -1, 'Choose a floor above or below.');
      const { rootId, level } = storeyOf(base);
      const nextLevel = level + data.direction;
      requireGame(!storeysOf(state.maps, base).some(map => storeyOf(map).level === nextLevel), 'That floor already exists.', 409);
      const root = findMap(state, rootId);
      const spawn = data.at ? coordinates(root, data.at.x, data.at.y) : base.spawn;
      const name = data.name?.trim() ? text(data.name, 64, 'a floor name') : undefined;
      const map = blankFloor(root, nextLevel, spawn, name);
      map.tiles[spawn.y][spawn.x] = base.tiles[spawn.y][spawn.x] === 'wood' ? 'wood' : 'stone';
      root.storey ??= storeyOf(root);
      state.maps.push(map);
    },

    linkStoreys(state, _session, data) {
      const source = findMap(state, data.mapId);
      const destination = findMap(state, data.targetMapId);
      const a = storeyOf(source);
      const b = storeyOf(destination);
      requireGame(a.rootId === b.rootId && Math.abs(a.level - b.level) === 1, 'Choose an adjacent floor of this map.');
      const { x, y } = coordinates(source, data.x, data.y);
      for (const map of [source, destination]) {
        requireGame((map.objects?.length ?? 0) < 300, 'A floor already has 300 objects.', 409);
        requireGame(isWalkable(map, x, y), 'Both floors need walkable terrain at that tile.', 409);
      }
      const steps = [source, destination].map((map, index) => {
        const other = index ? source : destination;
        return standardObject(randomUUID(), 'stairs', x, y, {
          name: `Stairs to ${storeyLabel(storeyOf(other).level)}`,
          ...passageTo(other, { x, y }),
        });
      });
      validateObjectPosition(state, source, steps[0]);
      validateObjectPosition(state, destination, steps[1]);
      pairStairs(...steps);
      (source.objects ??= []).push(steps[0]);
      (destination.objects ??= []).push(steps[1]);
    },

    placeBuilding(state, _session, data) {
      const map = findMap(state, data.mapId);
      requireGame(!map.travel?.startedAt, 'Pause the journey before building.', 409);
      const point = coordinates(map, data.x, data.y);
      const rotation = integer(data.rotation ?? 0, 0, 3, 'Rotation');
      const plan = planBuilding(data.buildingId, point, rotation);
      requireGame(plan, 'Choose a building from the library.', 404);
      requireGame(!map.travel || plan.levels.length === 1, 'Choose a stationary map for a building with upper floors.', 409);
      const { rootId, level: baseLevel } = storeyOf(map);
      const root = findMap(state, rootId);
      const siblings = storeysOf(state.maps, map);
      const next = new Map();
      for (const floor of plan.levels) {
        const level = baseLevel + floor.level;
        const existing = siblings.find(candidate => storeyOf(candidate).level === level);
        const landing = floor.objects.find(object => object.passage) ?? floor.entrance;
        requireGame(existing || landing, 'The building needs a landing on each upper floor.', 409);
        next.set(floor.level, existing ?? blankFloor(root, level, landing));
      }
      let added = 0;
      for (const target of next.values()) if (!siblings.includes(target)) added++;
      requireGame(!added || state.maps.length + added <= MAP_LIMIT, 'This building would exceed the 24-map campaign limit.', 409);

      let placed;
      try {
        placed = plan.levels.map(floor => {
          const target = next.get(floor.level);
          return stageBuildingFloor(target, floor, {
            occupied: (x, y) => state.actors.some(actor => actor.mapId === target.id && spaceContains(actor, x, y)),
            resolvePassage: passage => passageTo(next.get(passage.level), passage),
            canBuildOn: (surface, x, y) => acceptsProp(surface, x, y) || surface.tiles[y]?.[x] === 'void',
          });
        });
      } catch (error) {
        if (!(error instanceof BuildingPlacementError)) throw error;
        requireGame(false, error.message, error.status);
      }
      const existingIds = new Set([...next.values()].flatMap(target => target.objects?.map(object => object.id) ?? []));
      for (const target of placed) {
        for (const stair of target.objects.filter(object => object.type === 'stairs' && object.targetPoint && !existingIds.has(object.id))) {
          const destination = placed.find(candidate => candidate.id === stair.targetMapId);
          const partner = destination?.objects.find(object => object.type === 'stairs' && object.targetMapId === target.id
            && object.x === stair.targetPoint.x && object.y === stair.targetPoint.y);
          requireGame(partner, 'The building has an unpaired stairway.', 409);
          pairStairs(stair, partner);
        }
      }
      const byId = new Map(placed.map(target => [target.id, target]));
      const all = state.maps.map(previous => byId.get(previous.id) ?? previous);
      all.push(...placed.filter(target => !state.maps.some(previous => previous.id === target.id)));
      if (plan.levels.length > 1) (byId.get(rootId) ?? root).storey ??= storeyOf(root);
      state.maps = all;
    },
  };
}
