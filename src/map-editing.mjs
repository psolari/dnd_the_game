import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual as same } from 'node:util';
import { isAirborne } from '../public/flight.mjs';
import { propCovers, propTiles, propType } from '../public/prop-catalog.mjs';
import { storeyOf, storeysOf } from '../public/storeys.mjs';
import { encounterAt } from './encounters.mjs';
import { containsTile, mapOccupants, passagesTo, resizeMap, validateCrop, validateFlightPositions } from './map-resize.mjs';
import { acceptsProp, isWalkableSpace } from './maps.mjs';

const labels = {
  setTile: 'terrain', paintTiles: 'terrain', carveDungeon: 'terrain',
  paintElevation: 'elevation', paintRoof: 'roof paint', setElevationLink: 'elevation link',
  placeObject: 'object placement', updateObject: 'object edit', configureRope: 'rope links', deleteObject: 'object removal',
  setSpawn: 'party spawn', stampDungeonPiece: 'template placement', placeBuilding: 'building placement',
  addStorey: 'new floor', linkStoreys: 'linked stairs', renameMap: 'rename', resizeMap: 'resize',
};
const brushActions = new Set(['paintTiles', 'paintElevation', 'paintRoof']);
const mapFields = ['name', 'width', 'height', 'spawn', 'storey', 'travelWindowSize'];
const geometryFields = ['elevations', 'roofOverrides', 'elevationLinks'];
const historyLimit = 25;
const historySizeLimit = 3_000_000;
const clean = value => JSON.parse(JSON.stringify(value));
const slot = (record, key) => record[key] === undefined ? [] : [clean(record[key])];
const byObjectId = objects => new Map((objects ?? []).map(object => [object.id, object]));

function fieldChanges(before, after, keys = new Set([...Object.keys(before), ...Object.keys(after)])) {
  return Array.from(keys).flatMap(key => {
    if (same(before[key], after[key])) return [];
    return [[key, slot(before, key), slot(after, key)]];
  });
}

function tileChanges(before, after) {
  const changes = [];
  for (let y = 0; y < Math.max(before.length, after.length); y += 1) {
    const previous = before[y] ?? [];
    const next = after[y] ?? [];
    const width = Math.max(previous.length, next.length);
    let start;
    for (let x = 0; x <= width; x += 1) {
      if (previous[x] !== next[x]) start ??= x;
      else if (start !== undefined) {
        changes.push([y, start, previous.slice(start, x), next.slice(start, x)]);
        start = undefined;
      }
    }
  }
  return changes;
}

function objectChanges(before = [], after = []) {
  const previous = new Map(before.map((object, index) => [object.id, { object, index }]));
  const next = new Map(after.map((object, index) => [object.id, { object, index }]));
  return Array.from(new Set([...previous.keys(), ...next.keys()])).flatMap(id => {
    const old = previous.get(id);
    const updated = next.get(id);
    if (!old || !updated) return [{ id, values: [old ?? null, updated ?? null] }];
    const fields = fieldChanges(old.object, updated.object);
    return fields.length ? [{ id, fields }] : [];
  });
}

function floorSnapshot(map) {
  const snapshot = clean(map);
  for (const field of geometryFields) {
    if (!Object.keys(snapshot[field] ?? {}).length) delete snapshot[field];
  }
  return snapshot;
}

function mapChange(before, after) {
  if (!before) return { id: after.id, created: floorSnapshot(after) };
  const change = { id: after.id };
  const fields = fieldChanges(before, after, mapFields);
  const tiles = tileChanges(before.tiles, after.tiles);
  const objects = objectChanges(before.objects, after.objects);
  if (fields.length) change.fields = fields;
  if (tiles.length) change.tiles = tiles;
  if (objects.length) change.objects = objects;
  for (const field of geometryFields) {
    const cells = fieldChanges(before[field] ?? {}, after[field] ?? {});
    if (cells.length) change[field] = cells;
  }
  return Object.keys(change).length > 1 ? change : null;
}

function applyFields(record, changes, from, to) {
  const next = { ...record };
  for (const [key, ...values] of changes ?? []) {
    if (!same(slot(record, key), values[from])) return null;
    if (values[to].length) next[key] = structuredClone(values[to][0]);
    else delete next[key];
  }
  return next;
}

