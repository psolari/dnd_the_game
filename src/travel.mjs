import { randomUUID } from 'node:crypto';
import { materializeRoute, travelDistance, TRAVEL_BLUEPRINTS } from '../public/travel-route.mjs';
import { propType } from '../public/prop-catalog.mjs';
import { standardObject } from './map-prefabs.mjs';
import { isWalkable } from './maps.mjs';

const MAX_MAPS = 24;
const actorActions = new Set([
  'move', 'step', 'attack', 'cast', 'combatAction', 'stand', 'deathSave',
  'approachObject', 'interactObject', 'searchObjects', 'standFromSeat', 'deleteActor',
]);
const mapActions = new Set([
  'setTile', 'paintTiles', 'paintRoof', 'paintElevation', 'setElevationLink', 'setSpawn',
  'spawnActor', 'placeObject', 'updateObject', 'deleteObject', 'resetObjectTrigger', 'carveDungeon',
  'saveDungeonPiece', 'stampDungeonPiece', 'spawnEnemyGroup',
]);

class TravelError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function routeSeed(id) {
  let result = 2166136261;
  for (const character of id) result = Math.imul(result ^ character.charCodeAt(0), 16777619);
  return result >>> 0;
}

function recipeFrom(source) {
  const props = Array.from({ length: source.height }, () => []);
  for (const object of source.objects ?? []) {
    const kind = propType(object.type);
    if (!object.hidden && kind && !kind.interaction && props[object.y]) {
      props[object.y].push({ type: object.type, x: object.x, rotation: object.rotation ?? 0 });
    }
  }
  return { tiles: source.tiles.map(row => [...row]), props, elevations: { ...source.elevations } };
}

function playableWindow(map, distance) {
  const scene = materializeRoute(map, distance);
  scene.objects = scene.objects.map(object =>
    standardObject(object.id, object.type, object.x, object.y, { rotation: object.rotation, lit: object.lit }));
  return scene;
}

export function createTravelMap(state, data) {
  if (state.maps.length >= MAX_MAPS) throw new TravelError('This campaign already has 24 maps.', 409);
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 64) : '';
  if (!name) throw new TravelError('Enter a name for this journey.');
  const blueprint = data.blueprint ?? 'forest-road';
  if (!TRAVEL_BLUEPRINTS.some(([id]) => id === blueprint)) throw new TravelError('Choose a travel blueprint.');
  const pace = data.pace ?? 1.25;
  if (!Number.isFinite(pace) || pace < 0.25 || pace > 4) {
    throw new TravelError('Choose a travel pace from 0.25 to 4 tiles per second.');
  }

  const source = blueprint === 'map' ? state.maps.find(map => map.id === data.sourceMapId && !map.travel) : null;
  if (blueprint === 'map' && !source) throw new TravelError('Choose a static map to repeat.');
  const id = randomUUID();
  const width = source?.width ?? 17;
  const height = Math.max(20, Math.min(30, source?.height ?? 26));
  const pathX = Math.min(width - 3, Math.max(2, source?.spawn.x ?? Math.floor(width / 2)));
  const map = {
    id, name, width, height, lighting: source?.lighting ?? (blueprint === 'underpass' ? 'dusk' : 'day'),
    ...(source?.vision ? { vision: structuredClone(source.vision) } : {}),
    travel: {
      blueprint, pace, seed: routeSeed(id), pathX, spawn: { x: pathX, y: height - 8 },
      distance: 0, startedAt: null, ...(source ? { recipe: recipeFrom(source) } : {}),
    },
  };
  state.maps.push(playableWindow(map, 0));
}

function preserveStop(state, map) {
  const occupants = state.actors.filter(actor => actor.mapId === map.id && actor.kind !== 'player');
  const base = playableWindow(map, map.travel.distance);
  const modified = JSON.stringify(base.tiles) !== JSON.stringify(map.tiles)
    || JSON.stringify(base.objects) !== JSON.stringify(map.objects)
    || Object.keys(map.roofOverrides ?? {}).length
    || JSON.stringify(base.spawn) !== JSON.stringify(map.spawn)
    || Object.keys(map.elevationLinks ?? {}).length
    || JSON.stringify(base.elevations ?? {}) !== JSON.stringify(map.elevations ?? {});
  if (!modified && !occupants.length) return;
  if (state.maps.length >= MAX_MAPS) throw new TravelError('There is no room to save another travel stop. Clear the stop before continuing.', 409);
  const { travel, travelRowOffset, ...stop } = structuredClone(map);
  const suffix = ` · Stop at ${travel.distance * 5} ft`;
  stop.id = randomUUID();
  stop.name = `${map.name.slice(0, 64 - suffix.length)}${suffix}`;
  state.maps.push(stop);
  for (const memory of Object.values(state.exploration ?? {})) {
    const known = memory[`${map.id}:${travel.distance}`];
    if (known) memory[stop.id] = structuredClone(known);
  }
  for (const actor of occupants) {
    actor.mapId = stop.id;
    delete actor.lastMove;
  }
}

