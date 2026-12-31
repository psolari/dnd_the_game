import { randomUUID } from 'node:crypto';
import { elevationAt, elevationKey, linkKey } from '../public/map-geometry.mjs';
import { propTiles, propType } from '../public/prop-catalog.mjs';
import { MAX_GROUP_MEMBERS, MAX_PIECE_SIZE, presetSize, rotatePresetCreature, rotatePresetPoint, selectionBounds } from '../public/preset-geometry.mjs';
import { gridWidth, spacesOverlap, spaceTiles } from '../public/creature-size.mjs';
import { isAirborne } from '../public/flight.mjs';
import { acceptsProp, isWalkableSpace } from './maps.mjs';
import { groundSpaceOpen } from './creature-space.mjs';
import { canonicalSize, catalog } from './rules.mjs';

const MAX_PRESETS = 40;
const monsterIds = new Set(catalog.monsters.map(({ id }) => id));

function groupLayout(group) {
  const members = group.members.map(member => ({ ...member, size: canonicalSize(member) }));
  return { ...group, members, width: Math.max(...members.map(member => member.x + gridWidth(member))),
    height: Math.max(...members.map(member => member.y + gridWidth(member))) };
}

function pointKey({ x, y }) {
  return elevationKey(x, y);
}

function readLink(key) {
  return key.split(':').map(point => {
    const [x, y] = point.split(',').map(Number);
    return { x, y };
  });
}

function inside({ x, y }, area) {
  return x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;
}

function relative(point, origin) {
  return { x: point.x - origin.x, y: point.y - origin.y };
}

function translate(point, origin) {
  return { x: point.x + origin.x, y: point.y + origin.y };
}

function remapObjectReferences(object, ids, mapId) {
  if(object.specialLock?.mode==='key')object.specialLock.keyId=randomUUID();
  if (object.ropeLink) {
    const end = ids.get(object.ropeLink.targetId);
    if (end) object.ropeLink.targetId = end;
    else delete object.ropeLink;
  }
  if(object.trigger?.condition){const targetId=ids.get(object.trigger.condition.targetId);if(!targetId)delete object.trigger;else object.trigger.condition.targetId=targetId;}
  if(object.switchPuzzle){const order=object.switchPuzzle.order.map(id=>ids.get(id));if(order.some(id=>!id)){delete object.switchPuzzle;if(object.trigger?.event==='sequence')delete object.trigger;}else {object.switchPuzzle.order=order;object.switchPuzzle.progress=0;object.switchPuzzle.completed=false;object.switchPuzzle.failureEffects=(object.switchPuzzle.failureEffects??[]).filter(e=>ids.has(e.targetId)).map(e=>({...e,targetId:ids.get(e.targetId)}));}}
  if(object.placementPuzzle)object.placementPuzzle.completed=false;
  if (object.linkId) {
    object.linkId = ids.get(object.linkId);
    if (!object.linkId) delete object.linkId;
  }
  if (object.trigger?.effects) {
    const effects = object.trigger.effects.filter(effect => ids.has(effect.targetId))
      .map(effect => ({ ...effect, targetId: ids.get(effect.targetId) }));
    if (effects.length) object.trigger.effects = effects;
    else delete object.trigger;
  }
  delete object.triggerFired;
  if (object.targetMapId === mapId) delete object.targetMapId;
}

function capturePiece(map, area, name, requireGame) {
  const { x, y, width, height } = area;
  const tiles = map.tiles.slice(y, y + height).map(row => row.slice(x, x + width));
  const objects = [];
  for (const candidate of map.objects ?? []) {
    const footprint = propTiles(candidate);
    if (!footprint.some(tile => inside(tile, area))) continue;
    requireGame(footprint.every(tile => inside(tile, area)), `Include the whole footprint of ${candidate.name} in the selection.`, 409);
    objects.push({ ...structuredClone(candidate), ...relative(candidate, area) });
  }
  const ids = new Map(objects.map(object => [object.id, object.id]));
  for (const object of objects) remapObjectReferences(object, ids);

  const captureCells = (cells = {}) => Object.fromEntries(Object.entries(cells).flatMap(([key, value]) => {
    const [cell] = readLink(key);
    return inside(cell, area) ? [[pointKey(relative(cell, area)), value]] : [];
  }));
  const elevationLinks = [];
  for (const [key, kind] of Object.entries(map.elevationLinks ?? {})) {
    const [from, to] = readLink(key);
    if (from && to && inside(from, area) && inside(to, area)) {
      elevationLinks.push({ from: relative(from, area), to: relative(to, area), kind });
    }
  }
  return {
    id: randomUUID(), name, width, height, tiles, objects,
    elevations: captureCells(map.elevations), roofs: captureCells(map.roofOverrides), elevationLinks,
  };
}

