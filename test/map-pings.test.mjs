import assert from 'node:assert/strict';
import test from 'node:test';
import { createMapPing, newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';

function table() {
  const map = createMap({ id: 'split-hall', name: 'Split hall', width: 12, height: 12 });
  const elsewhere = createMap({ id: 'upstairs', name: 'Upstairs', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, elsewhere], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Guide').session;
  const one = register(state, 'player', 'First player').session;
  const two = register(state, 'player', 'Second player').session;
  const act = (session, type, fields = {}) => perform(state, session, { type, ...fields });
  for (const seat of [one, two]) act(seat, 'createCharacter', { name: seat.name });
  act(dm, 'updateActor', { actorId: one.characterId, x: 3, y: 4 });
  act(dm, 'updateActor', { actorId: two.characterId, x: 8, y: 4 });
  for (const row of map.tiles) row[5] = 'wall';
  act(dm, 'spawnActor', { name: 'Secret lookout', kind: 'enemy', x: 3, y: 5, hidden: true });
  act(dm, 'setSceneVision', { enabled: true, ambient: 'bright', remember: false });
  return { state, map, elsewhere, dm, one, two, act };
}

test('a normal ping only goes to recipients who already see its tile, including on reconnect', () => {
  const { state, map, dm, one, two } = table();
  const ping = createMapPing(state, dm, { mapId: map.id, x: 3, y: 5 }, 1000);
  const projection = { now: 1001, mapPings: [ping] };
  const marker = { id: ping.id, mapId: map.id, x: 3, y: 5, expiresAt: ping.expiresAt };
  assert.deepEqual(viewFor(state, one, projection).mapPings, [marker]);
  assert.deepEqual(viewFor(state, two, projection).mapPings, []);
  assert.deepEqual(viewFor(state, dm, projection).mapPings, [marker]);
  const reconnect = register(state, 'player', one.name).session;
  assert.deepEqual(viewFor(state, reconnect, projection).mapPings, [marker]);
  assert.deepEqual(viewFor(state, one, { ...projection, now: ping.expiresAt }).mapPings, []);
  assert.deepEqual(viewFor(state, dm, { ...projection, now: ping.expiresAt }).mapPings, []);
});

test('sharing a fogged tile requires explicit authorization and discloses only its coordinates', () => {
  const { state, map, dm, one, two, act } = table();
  const point = { mapId: map.id, x: 3, y: 5, recipientIds: [two.characterId] };
  assert.throws(() => createMapPing(state, dm, point), { status: 409 });
  const ping = createMapPing(state, dm, { ...point, allowUnseen: true }, 1000);
  const projection = { now: 1001, mapPings: [ping] };
  const view = viewFor(state, two, projection);
  assert.equal(view.maps[0].tiles[5][3], 'unseen');
  assert.equal(view.maps[0].visibility[5][3], 0);
  assert.ok(!JSON.stringify(view).includes('Secret lookout'));
  assert.deepEqual(view.mapPings, [{ id: ping.id, mapId: map.id, x: 3, y: 5, expiresAt: ping.expiresAt }]);
  assert.deepEqual(viewFor(state, one, projection).mapPings, []);
  act(dm, 'setVisionPreview', { actorId: one.characterId });
  assert.deepEqual(viewFor(state, dm, projection).mapPings, []);
  act(dm, 'setVisionPreview', { actorId: two.characterId });
  assert.deepEqual(viewFor(state, dm, projection).mapPings, view.mapPings);
  assert.throws(() => createMapPing(state, dm, point), /Exit player preview/);
});

test('scene transfers, changed visibility and invalid audiences cannot disclose a live ping', () => {
  const { state, map, elsewhere, dm, one, two, act } = table();
  const point = { mapId: map.id, x: 3, y: 5, recipientIds: [one.characterId] };
  const ping = createMapPing(state, dm, point, 1000);
  const projection = { now: 1001, mapPings: [ping] };
  act(dm, 'setSceneVision', { ambient: 'darkness' });
  assert.deepEqual(viewFor(state, one, projection).mapPings, [], 'loss of sight hides a normal ping immediately');
  act(dm, 'setSceneVision', { ambient: 'bright' });
  act(dm, 'sendCharacters', { mapId: elsewhere.id, actorIds: [one.characterId] });
  assert.deepEqual(viewFor(state, one, projection).mapPings, []);
  assert.throws(() => createMapPing(state, dm, { ...point, allowUnseen: true }), /players in this scene/);
  assert.throws(() => createMapPing(state, dm, { ...point, x: -1 }), { status: 400 });
  assert.throws(() => createMapPing(state, two, point), { status: 403 });
  map.travel = { startedAt: 1000 };
  assert.throws(() => createMapPing(state, dm, point), /Pause the journey/);
});
