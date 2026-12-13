import assert from 'node:assert/strict';
import test from 'node:test';
import { captureJournalReading } from '../src/campaign-journal.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { isWalkable } from '../src/maps.mjs';

function setup() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const act = (type, fields = {}) => perform(state, dm, { type, ...fields });
  const join = (name, character) => {
    const player = register(state, 'player', name).session;
    perform(state, player, { type: 'createCharacter', name: character, classId: 'fighter' });
    return player;
  };
  return { state, dm, act, join };
}

test('deleting a scene preserves characters and journal writing while clearing live map references', () => {
  const { state, dm, act, join } = setup();
  const [crossing, vault] = state.maps;
  const scout = join('Scout', 'Aster');
  const guard = join('Guard', 'Bram');
  const away = join('Guest', 'Cedar');
  const remote = join('Lookout', 'Dale');
  perform(state, scout, { type: 'createCharacter', name: 'Fern', classId: 'fighter' });
  const [reserve] = scout.inactiveCharacters;
  act('setCharacterPresence', { actorId: away.characterId, present: false });
  act('sendCharacters', { actorIds: [remote.characterId], mapId: vault.id });
  act('giveItem', { actorId: scout.characterId, itemId: 'potion-of-healing' });
  const active = state.actors.find(({ id }) => id === scout.characterId);
  const remotePosition = { ...state.actors.find(({ id }) => id === remote.characterId) };
  const inventory = [...active.inventory];
  active.seatedAt = crossing.objects.find(object => object.type === 'chair').id;
  active.lastMove = { id: 'last-move', path: [{ x: active.x, y: active.y }] };

  perform(state, scout, { type: 'saveJournalEntry', title: 'The crossing', body: 'Meet at sundown.', category: 'clue', location: 'current' });
  const [note] = state.journal;
  const sign = crossing.objects.find(object => object.type === 'signpost');
  const reading = captureJournalReading(state, scout, crossing, sign, { title: sign.name, body: sign.text });
  state.exploration = { [scout.characterId]: { [crossing.id]: {}, [`${crossing.id}:3`]: {}, [vault.id]: {} } };
  const passage = { id: 'stairs-to-crossing', type: 'stairs', x: 9, y: 13,
    targetMapId: crossing.id, targetPoint: { ...crossing.spawn }, targetStairId: 'crossing-stair' };
  vault.objects.push(passage);
  act('saveDungeonPiece', { mapId: vault.id, name: 'Vault staircase', x1: 9, y1: 13, x2: 9, y2: 13 });
  act('createTravelMap', { name: 'Forest road' });
  const route = state.maps.at(-1);
  route.travel.recipe = { windowStart: 0, tiles: route.tiles.map(row => [...row]), objects: [{ ...passage }] };
  const history = state.log.slice();

  act('deleteMap', { mapId: crossing.id });

  assert.deepEqual(state.maps.map(({ id }) => id), [vault.id, route.id]);
  assert.equal(state.mapId, vault.id);
  assert.equal(viewFor(state, scout).mapId, vault.id);
  assert.deepEqual(state.actors.find(({ id }) => id === remote.characterId), remotePosition);
  assert.ok(state.actors.every(actor => actor.mapId === vault.id));
  const players = state.actors.filter(actor => actor.kind === 'player');
  assert.equal(players.length, 3);
  assert.equal(new Set(players.map(({ x, y }) => `${x},${y}`)).size, 3);
  assert.ok(players.every(({ x, y }) => isWalkable(vault, x, y)));
  assert.deepEqual(active.inventory, inventory);
  assert.equal(active.seatedAt, undefined);
  assert.equal(active.lastMove, undefined);
  assert.equal(state.outOfPlay[0].mapId, vault.id);
  assert.equal(reserve.mapId, vault.id);
  for (const stair of [passage, state.dungeonPieces[0].objects[0], route.travel.recipe.objects[0]]) {
    assert.equal(stair.targetMapId, undefined);
    assert.equal(stair.targetPoint, undefined);
    assert.equal(stair.targetStairId, undefined);
  }
  assert.deepEqual(state.exploration[scout.characterId], { [vault.id]: {} });
  assert.deepEqual(state.log.slice(0, history.length), history);
  assert.equal(note.location, null);
  assert.equal(note.version, 2);
  assert.equal(note.body, 'Meet at sundown.');
  assert.equal(viewFor(state, guard).journal.some(({ id }) => id === reading.id), false);
  const savedReading = viewFor(state, scout).journal.find(({ id }) => id === reading.id);
  assert.equal(savedReading.body, sign.text);
  assert.equal(savedReading.location, undefined);

  const loaded = JSON.parse(JSON.stringify(state));
  perform(loaded, dm, { type: 'setCharacterPresence', actorId: away.characterId, present: true });
  assert.equal(viewFor(loaded, loaded.playerAccounts[away.id]).mapId, vault.id);
  perform(loaded, loaded.playerAccounts[scout.id], { type: 'selectCharacter', characterId: reserve.id });
  assert.equal(viewFor(loaded, loaded.playerAccounts[scout.id]).characterId, reserve.id);
});

