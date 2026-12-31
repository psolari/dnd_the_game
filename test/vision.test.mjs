import { buildingSight, roomPropVisible } from '../public/building-sight.mjs';
import { describeRooms } from '../public/world-lighting.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createMap } from '../src/maps.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { characterVision, computeVisibility, SIGHT } from '../src/vision.mjs';

const createTestMap = () => createMap({ id: 'vision', name: 'Dark hall', width: 30, height: 7 });
const actor = (name, x, y, options = {}) => ({
  id: name, name, kind: 'player', mapId: 'vision', x, y, hp: 10, maxHp: 10, ancestryId: 'human', ...options,
});

test('ambient light, carried light, darkvision range and blindness affect sight', () => {
  const map = createTestMap();
  map.vision = { enabled: true, ambient: 'darkness' };
  const human = actor('human', 2, 3);
  const dwarf = actor('dwarf', 2, 3, { ancestryId: 'dwarf' });
  const drow = actor('drow', 2, 3, { ancestryId: 'elf', lineageId: 'elven-lineage-drow' });
  assert.equal(characterVision(drow).darkvision, 120);
  assert.equal(characterVision({ ...drow, senses: 'Darkvision (30 ft.)' }).darkvision, 30);
  assert.equal(computeVisibility(map, human).at(3, 3), SIGHT.unseen);
  assert.equal(computeVisibility(map, dwarf).at(26, 3), SIGHT.darkvision);
  assert.equal(computeVisibility(map, dwarf).at(27, 3), SIGHT.unseen);
  const torchbearer = { ...human, inventory: ['torch'], light: { itemId: 'torch', lit: true, fuelMs: 3_600_000, startedAt: Date.now() } };
  const torch = computeVisibility(map, torchbearer, [torchbearer]);
  assert.equal(torch.at(6, 3), SIGHT.bright);
  assert.equal(torch.at(10, 3), SIGHT.dim);
  assert.equal(torch.at(11, 3), SIGHT.unseen);
  map.vision.ambient = 'dim';
  assert.equal(computeVisibility(map, human).at(3, 3), SIGHT.dim);
  assert.equal(computeVisibility(map, dwarf).at(3, 3), SIGHT.bright);
  assert.equal(computeVisibility(map, { ...dwarf, conditions: ['blinded'] }).at(3, 3), SIGHT.unseen);
  assert.equal(computeVisibility(map, { ...human, conditions: ['blinded'], senses: 'Blindsight (10 ft.)' }).at(3, 3), SIGHT.darkvision);
});

test('closed doors obstruct light and a Revealing Lantern exposes invisible targets only in bright light', () => {
  const map = createTestMap();
  map.vision = { enabled: true, ambient: 'darkness' };
  const human = actor('human', 2, 3);
  for (const row of map.tiles) row[5] = 'wall';
  map.tiles[3][5] = 'stone';
  const door = { id: 'door', type: 'wood-door', x: 5, y: 3, rotation: 0, open: false };
  map.objects.push(door, { id: 'lamp', type: 'revealing-lantern', x: 3, y: 3, lit: true });
  const unseen = actor('invisible', 7, 3, { conditions: ['invisible'] });
  assert.equal(computeVisibility(map, human).at(5, 3), SIGHT.bright, 'the closed door itself is lit');
  assert.equal(computeVisibility(map, human).at(6, 3), SIGHT.unseen);
  assert.equal(computeVisibility(map, human).canSee(unseen), false);
  door.open = true;
  assert.equal(computeVisibility(map, human).canSee(unseen), true);
  assert.equal(computeVisibility(map, human).canSee({ ...unseen, x: 10 }), false);
  assert.equal(computeVisibility(map, human).at(10, 3), SIGHT.dim);
});

