import { randomUUID } from 'node:crypto';
import { elevationAt, elevationKey, getElevationConnections } from '../public/map-geometry.mjs';
import { propTiles, propType } from '../public/prop-catalog.mjs';
import { standardObject } from './map-prefabs.mjs';
import { acceptsProp, isWalkable } from './maps.mjs';

export class BuildingPlacementError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BuildingPlacementError';
    this.status = 409;
  }
}

function requirePlacement(condition, message) {
  if (!condition) throw new BuildingPlacementError(message);
}

export function stageBuildingFloor(map, floor, {
  occupied = () => false,
  canBuildOn = acceptsProp,
  resolvePassage,
} = {}) {
  const { tiles, objects } = floor;
  const onMap = ({ x, y }) => x >= 0 && y >= 0 && x < map.width && y < map.height;
  requirePlacement(tiles.length > 0 && tiles.every(onMap), 'Choose space for the whole building on the map.');
  requirePlacement(tiles.every(({ x, y }) => canBuildOn(map, x, y)), 'The building needs clear ground across its footprint.');
  const height = elevationAt(map, tiles[0].x, tiles[0].y);
  requirePlacement(tiles.every(({ x, y }) => elevationAt(map, x, y) === height), 'Level the building site first.');

  const footprint = new Set(tiles.map(({ x, y }) => elevationKey(x, y)));
  const covered = ({ x, y }) => footprint.has(elevationKey(x, y));
  const existingObjects = map.objects ?? [];
  const obstacle = existingObjects.find(object => propTiles(object).some(covered));
  requirePlacement(!obstacle, `Move ${obstacle?.name ?? 'the existing object'} before placing the building.`);
  requirePlacement(existingObjects.length + objects.length <= 300, 'This map cannot fit more than 300 objects.');

  const placed = {
    ...map,
    tiles: map.tiles.map(row => [...row]),
    objects: [...existingObjects],
    roofOverrides: { ...map.roofOverrides },
  };
  for (const { x, y, tile, roof } of tiles) {
    placed.tiles[y][x] = tile;
    const key = elevationKey(x, y);
    if (roof) placed.roofOverrides[key] = roof;
    else delete placed.roofOverrides[key];
  }

  const layers = new Set();
  for (const { type, x, y, passage, ...options } of objects) {
    const definition = propType(type);
    requirePlacement(definition, 'This building has an unavailable furnishing.');
    const travel = passage && resolvePassage ? resolvePassage(passage) : undefined;
    const object = standardObject(randomUUID(), type, x, y, { ...structuredClone(options), ...travel });
    for (const tile of propTiles(object)) {
      const layer = `${definition.layer}:${elevationKey(tile.x, tile.y)}`;
      requirePlacement(!layers.has(layer) && covered(tile) && acceptsProp(placed, tile.x, tile.y, definition.bridge),
        `${object.name} needs clear space inside the building.`);
      layers.add(layer);
    }
    placed.objects.push(object);
  }

  for (const { x, y } of tiles) {
    if (occupied(x, y) || (x === map.spawn?.x && y === map.spawn?.y)) {
      requirePlacement(isWalkable(placed, x, y), 'Move creatures and the party spawn clear of the building.');
    }
  }
  for (const { low, high } of getElevationConnections(map)) {
    requirePlacement([low, high].every(point => !covered(point) || isWalkable(placed, point.x, point.y)),
      'Keep existing stairs, ladders, and slopes clear of the building.');
  }
  return placed;
}