function applyTiles(map, next, changes, from, to) {
  const tiles = Array.from({ length: next.height }, (_, y) =>
    Array.from({ length: next.width }, (_, x) => map.tiles[y]?.[x]));
  for (const [y, start, ...values] of changes) {
    const previous = values[from];
    const updated = values[to];
    for (let offset = 0; offset < Math.max(previous.length, updated.length); offset += 1) {
      const x = start + offset;
      if (map.tiles[y]?.[x] !== previous[offset]) return null;
      if (x < next.width && y < next.height) tiles[y][x] = updated[offset];
    }
  }
  return tiles.every(row => row.every(tile => tile !== undefined)) ? tiles : null;
}

function applyObjects(objects, changes, from, to) {
  const entries = byObjectId(objects);
  const additions = [];
  for (const change of changes) {
    const current = entries.get(change.id);
    if (change.fields) {
      const updated = current && applyFields(current, change.fields, from, to);
      if (!updated) return null;
      entries.set(change.id, updated);
    } else {
      const existing = change.values[from];
      if (existing ? !current || !same(clean(current), existing.object) : current) return null;
      const replacement = change.values[to];
      if (replacement) additions.push(replacement);
      else entries.delete(change.id);
    }
  }
  const next = [...entries.values()];
  for (const { index, object } of additions.sort((a, b) => a.index - b.index)) {
    next.splice(index, 0, structuredClone(object));
  }
  return next;
}

function applyMapChange(map, change, from, to) {
  const next = map && applyFields(map, change.fields, from, to);
  if (!next) return null;
  if (change.tiles) {
    next.tiles = applyTiles(map, next, change.tiles, from, to);
    if (!next.tiles) return null;
  }
  if (change.objects) {
    next.objects = applyObjects(map.objects, change.objects, from, to);
    if (!next.objects) return null;
  }
  for (const field of geometryFields) {
    if (!change[field]) continue;
    next[field] = applyFields(map[field] ?? {}, change[field], from, to);
    if (!next[field]) return null;
  }
  return next;
}

export function captureMapEdit(state, data, session) {
  const lifecycle = data.type === 'deleteMap' || data.type === 'setTravelMotion';
  if (!lifecycle && !Object.hasOwn(labels, data.type)) return;
  const map = state.maps.find(entry => entry.id === (data.mapId ?? state.mapId));
  if (!map) return;
  const { rootId } = storeyOf(map);
  if (lifecycle) return { rootId, mapId: map.id };
  if (map.travel?.startedAt != null) return;

  const maps = new Map(storeysOf(state.maps, map).map(floor => [floor.id, clean(floor)]));
  const history = state.mapEditHistory?.[rootId];
  const latest = history?.undo.at(-1);
  const batch = session?.id && brushActions.has(data.type) && typeof data.editId === 'string' && data.editId.length > 0 && data.editId.length <= 80
    ? [session.id, map.id, data.type, data.editId] : undefined;
  if (batch && latest && !history.redo.length && same(batch, latest.batch)) {
    const original = applyMapChange(maps.get(map.id), latest.changes[0], 1, 0);
    if (original) {
      maps.set(map.id, original);
      return { rootId, maps, batch, merge: true };
    }
  }
  return { rootId, maps, batch };
}

function targetsMap(change, mapId) {
  return change.created?.objects?.some(object => object.targetMapId === mapId) || change.objects?.some(object =>
    object.values?.some(value => value?.object.targetMapId === mapId)
    || object.fields?.some(([key, before, after]) => key === 'targetMapId' && (before[0] === mapId || after[0] === mapId)));
}

function trimHistory(histories) {
  const stacks = Object.values(histories).flatMap(history => [history.undo, history.redo]);
  let total = stacks.flat().reduce((size, entry) => size + entry.size, 0);
  while (total > historySizeLimit) {
    const oldest = stacks.reduce((best, stack) => stack.length && (!best || stack[0].at < best[0].at) ? stack : best, null);
    total -= oldest.shift().size;
  }
}