function testTable() {
  const map = createTestMap();
  map.spawn = { x: 2, y: 3 };
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Player').session;
  const other = register(state, 'player', 'Another player').session;
  const act = (seat, type, data = {}) => perform(state, seat, { type, ...data });
  act(player, 'createCharacter', { name: 'Merrin', ancestryId: 'human' });
  act(other, 'createCharacter', { name: 'Rowan', ancestryId: 'dwarf' });
  return { state, map, dm, player, other, act };
}

test('party projections respect walls, doorways and open gaps with limited vision disabled', () => {
  const { state, map, dm, player, other, act } = testTable();
  const place = (seat, x, y) => act(dm, 'updateActor', { actorId: seat.characterId, x, y });
  const canSee = (seat, target) => viewFor(state, seat).actors.some(actor => actor.id === target.characterId);
  for (const row of map.tiles) row[5] = 'wall';
  map.tiles[3][5] = 'stone';
  act(dm, 'placeObject', { objectType: 'wood-door', x: 5, y: 3 });
  const door = map.objects.at(-1);
  place(player, 4, 3);
  place(other, 7, 3);

  for (const visible of [true, false]) {
    act(dm, 'setPlayerRoofs', { visible });
    assert.equal(viewFor(state, player).maps[0].visibility, undefined);
    assert.equal(canSee(player, other), false, 'closed door blocks the view');
    assert.equal(canSee(other, player), false);
    assert.deepEqual(viewFor(state, player).partyMembers.find(member => member.id === other.characterId), {
      id: other.characterId, name: 'Rowan', color: state.actors.find(actor => actor.id === other.characterId).color,
    });
    assert.equal(canSee(dm, other), true, 'DM retains the full view');
    act(dm, 'updateObject', { objectId: door.id, open: true });
    assert.equal(canSee(player, other), true);
    assert.equal(canSee(other, player), true);
    place(player, 4, 1);
    place(other, 7, 1);
    assert.equal(canSee(player, other), false, 'open door elsewhere does not reveal a player through a solid wall');
    act(dm, 'setTile', { x: 5, y: 1, tile: 'stone' });
    assert.equal(canSee(player, other), true, 'a gap in the wall gives a clear view');
    act(dm, 'setTile', { x: 5, y: 1, tile: 'wall' });
    place(player, 4, 3);
    place(other, 7, 3);
    act(dm, 'updateObject', { objectId: door.id, open: false });
  }

  act(dm, 'updateObject', { objectId: door.id, open: true });
  act(dm, 'setSceneVision', { enabled: true, ambient: 'darkness' });
  assert.equal(canSee(player, other), false, 'an open doorway does not override darkness');
});

test('an open doorway reveals indoor actors and props until the walking viewpoint reaches the wall', () => {
  const tiles = Array.from({ length: 11 }, () => Array(9).fill('grass'));
  for (let y = 2; y <= 7; y++) for (let x = 1; x <= 7; x++) {
    tiles[y][x] = y === 2 || y === 7 || x === 1 || x === 7 ? 'wall' : 'wood';
  }
  tiles[7][4] = 'wood';
  const door = { id: 'door', type: 'wood-door', x: 4, y: 7, open: true };
  const chair = { id: 'chair', type: 'chair', x: 4, y: 5 };
  const map = { width: 9, height: 11, tiles, objects: [door, chair] };
  const { roomAt } = describeRooms(map);
  assert.ok(roomAt(chair.x, chair.y));
  const visible = (from, trace = buildingSight(map)) => roomPropVisible(roomAt, trace, from, chair);
  assert.ok(visible({ x: 4.5, z: 9.5 }));
  assert.ok(visible({ x: 5.0, z: 9.5 }), 'use the interpolated observer position between tile centres');
  assert.equal(visible({ x: 6.5, z: 9.5 }), false);
  door.open = false;
  assert.equal(visible({ x: 4.5, z: 9.5 }), false);
  assert.ok(roomPropVisible(roomAt, buildingSight(map), { x: 4.5, z: 6.5 }, door), 'the closed door itself can be seen');
  door.open = true;
  assert.ok(visible({ x: 4, z: 9 }), 'exact tile boundaries terminate the ray');
});

