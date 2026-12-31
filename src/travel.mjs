import { randomUUID } from 'node:crypto';
import { materializeRoute, travelDistance, TRAVEL_BLUEPRINTS } from '../public/travel-route.mjs';
import { propTiles, propType } from '../public/prop-catalog.mjs';
import { clearSeat } from './scene-objects.mjs';
import { standardObject } from './map-prefabs.mjs';
import { groundSpaceOpen, nearestGroundSpace } from './creature-space.mjs';
import { encounterAt } from './encounters.mjs';
import { computeVisibility, SIGHT } from './vision.mjs';

const MAX_MAPS = 24;
const actorActions = new Set([
  'move', 'step', 'jump', 'fly', 'attack', 'attackObject', 'shiftObject', 'cast', 'combatAction', 'stand', 'deathSave', 'unarmedControl', 'escapeGrapple', 'releaseGrapple',
  'approachObject', 'traverseRope', 'rotateMechanism', 'setWeaponSheathed', 'interactObject', 'hide', 'searchObjects', 'standFromSeat', 'deleteActor',
]);
const mapActions = new Set([
  'setTile', 'paintTiles', 'paintRoof', 'paintElevation', 'setElevationLink', 'setSpawn',
  'spawnActor', 'placeObject', 'updateObject', 'configureRope', 'resetMechanism', 'deleteObject', 'releaseEnvironmentalAttack', 'rearmEnvironmentalAttack', 'advanceTriggers', 'resetObjectTrigger', 'carveDungeon',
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
    standardObject(object.id, object.type, object.x, object.y, structuredClone(object)));
  return scene;
}

function validatePace(pace) {
  if (!Number.isFinite(pace) || pace < 0.25 || pace > 4) {
    throw new TravelError('Choose a travel pace from 0.25 to 4 tiles per second.');
  }
}

function findTravelMap(state, mapId) {
  const map = state.maps.find(entry => entry.id === (mapId ?? state.mapId));
  if (!map?.travel) throw new TravelError('Choose a scrolling travel map.', 404);
  return map;
}

export function createTravelMap(state, data) {
  if (state.maps.length >= MAX_MAPS) throw new TravelError('This campaign already has 24 maps.', 409);
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 64) : '';
  if (!name) throw new TravelError('Enter a name for this journey.');
  const blueprint = data.blueprint ?? 'forest-road';
  if (!TRAVEL_BLUEPRINTS.some(([id]) => id === blueprint)) throw new TravelError('Choose a travel blueprint.');
  const pace = data.pace ?? 1.25;
  validatePace(pace);

  const source = blueprint === 'map' ? state.maps.find(map => map.id === data.sourceMapId && !map.travel) : null;
  if (blueprint === 'map' && !source) throw new TravelError('Choose a static map to repeat.');
  const { layers, weatherEnabled } = source?.soundscape ?? {};
  const id = randomUUID();
  const width = source?.width ?? 17;
  const height = Math.max(20, Math.min(30, source?.height ?? 26));
  const pathX = Math.min(width - 3, Math.max(2, source?.spawn.x ?? Math.floor(width / 2)));
  const map = {
    id, name, width, height, lighting: source?.lighting ?? (blueprint === 'underpass' ? 'dusk' : 'day'),
    ...(source?.vision ? { vision: structuredClone(source.vision) } : {}),
    ...(source?.weather ? { weather: { ...source.weather } } : {}),
    ...(source?.soundscape ? { soundscape: structuredClone({ layers, weatherEnabled }) } : {}),
    travel: {
      blueprint, pace, seed: routeSeed(id), pathX, spawn: { x: pathX, y: height - 8 },
      distance: 0, startedAt: null, ...(source ? { recipe: recipeFrom(source) } : {}),
    },
  };
  state.maps.push(playableWindow(map, 0));
}

function ridesWithParty(state, map, actor) {
  return actor.kind === 'player' || actor.companionFollow && !actor.hidden && actor.hp > 0
    && state.actors.some(owner => owner.id === actor.companionOwnerId && owner.mapId === map.id && owner.hp > 0);
}

