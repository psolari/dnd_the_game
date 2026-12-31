import { isAirborne } from '../public/flight.mjs';
import { spaceTiles } from '../public/creature-size.mjs';
import { propTiles } from '../public/prop-catalog.mjs';
import { storeyOf, storeysOf } from '../public/storeys.mjs';
import { describeAirspace } from './airspace.mjs';

const fillTiles = new Set(['grass', 'stone', 'sand', 'wood']);
const geometryFields = ['elevations', 'roofOverrides', 'elevationLinks'];

export function containsTile(map, point) {
  return point && Number.isInteger(point.x) && Number.isInteger(point.y)
    && point.x >= 0 && point.x < map.width && point.y >= 0 && point.y < map.height;
}

export function mapOccupants(state, mapId) {
  const inactive = Object.values(state.playerAccounts ?? {}).flatMap(account => account.inactiveCharacters ?? []);
  return [...state.actors, ...(state.outOfPlay ?? []), ...inactive].filter(actor => actor.mapId === mapId);
}

export function* passagesTo(state, maps, mapId) {
  const sources = maps.flatMap(map => [map.objects, map.travel?.recipe?.objects]);
  sources.push(...(state.dungeonPieces ?? []).map(prefab => prefab.objects));
  for (const objects of sources) {
    for (const object of objects ?? []) {
      if (object.targetMapId === mapId) yield object;
    }
  }
}

export function validateCrop(state, maps, map, requireGame) {
  const within = point => containsTile(map, point);
  requireGame(within(map.spawn), `Move the party spawn on ${map.name} inside the new bounds.`, 409);
  const creature = mapOccupants(state, map.id).find(actor => !spaceTiles(actor).every(within));
  requireGame(!creature, `Move ${creature?.name} on ${map.name} inside the new bounds.`, 409);
  const object = (map.objects ?? []).find(entry => propTiles(entry).some(point => !within(point)));
  requireGame(!object, `Move or remove ${object?.name} on ${map.name} before cropping its footprint.`, 409);
  const pin = (state.journal ?? []).find(entry => entry.location?.mapId === map.id && !within(entry.location));
  requireGame(!pin, `Move the journal pin for “${pin?.title}” inside the new bounds.`, 409);
  const sound = map.soundscape?.layers?.find(layer => layer.position && !within(layer.position));
  requireGame(!sound, `Move or clear the sound position on ${map.name} before cropping that tile.`, 409);
  const emitter = map.soundscape?.emitters?.find(entry => !entry.target.objectId && !within(entry.target));
  requireGame(!emitter, `Move or remove the sound emitter on ${map.name} before cropping that tile.`, 409);
  const passage = Array.from(passagesTo(state, maps, map.id)).find(entry => entry.targetPoint && !within(entry.targetPoint));
  requireGame(!passage, `Move or unlink the destination of ${passage?.name ?? 'a passage'} before cropping it.`, 409);
}

export function validateFlightPositions(before, map, actors, requireGame) {
  const flying = actors.filter(isAirborne);
  if (!flying.length) return;
  const airspace = describeAirspace(map);
  const previous = describeAirspace(before);
  const blocked = flying.find(actor => previous.canHover(actor) && !airspace.canHover(actor));
  requireGame(!blocked, `Move ${blocked?.name} clear of the affected airspace first.`, 409);
}

function resizedFloor(map, width, height, fill) {
  const next = {
    ...map, width, height,
    tiles: Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => map.tiles[y]?.[x] ?? fill)),
  };
  if (map.travel) next.travelWindowSize ??= { width: map.width, height: map.height };
  if (width < map.width || height < map.height) {
    for (const field of geometryFields) {
      if (!map[field]) continue;
      next[field] = Object.fromEntries(Object.entries(map[field]).filter(([key]) => key.split(':').every(point => {
        const [x, y] = point.split(',').map(Number);
        return containsTile(next, { x, y });
      })));
    }
  }
  return next;
}

export function resizeMap(state, map, { width, height, fill = 'grass', confirmCrop, expectedCropFloors }, { requireGame, integer }) {
  requireGame(map.travel?.startedAt == null, 'Pause the journey before resizing the map.', 409);
  integer(width, 6, 48, 'Width');
  integer(height, 6, 48, 'Height');
  requireGame(fillTiles.has(fill), 'Choose a terrain type for the new tiles.');

  const floors = storeysOf(state.maps, map);
  if (floors.every(floor => floor.width === width && floor.height === height)) return false;
  const removesTiles = floor => width < floor.width || height < floor.height;
  const croppedFloors = floors.filter(removesTiles);
  requireGame(!croppedFloors.length || confirmCrop === true, 'Confirm that you want to crop the map’s right or bottom edge.', 409);
  if (expectedCropFloors !== undefined) {
    requireGame(Array.isArray(expectedCropFloors) && expectedCropFloors.length === croppedFloors.length
      && croppedFloors.every(floor => expectedCropFloors.some(expected =>
        expected?.id === floor.id && expected.width === floor.width && expected.height === floor.height)),
    'The map bounds changed. Review the crop again before confirming.', 409);
  }
  const resized = floors.map(floor => resizedFloor(floor, width, height, storeyOf(floor).level === 0 ? fill : 'void'));
  const byId = new Map(resized.map(floor => [floor.id, floor]));
  const maps = state.maps.map(floor => byId.get(floor.id) ?? floor);
  for (const floor of floors) {
    const next = byId.get(floor.id);
    if (removesTiles(floor)) validateCrop(state, maps, next, requireGame);
    validateFlightPositions(floor, next, state.actors.filter(actor => actor.mapId === floor.id), requireGame);
  }
  for (const floor of floors) Object.assign(floor, byId.get(floor.id));
}