test('explored terrain is remembered per character and preview matches the player snapshot', () => {
  const { state, map, dm, player, other, act } = testTable();
  act(dm, 'setSceneVision', { enabled: true, ambient: 'bright', remember: true });
  map.objects.push({ id: 'lantern', type: 'lantern', x: 19, y: 3, lit: false });
  act(dm, 'setSceneVision', { ambient: 'darkness' });
  act(dm, 'setTile', { x: 4, y: 3, tile: 'water' });
  const human = viewFor(state, player);
  const dwarf = viewFor(state, other);
  assert.equal(human.maps[0].visibility[3][4], SIGHT.remembered);
  assert.equal(human.maps[0].tiles[3][4], 'grass', 'last seen terrain survives an unseen terrain change');
  assert.equal(human.maps[0].objects.length, 0);
  assert.equal(human.actors.length, 1);
  assert.equal(dwarf.maps[0].tiles[3][4], 'water');
  assert.ok(dwarf.maps[0].objects.some(prop => prop.id === 'lantern'));
  act(dm, 'setVisionPreview', { actorId: player.characterId });
  const preview = viewFor(state, dm);
  assert.equal(preview.previewActorId, player.characterId);
  assert.deepEqual(preview.maps, human.maps);
  assert.deepEqual(preview.actors, human.actors);
  assert.throws(() => act(dm, 'setSceneVision', { enabled: false }), { status: 409 });
  act(dm, 'setVisionPreview', { actorId: null });

  const saved = JSON.parse(JSON.stringify(state));
  assert.equal(viewFor(saved, player).maps[0].tiles[3][4], 'grass');
  act(dm, 'setSceneVision', { remember: false });
  assert.equal(viewFor(state, player).maps[0].tiles[3][4], 'unseen');
  assert.throws(() => act(player, 'setSceneVision', { enabled: false }), { status: 403 });
  assert.throws(() => act(player, 'setVisionPreview', { actorId: other.characterId }), { status: 403 });
});

test('unseen participants stay out of player actor, initiative and target projections', () => {
  const { state, map, dm, player, act } = testTable();
  for (const row of map.tiles) row[6] = 'wall';
  act(dm, 'spawnActor', { x: 8, y: 3, kind: 'enemy', monsterId: 'bandit', name: 'Unseen bandit' });
  const enemy = state.actors.find(actor => actor.kind === 'enemy');
  act(dm, 'setSceneVision', { enabled: true, ambient: 'bright' });
  act(dm, 'startCombat', { actorIds: [enemy.id, player.characterId] });
  const view = viewFor(state, player);
  assert.equal(view.maps[0].tiles[3][8], 'unseen');
  assert.equal(view.actors.some(actor => actor.id === enemy.id), false);
  assert.equal(view.combat.order.some(entry => entry.id === enemy.id), false);
  assert.equal(view.log.some(entry => entry.text.includes(enemy.name) || entry.dice?.groups.some(group => group.actorId === enemy.id)), false);
  assert.throws(() => act(player, 'attack', { targetId: enemy.id }), { status: 404 });
});

test('a carried light has temporary path terrain even with exploration memory off', () => {
  const { state, dm, player, other, act } = testTable();
  act(dm, 'setSceneVision', { enabled: true, ambient: 'darkness', remember: false });
  for (const itemId of ['torch', 'tinderbox']) act(dm, 'giveItem', { actorId: player.characterId, itemId });
  act(player, 'useItem', { itemId: 'torch', lightAction: 'light' });
  act(player, 'move', { x: 20, y: 3 });
  const map = viewFor(state, player).maps[0];
  assert.equal(map.tiles[3][2], 'unseen');
  assert.equal(map.lightTrail.terrain['2,3'][0], 'grass');
  assert.equal(viewFor(state, other).maps[0].lightTrail, undefined);
  assert.equal(state.maps[0].lightTrail, undefined);
});