function preserveStop(state, map) {
  const occupants = state.actors.filter(actor => actor.mapId === map.id && !ridesWithParty(state, map, actor));
  if (!occupants.length && !(map.objects ?? []).some(object => object.light?.itemId)) return;
  if (state.maps.length >= MAX_MAPS) {
    throw new TravelError('There is no room to save another travel stop. Clear the stop before continuing.', 409);
  }
  const { travel, travelRowOffset, travelWindowSize, ...stop } = structuredClone(map);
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

function captureRouteEdits(map, travel) {
  const previousSize = map.travelWindowSize;
  const resized = previousSize && (previousSize.width !== map.width || previousSize.height !== map.height);
  const base = resized ? null : playableWindow(map, map.travel.distance);
  const { tiles, spawn, elevations = {}, roofOverrides = {}, elevationLinks = {} } = map;
  // Dropped equipment stays at the stop so it can only be recovered once.
  const objects = (map.objects ?? []).filter(object => !object.light?.itemId);
  const edited = resized || Object.entries({ tiles, objects, elevations, roofOverrides, elevationLinks })
    .some(([field, value]) => JSON.stringify(value) !== JSON.stringify(base[field]));
  if (edited) {
    travel.recipe = structuredClone({ windowStart: -travel.distance, tiles, objects, elevations, roofOverrides, elevationLinks });
  }
  travel.spawn = { ...spawn };
}

function repairPartyPositions(state, map) {
  const players = state.actors.filter(actor => actor.mapId === map.id && ridesWithParty(state, map, actor));
  const displaced = players.filter(actor => !groundSpaceOpen(state, map, actor));
  if (!displaced.length) return;
  const reserved = [];
  const placements = [];
  for (const actor of displaced) {
    const spot = nearestGroundSpace(state, map, actor, { reserved });
    if (!spot) throw new TravelError('This route does not have enough room for the whole party.', 409);
    reserved.push({ ...spot, size: actor.size });
    placements.push({ actor, spot });
  }
  for (const { actor, spot } of placements) {
    Object.assign(actor, spot);
    delete actor.altitude;
    delete actor.lastMove;
    clearSeat(actor);
  }
}

export function setTravelPace(state, data, { now = Date.now() } = {}) {
  const { travel } = findTravelMap(state, data.mapId);
  validatePace(data.pace);
  if (travel.pace === data.pace) return false;
  if (travel.startedAt != null) {
    const anchor = Math.max(now, travel.paceChangedAt ?? travel.startedAt);
    travel.distance = travelDistance(travel, anchor);
    travel.paceChangedAt = anchor;
  }
  travel.pace = data.pace;
}

export function setTravelMotion(state, data, { tell, now = Date.now() } = {}) {
  const map = findTravelMap(state, data.mapId);
  if (map.travel.startedAt == null && map.id !== state.mapId
    && !state.actors.some(actor => actor.kind === 'player' && actor.mapId === map.id)) {
    throw new TravelError('Send characters to the travel map first.', 409);
  }
  if (typeof data.moving !== 'boolean') throw new TravelError('Choose whether to start or pause travel.');
  if (encounterAt(state, map.id)) throw new TravelError('Finish the encounter before changing travel.', 409);
  const travel = { ...map.travel };
  if ((travel.startedAt != null) === data.moving) return false;
  if (data.moving) {
    preserveStop(state, map);
    captureRouteEdits(map, travel);
    travel.startedAt = now;
    const next = playableWindow({ ...map, travel }, travel.distance);
    delete next.travelWindowSize;
    state.maps[state.maps.indexOf(map)] = next;
    for (const actor of state.actors) {
      if (actor.mapId !== map.id || (!ridesWithParty(state, map, actor) && !actor.lyingDown)) continue;
      delete actor.lastMove;
      clearSeat(actor);
    }
    const entry = tell?.(state, `The party sets out along ${map.name}.`);
    if (entry) entry.mapId = map.id;
  } else {
    travel.distance = Math.round(travelDistance(travel, now));
    travel.startedAt = null;
    delete travel.paceChangedAt;
    const stopped = playableWindow({ ...map, travel }, travel.distance);
    repairPartyPositions(state, stopped);
    state.maps[state.maps.indexOf(map)] = stopped;
    const entry = tell?.(state, `The party pauses at ${map.name}.`);
    if (entry) entry.mapId = map.id;
  }
}

export function travelActionBlocked(state, session, data) {
  const moving = mapId => state.maps.find(map => map.id === mapId)?.travel?.startedAt != null;
  if (data.type === 'activateMap') return moving(data.mapId ?? state.mapId)
    || state.actors.some(actor => actor.kind === 'player' && moving(actor.mapId));
  if (data.type === 'startCombat') return moving(state.maps.find(map => map.id === data.mapId)?.id ?? state.mapId);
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

function sceneryObject(object) {
  const { id, type, x, y, rotation, name, open, locked, lit, light, lightDiagonal, hooded, armed, spent, on } = object;
  return { id, type, x, y, rotation, name, open, locked, lit, light, lightDiagonal, hooded, armed, spent, on };
}

export function projectTravelMap(map, { restricted = false, player = false, now = Date.now() } = {}) {
  if (!map.travel) return map;
  const moving = map.travel.startedAt != null;
  const { recipe, ...travel } = map.travel;
  if (!restricted) {
    if (!moving) return player ? { ...map, travel } : map;
    const routeRecipe = player && recipe?.objects
      ? { ...recipe, objects: recipe.objects.filter(object => !object.hidden).map(sceneryObject) }
      : recipe;
    return { ...map, travel: { ...travel, recipe: routeRecipe, sampledAt: now } };
  }
  if (!moving) return { ...map, travel };
  const projectedAt = Math.floor(travelDistance(travel, now));
  const scene = materializeRoute(map, projectedAt);
  return { ...scene, travel: { ...travel, sampledAt: now, projected: true, projectedAt } };
}

export function addTravelLeadingRow(state, source, projected, viewer) {
  const distance = projected.travel?.projectedAt;
  if (!projected.travel?.projected || viewer?.mapId !== source.id || !Number.isInteger(distance)) return projected;

  // The leading row slides onto the board before the next whole-tile window.
  const scene = materializeRoute(source, distance, 1);
  const actors = state.actors.filter(actor => actor.mapId === source.id).map(actor => ({ ...actor, y: actor.y + 1 }));
  const field = computeVisibility(scene, { ...viewer, y: viewer.y + 1 }, actors);
  const visibility = scene.tiles[0].map((_, x) => field.at(x, 0));
  const tiles = scene.tiles[0].map((tile, x) => visibility[x] >= SIGHT.darkvision ? tile : 'unseen');
  const elevations = {};
  const roofOverrides = {};
  for (const [x, sight] of visibility.entries()) {
    if (sight < SIGHT.darkvision) continue;
    const height = scene.elevations[`${x},0`];
    const roof = scene.roofOverrides?.[`${x},0`];
    if (height) elevations[x] = height;
    if (roof) roofOverrides[x] = roof;
  }
  const elevationLinks = Object.fromEntries(Object.entries(scene.elevationLinks ?? {}).filter(([key]) => {
    const points = key.split(':').map(point => point.split(',').map(Number));
    return points.some(([, y]) => y === 0) && points.every(([x, y]) => field.at(x, y) >= SIGHT.darkvision);
  }));
  const objects = scene.objects.filter(object => !object.hidden && object.y === 0
    && propTiles(object).every(({ x, y }) => field.at(x, y) >= SIGHT.darkvision)).map(sceneryObject);
  return { ...projected, travel: { ...projected.travel, leadingRow: { tiles, visibility, elevations, roofOverrides, elevationLinks, objects } } };
}