function setFormation(state, map, repairOnly = false) {
  const players = state.actors.filter(actor => actor.mapId === map.id && actor.kind === 'player');
  const party = repairOnly ? players.filter(actor => !isWalkable(map, actor.x, actor.y)) : players;
  if (!party.length) return;
  const occupied = new Set(players.filter(actor => !party.includes(actor)).map(actor => `${actor.x},${actor.y}`));
  const candidates = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = map.travel.pathX - 1; x <= map.travel.pathX + 1; x++) {
      if (isWalkable(map, x, y) && !occupied.has(`${x},${y}`)) candidates.push({ x, y });
    }
  }
  candidates.sort((a, b) =>
    Math.abs(a.x - map.spawn.x) + Math.abs(a.y - map.spawn.y)
    - Math.abs(b.x - map.spawn.x) - Math.abs(b.y - map.spawn.y));
  if (party.length > candidates.length) throw new TravelError('This route does not have enough room for the whole party.', 409);
  for (const [index, actor] of party.entries()) {
    Object.assign(actor, candidates[index]);
    delete actor.lastMove;
    delete actor.seatedAt;
  }
}

export function setTravelMotion(state, data, { tell, now = Date.now() } = {}) {
  const map = state.maps.find(entry => entry.id === (data.mapId ?? state.mapId));
  if (!map?.travel) throw new TravelError('Choose a scrolling travel map.', 404);
  if (map.id !== state.mapId) throw new TravelError('Bring the party to the travel map first.', 409);
  if (typeof data.moving !== 'boolean') throw new TravelError('Choose whether to start or pause travel.');
  if (state.combat) throw new TravelError('Finish the encounter before changing travel.', 409);
  const travel = { ...map.travel };
  if ((travel.startedAt != null) === data.moving) return false;
  if (data.moving) {
    preserveStop(state, map);
    travel.startedAt = now;
    const clean = playableWindow({ ...map, travel }, travel.distance);
    delete clean.roofOverrides;
    delete clean.elevationLinks;
    setFormation(state, clean);
    state.maps[state.maps.indexOf(map)] = clean;
    tell?.(state, `The party sets out along ${map.name}.`);
  } else {
    travel.distance = Math.round(travelDistance(travel, now));
    travel.startedAt = null;
    const stopped = playableWindow({ ...map, travel }, travel.distance);
    setFormation(state, stopped, true);
    state.maps[state.maps.indexOf(map)] = stopped;
    tell?.(state, `The party pauses at ${map.name}.`);
  }
}

export function travelActionBlocked(state, session, data) {
  const moving = mapId => state.maps.find(map => map.id === mapId)?.travel?.startedAt != null;
  if (['activateMap', 'startCombat'].includes(data.type)) return moving(state.mapId);
  if (mapActions.has(data.type)) return moving(data.mapId ?? state.mapId);
  const dropsLight = data.type === 'useItem' && data.lightAction === 'drop';
  if (!actorActions.has(data.type) && data.type !== 'updateActor' && !dropsLight) return false;
  const actorId = session.role === 'player' ? session.characterId : data.actorId;
  const actorMap = state.actors.find(actor => actor.id === actorId)?.mapId ?? state.mapId;
  if (data.type === 'updateActor') {
    return (data.x != null || data.y != null || data.mapId != null) && (moving(actorMap) || moving(data.mapId));
  }
  return moving(actorMap);
}

export function projectTravelMap(map, { restricted = false, now = Date.now() } = {}) {
  if (!map.travel) return map;
  const moving = map.travel.startedAt != null;
  if (!restricted) return moving ? { ...map, travel: { ...map.travel, sampledAt: now } } : map;
  const { recipe, ...travel } = map.travel;
  if (!moving) return { ...map, travel };
  const projectedAt = Math.floor(travelDistance(travel, now));
  const scene = materializeRoute(map, projectedAt);
  return { ...scene, travel: { ...travel, sampledAt: now, projected: true, projectedAt } };
}
