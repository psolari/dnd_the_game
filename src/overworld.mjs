import { randomUUID } from 'node:crypto';
import { encounterAt } from './encounters.mjs';

export const locationKinds = ['town', 'forest', 'mountain', 'dungeon'];
const empty = () => ({ name: 'Overworld', locations: [], roads: [], requests: [] });
const tidy = (value, max) => typeof value === 'string' && value.length <= max ? value.trim() : null;
const within = (value, limit) => Number.isInteger(value) && value >= 0 && value <= limit;
const validArt = art => art == null || typeof art === 'string' && art.length <= 45000
  && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(art);

export function validateOverworld(world, maps, check) {
  if (world === undefined) return;
  check(world && tidy(world.name, 60) && validArt(world.art), 'Invalid regional map.');
  check(Array.isArray(world.locations) && world.locations.length <= 120 && Array.isArray(world.roads)
    && world.roads.length <= 240 && Array.isArray(world.requests) && world.requests.length <= 240, 'Invalid regional map entries.');
  const ids = new Set();
  for (const item of world.locations) {
    check(item && typeof item.id === 'string' && item.id.length <= 100 && !ids.has(item.id) && tidy(item.name, 60)
      && tidy(item.description, 600) !== null && locationKinds.includes(item.kind) && typeof item.shared === 'boolean'
      && within(item.x, 1000) && within(item.y, 600)
      && (item.sceneId === null || maps.some(map => map.id === item.sceneId)), 'Invalid regional location.');
    ids.add(item.id);
  }
  const roads = new Set();
  for (const road of world.roads) {
    check(Array.isArray(road) && road.length === 2 && road[0] !== road[1] && road.every(id => ids.has(id)), 'Invalid road endpoints.');
    const key = JSON.stringify([...road].sort());
    check(!roads.has(key), 'Duplicate road.');
    roads.add(key);
  }
  const requested = new Set();
  for (const row of world.requests) {
    check(row && typeof row.id === 'string' && typeof row.actorId === 'string' && !requested.has(row.actorId)
      && ids.has(row.locationId) && maps.some(map => map.id === row.from) && maps.some(map => map.id === row.to),
    'Invalid regional travel request.');
    requested.add(row.actorId);
  }
}

export function cleanOverworld(state) {
  const world = state.overworld;
  if (!world) return;
  for (const item of world.locations) if (!state.maps.some(map => map.id === item.sceneId)) item.sceneId = null;
  world.requests = world.requests.filter(row => {
    const location = world.locations.find(item => item.id === row.locationId);
    return location?.shared && location.sceneId === row.to
      && state.actors.some(actor => actor.id === row.actorId && actor.mapId === row.from && actor.hp > 0);
  });
}

export function overworldView(state, session, full) {
  const world = state.overworld ?? empty();
  if (full) return { ...world, requests: world.requests.map(row => ({
    ...row, actorName: state.actors.find(actor => actor.id === row.actorId)?.name,
  })) };
  const locations = world.locations.filter(item => item.shared);
  const ids = new Set(locations.map(item => item.id));
  return {
    name: world.name,
    locations: locations.map(({ id, name, description, kind, x, y, sceneId }) => ({ id, name, description, kind, x, y, linked: Boolean(sceneId) })),
    roads: world.roads.filter(road => road.every(id => ids.has(id))),
    requests: world.requests.filter(row => row.actorId === (session.previewActorId ?? session.characterId))
      .map(({ locationId }) => ({ locationId })),
  };
}

export function overworldActions({ requireGame, transferCharacters, controlled, tell }) {
  return {
    editOverworld(state, _session, data) {
      const old = state.overworld ?? empty();
      const next = { ...old, locations: [...old.locations], roads: [...old.roads] };
      const index = next.locations.findIndex(item => item.id === data.id);
      if (data.operation === 'settings') {
        next.name = tidy(data.name, 60);
        if (data.art !== undefined) next.art = data.art;
      } else if (data.operation === 'location') {
        requireGame(data.id == null || index >= 0, 'That location was removed.', 409);
        const item = { id: data.id ?? randomUUID(), name: tidy(data.name, 60), description: tidy(data.description ?? '', 600),
          kind: data.kind, x: data.x, y: data.y, shared: data.shared, sceneId: data.sceneId ?? null };
        if (index < 0) next.locations.push(item);
        else next.locations[index] = item;
      } else if (data.operation === 'remove') {
        requireGame(index >= 0, 'That location was removed.', 409);
        next.locations.splice(index, 1);
        next.roads = next.roads.filter(road => !road.includes(data.id));
        next.requests = next.requests.filter(row => row.locationId !== data.id);
      } else if (data.operation === 'road') {
        const road = [data.from, data.to].sort();
        const matched = next.roads.findIndex(existing => existing.includes(road[0]) && existing.includes(road[1]));
        if (matched < 0) next.roads.push(road);
        else next.roads.splice(matched, 1);
      } else requireGame(false, 'Choose a regional map operation.');
      validateOverworld(next, state.maps, requireGame);
      state.overworld = next;
    },
    requestOverworldVisit(state, session, data) {
      requireGame(session.role === 'player', 'Only players can request a visit.', 403);
      const actor = controlled(state, session);
      const item = state.overworld?.locations.find(location => location.id === data.locationId && location.shared);
      requireGame(item?.sceneId && state.maps.some(map => map.id === item.sceneId) && actor.hp > 0
        && actor.mapId !== item.sceneId, 'That visit is unavailable.', 409);
      state.overworld.requests = state.overworld.requests.filter(row => row.actorId !== actor.id);
      state.overworld.requests.push({ id: randomUUID(), actorId: actor.id, locationId: item.id, from: actor.mapId, to: item.sceneId });
    },
    resolveOverworldVisit(state, _session, data) {
      const world = state.overworld;
      const row = world?.requests.find(entry => entry.id === data.requestId);
      requireGame(row && typeof data.approve === 'boolean', 'That request is no longer available.', 409);
      if (data.approve) {
        const item = world.locations.find(location => location.id === row.locationId && location.shared && location.sceneId === row.to);
        const actor = state.actors.find(entry => entry.id === row.actorId && entry.mapId === row.from && entry.hp > 0);
        const map = state.maps.find(entry => entry.id === row.to);
        requireGame(item && actor && map && !encounterAt(state, row.from), 'Finish combat or review the updated visit.', 409);
        transferCharacters(state, [actor], map);
        tell(state, `${actor.name} arrives at ${item.name}.`).mapId = map.id;
      }
      world.requests = world.requests.filter(entry => entry !== row);
    },
  };
}
