import assert from 'node:assert/strict';
import test from 'node:test';
import { migrateCreatureSizes, newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap, findPath, isWalkableSpace } from '../src/maps.mjs';
import { describeAirspace } from '../src/airspace.mjs';
import { canFlyStep } from '../src/flight.mjs';
import { gridWidth } from '../public/creature-size.mjs';
import { createPose, displayedPose } from '../public/world-motion.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Player').session;
  const act = (type, data) => perform(state, dm, { type, ...data });
  act('createMap', { name: 'Dragon lair', width: 16, height: 14, theme: 'stone' });
  const map = state.maps.at(-1);
  act('activateMap', { mapId: map.id });
  perform(state, player, { type: 'createCharacter', name: 'Mira', classId: 'fighter' });
  const hero = state.actors.find(actor => actor.id === player.characterId);
  act('updateActor', { actorId: hero.id, x: 7, y: 5 });
  return { state, player, act, map, hero };
}

test('an adult blue dragon takes a 3-by-3 space and can be attacked from its far edge', () => {
  const { state, player, act, map, hero } = table();
  act('spawnActor', { mapId: map.id, x: 4, y: 3, kind: 'enemy', monsterId: 'adult-blue-dragon' });
  const dragon = state.actors.at(-1);
  assert.equal(dragon.size, 'Huge');
  assert.equal(viewFor(state, player).actors.find(actor => actor.id === dragon.id).size, 'Huge');
  const visual = displayedPose(map, createPose(dragon, 0), { actor: dragon });
  assert.deepEqual([visual.x, visual.z], [5.5, 4.5]);
  assert.throws(() => act('spawnActor', { mapId: map.id, x: 6, y: 5, kind: 'npc' }), { status: 409 });
  assert.throws(() => act('setTile', { mapId: map.id, x: 6, y: 5, tile: 'wall' }), { status: 409 });
  assert.equal(perform(state, player, { type: 'step', dx: -1, dy: 0 }), false);
  assert.deepEqual([hero.x, hero.y], [7, 5]);
  perform(state, player, { type: 'attack', targetId: dragon.id });
  assert.equal(state.log.findLast(entry => entry.animation?.kind === 'attack').animation.targetId, dragon.id);
  assert.throws(() => act('updateActor', { actorId: dragon.id, x: 14, y: 3 }), { status: 409 });
});

test('only the DM can resize a player, and a blocked change leaves the sheet and footprint intact', () => {
  const { state, player, act, map, hero } = table();
  assert.throws(() => perform(state, player, { type: 'updateActor', actorId: hero.id, size: 'Huge' }), { status: 403 });
  perform(state, player, { type: 'editCharacter', sheet: { size: 'Huge' } });
  assert.equal(hero.size, 'Medium');
  for (const [size, width] of [['Tiny', 1], ['Small', 1], ['Medium', 1], ['Large', 2], ['Huge', 3], ['Gargantuan', 4]]) {
    act('updateActor', { actorId: hero.id, size });
    assert.equal(hero.size, size);
    assert.equal(gridWidth(hero), width);
  }
  act('updateActor', { actorId: hero.id, size: 'Medium' });
  act('setTile', { mapId: map.id, x: 9, y: 7, tile: 'wall' });
  const previous = structuredClone(hero);
  assert.throws(() => act('updateActor', { actorId: hero.id, size: 'Huge', name: 'Unapplied' }), { status: 409 });
  assert.deepEqual(hero, previous);
  assert.throws(() => act('updateActor', { actorId: hero.id, size: 'Enormous' }), { status: 400 });
});

test('pathfinding and flight account for obstructions outside a creature’s anchor square', () => {
  const map = createMap({ id: 'ridge', name: 'Ridge', width: 11, height: 10, theme: 'stone' });
  for (let x = 0; x < map.width; x++) map.tiles[5][x] = x === 4 ? 'stone' : 'wall';
  assert.ok(findPath(map, { x: 4, y: 1, size: 'Medium' }, { x: 4, y: 7 }).length);
  assert.deepEqual(findPath(map, { x: 4, y: 1, size: 'Huge' }, { x: 4, y: 7 }), []);
  map.tiles[3][7] = 'tree';
  const airspace = describeAirspace(map);
  const dragon = { x: 4, y: 1, altitude: 2, size: 'Huge' };
  assert.ok(airspace.canHover(dragon));
  assert.equal(canFlyStep(map, dragon, { x: 5, y: 1, altitude: 2 }, { airspace }), false);
  assert.equal(canFlyStep(map, { ...dragon, altitude: 4 }, { x: 5, y: 1, altitude: 4 }, { airspace }), true);
});

test('legacy saves infer size and find room for an existing dragon near a map edge', () => {
  const { state, act, map } = table();
  act('spawnActor', { mapId: map.id, x: 4, y: 3, kind: 'enemy', monsterId: 'adult-blue-dragon' });
  const dragon = state.actors.at(-1);
  dragon.x = map.width - 1;
  delete dragon.size;
  delete state.creatureSpaceVersion;
  migrateCreatureSizes(state);
  assert.equal(dragon.size, 'Huge');
  assert.ok(isWalkableSpace(map, dragon));
  assert.equal(dragon.x, map.width - 3);
  const saved = structuredClone(state);
  migrateCreatureSizes(state);
  assert.deepEqual(saved, state);
});

test('rotating a saved group keeps a Huge creature clear of its neighbors', () => {
  const { state, act, map } = table();
  const dragon = { monsterId: 'adult-blue-dragon', x: 0, y: 0 };
  const bandit = { monsterId: 'bandit', x: 2, y: 2 };
  assert.throws(() => act('saveEnemyGroup', { name: 'Overlap', members: [dragon, bandit] }), /distinct squares/);
  act('saveEnemyGroup', { name: 'Dragon guard', members: [dragon, { ...bandit, y: 3 }] });
  const presetId = state.enemyGroups.at(-1).id;
  act('spawnEnemyGroup', { presetId, mapId: map.id, x: 2, y: 2, rotation: 1 });
  assert.deepEqual(state.actors.slice(-2).map(({ x, y, size }) => [x, y, size]), [[3, 2, 'Huge'], [2, 4, 'Medium']]);
});