function rotatedObject(object, piece, rotation) {
  const footprint = propTiles(object).map(point => rotatePresetPoint(point, piece.width, piece.height, rotation));
  return {
    ...structuredClone(object),
    x: Math.min(...footprint.map(point => point.x)),
    y: Math.min(...footprint.map(point => point.y)),
    rotation: ((object.rotation ?? 0) + rotation) % 4,
  };
}

function stampPiece(state, map, piece, origin, rotation, { requireGame, validateObjectPosition }) {
  const size = presetSize(piece.width, piece.height, rotation);
  const area = { ...origin, ...size };
  requireGame(area.x + area.width <= map.width && area.y + area.height <= map.height,
    'Choose enough space for the entire template.', 409);
  requireGame((map.objects?.length ?? 0) + piece.objects.length <= 300, 'This map cannot fit more than 300 objects.', 409);
  const placed = structuredClone(map);
  placed.objects ??= [];
  placed.roofOverrides ??= {};
  placed.elevations ??= {};
  placed.elevationLinks ??= {};
  const destination = ({ x, y }) => translate(rotatePresetPoint({ x, y }, piece.width, piece.height, rotation), origin);

  for (let y = 0; y < piece.height; y++) {
    for (let x = 0; x < piece.width; x++) {
      const point = { x, y };
      const target = destination(point);
      const sourceKey = pointKey(point);
      const targetKey = pointKey(target);
      placed.tiles[target.y][target.x] = piece.tiles[y][x];
      const roof = piece.roofs[sourceKey];
      const elevation = piece.elevations[sourceKey];
      if (roof) placed.roofOverrides[targetKey] = roof;
      else delete placed.roofOverrides[targetKey];
      if (elevation) placed.elevations[targetKey] = elevation;
      else delete placed.elevations[targetKey];
    }
  }
  // Boundary links belong to the old terrain and need to be reconnected by the DM after stamping.
  for (const key of Object.keys(placed.elevationLinks)) {
    if (readLink(key).some(point => inside(point, area))) delete placed.elevationLinks[key];
  }
  for (const { from, to, kind } of piece.elevationLinks) {
    placed.elevationLinks[linkKey(destination(from), destination(to))] = kind;
  }

  for (const object of placed.objects) {
    const definition = propType(object.type);
    for (const point of propTiles(object)) {
      if (!inside(point, area)) continue;
      requireGame(acceptsProp(placed, point.x, point.y, definition?.bridge),
        `Move ${object.name} before stamping terrain over it.`, 409);
    }
  }
  const ids = new Map(piece.objects.map(object => [object.id, randomUUID()]));
  for (const object of piece.objects) {
    const rotated = rotatedObject(object, piece, rotation);
    Object.assign(rotated, translate(rotated, origin), { id: ids.get(object.id) });
    remapObjectReferences(rotated, ids, map.id);
    validateObjectPosition(state, placed, rotated);
    placed.objects.push(rotated);
  }

  const occupied = state.actors.filter(actor => actor.mapId === map.id && actor.hp > 0 && !isAirborne(actor));
  for (const spot of [map.spawn, ...occupied]) {
    const cells = spaceTiles(spot).filter(tile => inside(tile, area));
    if (!cells.length) continue;
    const walkable = !isWalkableSpace(map, spot) || isWalkableSpace(placed, spot);
    const elevationUnchanged = cells.every(({ x, y }) => elevationAt(placed, x, y) === elevationAt(map, x, y));
    requireGame(walkable && elevationUnchanged, 'Move creatures and the party spawn clear before placing this template.', 409);
  }

  Object.assign(map, placed);
}

export function presetView(state) {
  return {
    dungeonPieces: (state.dungeonPieces ?? []).map(({ id, name, width, height, objects }) => ({
      id, name, width, height, objectCount: objects.length,
    })),
    enemyGroups: (state.enemyGroups ?? []).map(groupLayout).map(({ id, name, width, height, members }) => ({
      id, name, width, height, members,
    })),
  };
}

