import { randomUUID } from 'node:crypto';
import { isPrivatePlayerEntry, journalView } from './campaign-journal.mjs';
import { setTravelMotion } from './travel.mjs';
import { encounterAt } from './encounters.mjs';

export const locationKinds = ['town', 'forest', 'mountain', 'dungeon'];
const empty = () => ({ name: 'Overworld', locations: [], roads: [], requests: [] });
const tidy = (value, max) => typeof value === 'string' && value.length <= max ? value.trim() : null;
const within = (value, limit) => Number.isInteger(value) && value >= 0 && value <= limit;
const validArt = art => art == null || typeof art === 'string' && art.length <= 45000
  && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(art);

const canSee = (item, actorId) => Boolean(item && (item.shared || item.discovered?.includes(actorId)));
const roadKey = (a, b) => JSON.stringify([a, b].sort());
const markKinds = ['note', 'quest', 'poi'];
const journalIds = (state, full, sessionId, privateAccountId) =>
  new Set(journalView(state, { full, sessionId, privateAccountId }).map(entry => entry.id));
const validIds = (ids, limit) => Array.isArray(ids) && ids.length <= limit && new Set(ids).size === ids.length
  && ids.every(id => typeof id === 'string' && id.length <= 100);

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
    check(item.discovered === undefined || validIds(item.discovered, 240), 'Invalid location discovery list.');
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
  check(world.playerMarkers === undefined || typeof world.playerMarkers === 'boolean', 'Invalid marker permission.');
  check(Array.isArray(world.markers ?? []) && (world.markers?.length ?? 0) <= 240, 'Too many regional markers.');
  const marks = new Set();
  for (const mark of world.markers ?? []) {
    check(mark && typeof mark.id === 'string' && !marks.has(mark.id) && typeof mark.authorId === 'string'
      && typeof mark.shared === 'boolean' && tidy(mark.name, 60) && tidy(mark.body, 600) !== null
      && markKinds.includes(mark.kind) && within(mark.x, 1000) && within(mark.y, 600)
      && (mark.journalId === null || typeof mark.journalId === 'string'), 'Invalid regional marker.');
    marks.add(mark.id);
  }
  check(Array.isArray(world.routes ?? []) && (world.routes?.length ?? 0) <= 240, 'Too many regional routes.');
  const routeKeys = new Set();
  for (const route of world.routes ?? []) {
    const key = route && roadKey(route.from, route.to);
    check(route && roads.has(key) && !routeKeys.has(key) && maps.some(map => map.id === route.mapId && map.travel)
      && tidy(route.distance, 60) !== null, 'Invalid scrolling route.');
    routeKeys.add(key);
  }
  if (world.journey != null) {
    const trip = world.journey;
    check(validIds(trip.actors, 240) && trip.actors.length && trip.from !== trip.to
      && maps.some(map => map.id === trip.from && !map.travel) && maps.some(map => map.id === trip.to && !map.travel)
      && maps.some(map => map.id === trip.mapId && map.travel), 'Invalid overworld journey.');
  }
}

export function cleanOverworld(state) {
  const world = state.overworld;
  if (!world) return;
  for (const item of world.locations) if (!state.maps.some(map => map.id === item.sceneId)) item.sceneId = null;
  if (world.routes) world.routes = world.routes.filter(route => state.maps.some(map => map.id === route.mapId && map.travel));
  world.requests = world.requests.filter(row => {
    const location = world.locations.find(item => item.id === row.locationId);
    return canSee(location, row.actorId) && location.sceneId === row.to
      && state.actors.some(actor => actor.id === row.actorId && actor.mapId === row.from && actor.hp > 0);
  });
}