export function recordMapEdit(state, data, before) {
  if (!before) return;
  const { rootId } = before;
  if (!before.maps) {
    const histories = state.mapEditHistory;
    if (!histories) return;
    delete histories[rootId];
    if (data.type === 'deleteMap') {
      for (const [id, history] of Object.entries(histories)) {
        if ([...history.undo, ...history.redo].some(edit => edit.changes.some(change => targetsMap(change, before.mapId)))) {
          delete histories[id];
        }
      }
    }
    return;
  }

  const changes = state.maps.filter(map => storeyOf(map).rootId === rootId)
    .map(map => mapChange(before.maps.get(map.id), clean(map))).filter(Boolean);
  if (!changes.length && !before.merge) return;
  const histories = state.mapEditHistory ??= {};
  const history = histories[rootId] ??= { undo: [], redo: [] };
  if (before.merge) history.undo.pop();
  if (changes.length) {
    const entry = { id: randomUUID(), label: labels[data.type], at: Date.now(), changes };
    if (before.batch) entry.batch = before.batch;
    entry.size = Buffer.byteLength(JSON.stringify(entry));
    history.undo.push(entry);
  }
  if (history.undo.length > historyLimit) history.undo.shift();
  history.redo = [];
  trimHistory(histories);
}

function control(entry) {
  return entry ? { id: entry.id, label: entry.label } : null;
}

export function mapEditHistoryView(state) {
  return Object.fromEntries(state.maps.flatMap(map => {
    const history = state.mapEditHistory?.[storeyOf(map).rootId];
    if (!history || map.travel?.startedAt != null) return [];
    return [[map.id, { undo: control(history.undo.at(-1)), redo: control(history.redo.at(-1)) }]];
  }));
}

function samePosition(first, second) {
  return first && second && first.type === second.type && first.x === second.x && first.y === second.y
    && (first.rotation ?? 0) === (second.rotation ?? 0);
}

function validateLocalEdit(state, before, map, maps, requireGame) {
  if (before && (map.width < before.width || map.height < before.height)) validateCrop(state, maps, map, requireGame);
  const actors = state.actors.filter(actor => actor.mapId === map.id);
  if (before && ['tiles', 'objects', ...geometryFields].some(field => !same(before[field], map[field]))) {
    validateFlightPositions(before, map, actors, requireGame);
  }
  for (const point of [map.spawn, ...actors.filter(actor => !isAirborne(actor))]) {
    const previouslyBlocked = before && (point !== map.spawn || same(before.spawn, map.spawn)) && !isWalkableSpace(before, point);
    requireGame(isWalkableSpace(map, point) || previouslyBlocked, 'Keep creatures and the party spawn clear.', 409);
  }
  if (before && same(before.tiles, map.tiles) && same(before.spawn, map.spawn) && same(before.objects, map.objects)) return;
  const oldObjects = byObjectId(before?.objects);
  const newObjects = byObjectId(map.objects);
  requireGame(newObjects.size <= 300, 'This map cannot fit more than 300 objects.', 409);
  for (const actor of actors) {
    const seat = oldObjects.get(actor.seatedAt);
    requireGame(!seat || samePosition(seat, newObjects.get(seat.id)),
      'Ask the occupant to stand before moving or removing the seat.', 409);
  }
  for (const object of newObjects.values()) {
    const old = oldObjects.get(object.id);
    const stationary = samePosition(old, object);
    const definition = propType(object.type);
    for (const { x, y } of propTiles(object)) {
      const oldGround = stationary && !acceptsProp(before, x, y, definition?.bridge);
      requireGame(acceptsProp(map, x, y, definition?.bridge) || oldGround, `Keep compatible ground under ${object.name}.`, 409);
      requireGame(stationary || !(map.objects ?? []).some(other => other !== object
        && propType(other.type)?.layer === definition?.layer && propCovers(other, x, y)),
      `Clear the space for ${object.name} first.`, 409);
    }
    if (object.ropeLink) requireGame(newObjects.get(object.ropeLink.targetId)?.ropeLink?.targetId === object.id,
      'This rope route needs both linked anchors.', 409);
    if (object.linkId) requireGame(newObjects.has(object.linkId)
      || (old?.linkId === object.linkId && !oldObjects.has(object.linkId)), 'This object’s linked fixture is missing.', 409);
    for (const { targetId } of object.trigger?.effects ?? []) {
      const unchanged = same(old?.trigger, object.trigger) && !oldObjects.has(targetId);
      requireGame(newObjects.has(targetId) || actors.some(actor => actor.id === targetId && actor.kind !== 'player')
        || unchanged, 'A target of this trigger is unavailable.', 409);
    }
    if (object.targetMapId && (!old || old.targetMapId !== object.targetMapId || old.targetStairId !== object.targetStairId
      || !same(old.targetPoint, object.targetPoint))) {
      const destination = maps.find(candidate => candidate.id === object.targetMapId);
      requireGame(destination && (!object.targetPoint || containsTile(destination, object.targetPoint))
        && (!object.targetStairId || (destination.objects ?? []).some(stair => stair.id === object.targetStairId)),
      'This passage’s landing is unavailable.', 409);
    }
  }
  const removed = new Set([...oldObjects.keys()].filter(id => !newObjects.has(id)));
  if (removed.size) {
    requireGame(!Array.from(passagesTo(state, maps, map.id)).some(passage => removed.has(passage.targetStairId)),
      'Unlink the passage to this stairway first.', 409);
  }
}