test('map deletion requires a DM, an explicit map, and a surviving ground floor for storeys', () => {
  const { state, act, join } = setup();
  const [crossing, vault] = state.maps;
  const player = join('Scout', 'Aster');
  assert.throws(() => perform(state, player, { type: 'deleteMap', mapId: vault.id }), { status: 403 });
  assert.throws(() => act('deleteMap'), { status: 400 });
  assert.throws(() => act('deleteMap', { mapId: 'missing' }), { status: 404 });

  vault.storey = { rootId: crossing.id, level: 1 };
  assert.throws(() => act('deleteMap', { mapId: crossing.id }), { status: 409, message: /other storeys/ });
  act('deleteMap', { mapId: vault.id });
  assert.throws(() => act('deleteMap', { mapId: crossing.id }), { status: 409, message: /at least one map/ });
  assert.deepEqual(state.maps.map(({ id }) => id), [crossing.id]);
});

test('an encounter or moving journey prevents deleting the scene with no partial changes', () => {
  const { state, act } = setup();
  const [crossing, vault] = state.maps;
  const actorIds = state.actors.filter(actor => actor.mapId === crossing.id).map(({ id }) => id);
  act('startCombat', { mapId: crossing.id, actorIds });
  state.combat = state.encounters[crossing.id];
  delete state.encounters[crossing.id];
  const inCombat = structuredClone(state);
  assert.throws(() => act('deleteMap', { mapId: crossing.id }), { status: 409, message: /Finish the encounter/ });
  assert.deepEqual(state, inCombat);

  act('createTravelMap', { name: 'Road' });
  const route = state.maps.at(-1);
  act('activateMap', { mapId: route.id });
  act('setTravelMotion', { mapId: route.id, moving: true });
  const travelling = structuredClone(state);
  assert.throws(() => act('deleteMap', { mapId: route.id }), { status: 409, message: /Pause this journey/ });
  assert.deepEqual(state, travelling);
  act('deleteMap', { mapId: vault.id });
  assert.equal(state.mapId, route.id);
  assert.ok(state.encounters[crossing.id]);
});

test('automatic relocation skips full destinations and honors an explicit destination', () => {
  const { state, act, join } = setup();
  const [crossing, vault] = state.maps;
  const scout = join('Scout', 'Aster');
  const guard = join('Guard', 'Bram');
  act('createMap', { name: 'Refuge', width: 6, height: 6 });
  const refuge = state.maps.at(-1);
  act('createMap', { name: 'Hideout', width: 6, height: 6 });
  const hideout = state.maps.at(-1);
  const originalTiles = structuredClone(vault.tiles);
  for (const row of vault.tiles) row.fill('wall');
  vault.tiles[vault.spawn.y][vault.spawn.x] = 'stone';

  const before = structuredClone(state);
  assert.throws(() => act('deleteMap', { mapId: crossing.id, destinationMapId: vault.id }), { status: 409, message: /no open space/ });
  assert.deepEqual(state, before);
  act('deleteMap', { mapId: crossing.id });
  assert.equal(state.mapId, refuge.id);
  assert.equal(viewFor(state, scout).mapId, refuge.id);
  assert.equal(viewFor(state, guard).mapId, refuge.id);

  vault.tiles = originalTiles;
  act('deleteMap', { mapId: refuge.id, destinationMapId: hideout.id });
  assert.equal(state.mapId, hideout.id);
  assert.equal(viewFor(state, scout).mapId, hideout.id);
});