export function presetActions({ requireGame, text, integer, findMap, coordinates, validateObjectPosition, makePlacement }) {
  function findPreset(collection, id, label) {
    const preset = (collection ?? []).find(candidate => candidate.id === id);
    requireGame(preset, `That ${label} is unavailable.`, 404);
    return preset;
  }

  return {
    saveDungeonPiece(state, _session, data) {
      const map = findMap(state, data.mapId);
      const existing = state.dungeonPieces ?? [];
      requireGame(existing.length < MAX_PRESETS, `This campaign already has ${MAX_PRESETS} templates.`, 409);
      const area = selectionBounds(coordinates(map, data.x1, data.y1), coordinates(map, data.x2, data.y2));
      requireGame(area.width <= MAX_PIECE_SIZE && area.height <= MAX_PIECE_SIZE,
        `Choose a template no larger than ${MAX_PIECE_SIZE} by ${MAX_PIECE_SIZE} tiles.`);
      const piece = capturePiece(map, area, text(data.name, 60, 'a template name'), requireGame);
      state.dungeonPieces = [...existing, piece];
    },

    stampDungeonPiece(state, _session, data) {
      const map = findMap(state, data.mapId);
      const piece = findPreset(state.dungeonPieces, data.presetId, 'template');
      const origin = coordinates(map, data.x, data.y);
      const rotation = integer(data.rotation ?? 0, 0, 3, 'Rotation');
      stampPiece(state, map, piece, origin, rotation, { requireGame, validateObjectPosition });
    },

    deleteDungeonPiece(state, _session, data) {
      findPreset(state.dungeonPieces, data.presetId, 'template');
      state.dungeonPieces = state.dungeonPieces.filter(({ id }) => id !== data.presetId);
    },

    saveEnemyGroup(state, _session, data) {
      const existing = state.enemyGroups ?? [];
      requireGame(existing.length < MAX_PRESETS, `This campaign already has ${MAX_PRESETS} enemy groups.`, 409);
      requireGame(Array.isArray(data.members) && data.members.length > 0 && data.members.length <= MAX_GROUP_MEMBERS,
        `Choose 1 to ${MAX_GROUP_MEMBERS} creatures for this group.`);
      const name = text(data.name, 60, 'an enemy group name');
      const members = data.members.map(member => {
        requireGame(monsterIds.has(member?.monsterId), 'Choose creatures from the bestiary.');
        return {
          monsterId: member.monsterId,
          name: typeof member.name === 'string' && member.name.trim() ? text(member.name, 48, 'a creature name') : undefined,
          x: integer(member.x, -12, 12, 'Column offset'),
          y: integer(member.y, -12, 12, 'Row offset'),
          hidden: member.hidden === true,
        };
      });
      const x = Math.min(...members.map(member => member.x));
      const y = Math.min(...members.map(member => member.y));
      const group = groupLayout({ id: randomUUID(), name, members: members.map(member => ({ ...member, ...relative(member, { x, y }) })) });
      requireGame(group.members.every((member, index) => !group.members.slice(0, index).some(other => spacesOverlap(member, other))),
        'Give each creature distinct squares for its full size in the formation.');
      state.enemyGroups = [...existing, group];
    },

    spawnEnemyGroup(state, _session, data) {
      const map = findMap(state, data.mapId);
      const group = groupLayout(findPreset(state.enemyGroups, data.presetId, 'enemy group'));
      requireGame(state.actors.length + group.members.length <= 240, 'This campaign cannot fit more than 240 creatures.', 409);
      const origin = coordinates(map, data.x, data.y);
      const rotation = integer(data.rotation ?? 0, 0, 3, 'Rotation');
      const placements = [];
      for (const member of group.members) {
        const point = translate(rotatePresetCreature(member, group.width, group.height, rotation), origin);
        const actor = { ...member, ...point, kind: 'enemy', mapId: map.id, color: '#ae6659' };
        requireGame(groundSpaceOpen(state, map, actor, undefined, placements), `Choose space for every creature in ${group.name}.`, 409);
        placements.push(actor);
      }
      state.actors.push(...placements.map(makePlacement));
    },

    deleteEnemyGroup(state, _session, data) {
      findPreset(state.enemyGroups, data.presetId, 'enemy group');
      state.enemyGroups = state.enemyGroups.filter(({ id }) => id !== data.presetId);
    },
  };
}