function validateFloorRemoval(state, maps, id, requireGame) {
  const inUse = state.mapId === id || mapOccupants(state, id).length || encounterAt(state, id)
    || (state.journal ?? []).some(entry => entry.location?.mapId === id)
    || (state.log ?? []).some(entry => entry.mapId === id)
    || Object.values(state.exploration ?? {}).some(memory => Object.hasOwn(memory, id));
  requireGame(!inUse, 'This floor has been used in play. It needs to stay in the campaign.', 409);
  requireGame(passagesTo(state, maps, id).next().done, 'Unlink passages leading to this floor first.', 409);
}

function replay(state, map, direction, historyId, requireGame) {
  requireGame(map.travel?.startedAt == null, 'Pause the journey before using edit history.', 409);
  const { rootId } = storeyOf(map);
  const history = state.mapEditHistory?.[rootId];
  const entry = history?.[direction].at(-1);
  requireGame(entry && entry.id === historyId, 'Map edit history changed. Try the current Undo or Redo button.', 409);
  const undo = direction === 'undo';
  const from = undo ? 1 : 0;
  const to = undo ? 0 : 1;
  const originals = new Map(state.maps.map(floor => [floor.id, floor]));
  const updated = new Map(originals);
  for (const change of entry.changes) {
    const current = originals.get(change.id);
    if (change.created) {
      if (undo) {
        requireGame(current && same(floorSnapshot(current), change.created), 'This floor changed after the edit.', 409);
        updated.delete(change.id);
      } else {
        requireGame(!current, 'This floor already exists.', 409);
        updated.set(change.id, structuredClone(change.created));
      }
    } else {
      const next = applyMapChange(current, change, from, to);
      requireGame(next, 'This edit conflicts with a later change on the map.', 409);
      updated.set(change.id, next);
    }
  }

  const maps = [...updated.values()];
  requireGame(maps.length <= 24, 'This campaign already has 24 maps and floors.', 409);
  for (const { id } of entry.changes) {
    const floor = updated.get(id);
    if (floor) validateLocalEdit(state, originals.get(id), floor, maps, requireGame);
    else validateFloorRemoval(state, maps, id, requireGame);
  }

  state.maps = maps.map(next => {
    const current = originals.get(next.id);
    if (!current || current === next) return next;
    for (const key of mapFields) if (!Object.hasOwn(next, key)) delete current[key];
    return Object.assign(current, next);
  });
  history[direction].pop();
  history[undo ? 'redo' : 'undo'].push({ ...entry, id: randomUUID() });
}

export function mapEditActions({ requireGame, findMap, integer }) {
  return {
    resizeMap(state, _session, data) {
      return resizeMap(state, findMap(state, data.mapId), data, { requireGame, integer });
    },
    undoMapEdit(state, _session, data) {
      return replay(state, findMap(state, data.mapId), 'undo', data.historyId, requireGame);
    },
    redoMapEdit(state, _session, data) {
      return replay(state, findMap(state, data.mapId), 'redo', data.historyId, requireGame);
    },
  };
}