export function overworldView(state, session, full, viewerSessionId = session.id) {
  const world = state.overworld ?? empty();
  const trip = world.journey;
  if (full) {
    const privateEntries = new Set((state.journal ?? []).filter(isPrivatePlayerEntry).map(entry => entry.id));
    return {
      ...world,
      markers: (world.markers ?? []).map(mark => privateEntries.has(mark.journalId) ? { ...mark, journalId: null } : mark),
      journey: trip && { ...trip, moving: state.maps.find(map => map.id === trip.mapId)?.travel?.startedAt != null },
      requests: world.requests.map(row => ({ ...row, actorName: state.actors.find(actor => actor.id === row.actorId)?.name })),
    };
  }
  const viewer = session.previewActorId ?? session.characterId;
  const locations = world.locations.filter(item => canSee(item, viewer));
  const entries = journalIds(state, false, viewerSessionId, session.role === 'player' ? session.id : undefined);
  const ids = new Set(locations.map(item => item.id));
  return {
    name: world.name,
    playerMarkers: world.playerMarkers === true,
    markers: (world.markers ?? []).filter(mark => mark.shared || mark.authorId === viewerSessionId)
      .map(({ id, name, body, kind, x, y, journalId, authorId }) => ({
        id, name, body, kind, x, y, journalId: entries.has(journalId) ? journalId : null, own: authorId === viewerSessionId,
      })),
    routes: (world.routes ?? []).filter(route => ids.has(route.from) && ids.has(route.to))
      .map(({ from, to, distance }) => ({ from, to, distance })),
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
        if (typeof data.playerMarkers === 'boolean') next.playerMarkers = data.playerMarkers;
      } else if (data.operation === 'location') {
        requireGame(data.id == null || index >= 0, 'That location was removed.', 409);
        const item = { id: data.id ?? randomUUID(), name: tidy(data.name, 60), description: tidy(data.description ?? '', 600),
          kind: data.kind, x: data.x, y: data.y, shared: data.shared, sceneId: data.sceneId ?? null,
          discovered: next.locations[index]?.discovered ?? [] };
        if (index < 0) next.locations.push(item);
        else next.locations[index] = item;
      } else if (data.operation === 'remove') {
        requireGame(index >= 0, 'That location was removed.', 409);
        next.locations.splice(index, 1);
        next.roads = next.roads.filter(road => !road.includes(data.id));
        next.requests = next.requests.filter(row => row.locationId !== data.id);
        next.routes = (next.routes ?? []).filter(route => route.from !== data.id && route.to !== data.id);
      } else if (data.operation === 'road') {
        const road = [data.from, data.to].sort();
        const matched = next.roads.findIndex(existing => existing.includes(road[0]) && existing.includes(road[1]));
        if (matched < 0) next.roads.push(road);
        else {
          next.roads.splice(matched, 1);
          next.routes = (next.routes ?? []).filter(route => roadKey(route.from, route.to) !== roadKey(...road));
        }
      } else if (data.operation === 'discovery') {
        requireGame(index >= 0 && typeof data.reveal === 'boolean'
          && (data.actorId == null || state.actors.some(actor => actor.id === data.actorId && actor.kind === 'player')),
        'Choose a valid location and character.');
        const item = { ...next.locations[index] };
        if (data.actorId == null) {
          item.shared = data.reveal;
          if (!data.reveal) item.discovered = [];
        } else {
          requireGame(data.reveal || !item.shared, 'Hide the public location before removing individual access.', 409);
          const list = (item.discovered ?? []).filter(id => id !== data.actorId);
          item.discovered = data.reveal ? [...list, data.actorId] : list;
        }
        next.locations[index] = item;
      } else if (data.operation === 'route') {
        const key = roadKey(data.from, data.to);
        next.routes = (next.routes ?? []).filter(route => roadKey(route.from, route.to) !== key);
        if (data.mapId) next.routes.push({ from: data.from, to: data.to, mapId: data.mapId, distance: tidy(data.distance ?? '', 60) });
      } else requireGame(false, 'Choose a regional map operation.');
      validateOverworld(next, state.maps, requireGame);
      state.overworld = next;
    },
    editOverworldMarker(state, session, data) {
      const full = session.role === 'dm';
      const world = state.overworld ?? empty();
      const markers = [...(world.markers ?? [])];
      const index = markers.findIndex(mark => mark.id === data.id);
      const old = markers[index];
      requireGame(data.id == null || (old && (full || old.authorId === session.id)), 'That marker is unavailable.', 403);
      if (data.remove === true) {
        requireGame(old, 'Choose a marker to remove.', 404);
        markers.splice(index, 1);
      } else {
        requireGame(full || (session.characterId && world.playerMarkers === true), 'The DM has not enabled player markers.', 403);
        requireGame(full || data.shared !== true, 'Only the DM can publish markers.', 403);
        requireGame(!data.journalId || journalIds(state, full, session.id, full ? undefined : session.id).has(data.journalId), 'That journal entry is unavailable.', 404);
        const mark = { id: old?.id ?? randomUUID(), authorId: old?.authorId ?? session.id, shared: data.shared === true,
          name: tidy(data.name, 60), body: tidy(data.body ?? '', 600), kind: data.kind, x: data.x, y: data.y, journalId: data.journalId || null };
        if (index < 0) markers.push(mark);
        else markers[index] = mark;
      }
      const next = { ...world, markers };
      validateOverworld(next, state.maps, requireGame);
      state.overworld = next;
    },
    manageOverworldJourney(state, _session, data) {
      const world = state.overworld;
      const mapFor = id => state.maps.find(map => map.id === id);
      requireGame(world, 'Set up an overworld route first.', 409);
      if (data.operation === 'start') {
        requireGame(!world.journey, 'Finish the current overworld journey first.', 409);
        const key = roadKey(data.from, data.to);
        const route = world.routes?.find(entry => roadKey(entry.from, entry.to) === key);
        const from = mapFor(world.locations.find(item => item.id === data.from)?.sceneId);
        const to = mapFor(world.locations.find(item => item.id === data.to)?.sceneId);
        const travel = route && mapFor(route.mapId);
        requireGame(from && to && from.id !== to.id && !from.travel && !to.travel && travel?.travel
          && travel.travel.startedAt == null && ![from, to, travel].some(map => encounterAt(state, map.id)),
        'Choose linked locations and an idle scrolling scene outside combat.', 409);
        const actors = state.actors.filter(actor => actor.kind === 'player' && actor.mapId === from.id);
        requireGame(actors.length && !state.actors.some(actor => actor.mapId === travel.id && actor.kind === 'player'),
          'The origin needs characters and the scrolling scene must be clear of players.', 409);
        transferCharacters(state, actors, travel);
        setTravelMotion(state, { mapId: travel.id, moving: true }, { tell });
        world.journey = { from: from.id, to: to.id, mapId: travel.id, actors: actors.map(actor => actor.id) };
        return;
      }
      const trip = world.journey;
      requireGame(trip, 'There is no overworld journey underway.', 409);
      const travel = mapFor(trip.mapId);
      if (['pause', 'resume'].includes(data.operation)) {
        setTravelMotion(state, { mapId: trip.mapId, moving: data.operation === 'resume' }, { tell });
        return;
      }
      requireGame(['arrive', 'return'].includes(data.operation), 'Choose how to end the journey.');
      const destination = mapFor(data.operation === 'arrive' ? trip.to : trip.from);
      requireGame(destination && travel?.travel && !encounterAt(state, travel.id) && !encounterAt(state, destination.id),
        'End any encounters before leaving the journey.', 409);
      if (travel.travel.startedAt != null) setTravelMotion(state, { mapId: travel.id, moving: false }, { tell });
      const actors = state.actors.filter(actor => trip.actors.includes(actor.id) && actor.mapId === trip.mapId);
      transferCharacters(state, actors, destination);
      delete world.journey;
      tell(state, `The travelers arrive at ${destination.name}.`).mapId = destination.id;
    },
    requestOverworldVisit(state, session, data) {
      requireGame(session.role === 'player', 'Only players can request a visit.', 403);
      const actor = controlled(state, session);
      const item = state.overworld?.locations.find(location => location.id === data.locationId && canSee(location, actor.id));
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
        const item = world.locations.find(location => location.id === row.locationId && canSee(location, row.actorId) && location.sceneId === row.to);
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
