import { clearSeat } from './scene-objects.mjs';
import { encounterAt, setEncounter } from './encounters.mjs';

function planArrivals(state, map, characters, openSquare) {
  const reserved = [];
  return characters.map(actor => {
    const spot = openSquare(state, map, actor, { origin: map.spawn, reserved });
    reserved.push({ ...spot, size: actor.size });
    return { actor, spot };
  });
}

function chooseDestination(state, maps, requested, characters, { openSquare, requireGame }) {
  if (requested) {
    requireGame(requested.travel?.startedAt == null && !encounterAt(state, requested.id),
      'Pause the journey or finish the encounter on the destination map first.', 409);
    return { map: requested, arrivals: planArrivals(state, requested, characters, openSquare) };
  }

  const preferred = maps.find(map => map.id === state.mapId);
  const candidates = preferred ? [preferred, ...maps.filter(map => map !== preferred)] : maps;
  const ready = candidates.filter(map => map.travel?.startedAt == null && !encounterAt(state, map.id));
  requireGame(ready.length, 'Pause a journey or finish an encounter on a remaining map first.', 409);
  for (const map of ready) {
    try {
      return { map, arrivals: planArrivals(state, map, characters, openSquare) };
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
  requireGame(false, 'No remaining map has open space for these characters.', 409);
}

function relocate(actor, mapId, spot) {
  Object.assign(actor, { x: spot.x, y: spot.y, mapId });
  delete actor.altitude;
  delete actor.lastMove;
  clearSeat(actor);
}

function clearPassages(objects = [], mapId) {
  for (const object of objects) {
    if (object.targetMapId !== mapId) continue;
    delete object.targetMapId;
    delete object.targetPoint;
    delete object.targetStairId;
  }
}

export function deleteMap(state, data, { requireGame, openSquare }) {
  requireGame(typeof data.mapId === 'string' && data.mapId.length, 'Choose a map to delete.');
  const map = state.maps.find(({ id }) => id === data.mapId);
  requireGame(map, 'Map not found.', 404);
  const remaining = state.maps.filter(candidate => candidate !== map);
  requireGame(remaining.length, 'Keep at least one map in the campaign.', 409);
  requireGame(!remaining.some(candidate => candidate.storey?.rootId === map.id),
    'Delete the other storeys before deleting their ground-floor map.', 409);
  requireGame(map.travel?.startedAt == null, 'Pause this journey before deleting its map.', 409);
  requireGame(!encounterAt(state, map.id), 'Finish the encounter on this map before deleting it.', 409);

  const requested = remaining.find(({ id }) => id === data.destinationMapId);
  requireGame(data.destinationMapId === undefined || requested, 'Choose a remaining map as the destination.', 404);
  const active = state.actors.filter(actor => actor.kind === 'player' && actor.mapId === map.id);
  const inactive = Object.values(state.playerAccounts ?? {}).flatMap(account => account.inactiveCharacters ?? []);
  const stored = [...(state.outOfPlay ?? []), ...inactive].filter(actor => actor.mapId === map.id);
  const replacingDefault = state.mapId === map.id;
  const destination = replacingDefault || active.length || stored.length
    ? chooseDestination(state, remaining, requested, active, { requireGame, openSquare }) : null;
  if (destination) {
    for (const { actor, spot } of destination.arrivals) relocate(actor, destination.map.id, spot);
    for (const actor of stored) relocate(actor, destination.map.id, destination.map.spawn);
  }
  setEncounter(state, map.id, null);
  if (replacingDefault) state.mapId = destination.map.id;
  state.actors = state.actors.filter(actor => actor.mapId !== map.id);
  state.maps = remaining;

  for (const scene of remaining) {
    clearPassages(scene.objects, map.id);
    clearPassages(scene.travel?.recipe?.objects, map.id);
  }
  for (const piece of state.dungeonPieces ?? []) clearPassages(piece.objects, map.id);

  for (const memory of Object.values(state.exploration ?? {})) {
    delete memory[map.id];
    for (const key of Object.keys(memory)) {
      if (key.startsWith(`${map.id}:`)) delete memory[key];
    }
  }

  for (const entry of state.journal ?? []) {
    if (entry.location?.mapId !== map.id) continue;
    entry.location = null;
    if (entry.kind === 'entry') entry.version = (entry.version ?? 0) + 1;
  }
}
