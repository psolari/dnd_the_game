import assert from 'node:assert/strict';
import test from 'node:test';
import { elevationAt, linkKey } from '../public/map-geometry.mjs';
import { propTiles } from '../public/prop-catalog.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function campaign() {
  const state = newCampaign();
  const { session: dm } = register(state, 'dm', 'Game Master');
  const { session: player } = register(state, 'player', 'Adventurer');
  const act = (type, data = {}) => perform(state, dm, { type, ...data });
  const addMap = name => {
    act('createMap', { name, width: 16, height: 14, theme: 'stone' });
    return state.maps.at(-1);
  };
  return { state, dm, player, act, addMap };
}

test('dungeon pieces rotate terrain, roofs, elevation paths, footprints, and internal controls', () => {
  const { state, dm, player, act, addMap } = campaign();
  const source = addMap('Trap workshop');
  const target = addMap('Ruined mine');

  source.tiles[4][4] = 'rubble';
  source.roofOverrides = { '4,4': 'cover' };
  source.elevations = { '4,4': 2 };
  source.elevationLinks = { '3,4:4,4': 'ladder', '4,4:5,4': 'stairs' };
  act('placeObject', { mapId: source.id, objectType: 'weapon-rack', x: 2, y: 3, rotation: 0 });
  act('placeObject', { mapId: source.id, objectType: 'pressure-plate', x: 2, y: 4 });
  act('placeObject', { mapId: source.id, objectType: 'iron-gate', x: 4, y: 3 });
  act('placeObject', { mapId: source.id, objectType: 'wood-door', x: 5, y: 3 });
  const [, plate, gate, outside] = source.objects;
  plate.linkId = gate.id;
  plate.trigger = {
    event: 'enter', reset: 'manual',
    effects: [{ targetId: gate.id, action: 'open' }, { targetId: outside.id, action: 'close' }],
  };
  plate.triggerFired = true;

  assert.throws(() => act('saveDungeonPiece', { mapId: source.id, name: 'Split rack', x1: 2, y1: 3, x2: 2, y2: 3 }),
    error => error.status === 409 && error.message.includes('whole footprint'));
  act('saveDungeonPiece', { mapId: source.id, name: 'Ladder ambush', x1: 4, y1: 4, x2: 2, y2: 3 });
  const [piece] = viewFor(state, dm).dungeonPieces;
  assert.deepEqual(piece, { id: piece.id, name: 'Ladder ambush', width: 3, height: 2, objectCount: 3 });
  assert.equal(viewFor(state, player).dungeonPieces, undefined);
  assert.throws(() => perform(state, player, { type: 'stampDungeonPiece', mapId: target.id, presetId: piece.id, x: 1, y: 2 }),
    error => error.status === 403);

  act('stampDungeonPiece', { mapId: target.id, presetId: piece.id, x: 1, y: 2, rotation: 1 });
  assert.equal(target.tiles[4][1], 'rubble');
  assert.equal(target.roofOverrides['1,4'], 'cover');
  assert.equal(elevationAt(target, 1, 4), 2);
  assert.deepEqual(target.elevationLinks, { [linkKey({ x: 1, y: 3 }, { x: 1, y: 4 })]: 'ladder' });
  const [newRack, newPlate, newGate] = target.objects;
  assert.deepEqual(propTiles(newRack), [{ x: 2, y: 2 }, { x: 2, y: 3 }]);
  assert.notEqual(newPlate.id, plate.id);
  assert.notEqual(newGate.id, gate.id);
  assert.equal(newPlate.linkId, newGate.id);
  assert.equal(newPlate.triggerFired, undefined);
  assert.deepEqual(newPlate.trigger.effects, [{ targetId: newGate.id, action: 'open' }]);

  const snapshot = structuredClone(target);
  assert.throws(() => act('stampDungeonPiece', { mapId: target.id, presetId: piece.id, x: 1, y: 2, rotation: 1 }),
    error => error.status === 409);
  assert.deepEqual(target, snapshot, 'a layer conflict leaves the map untouched');
  act('stampDungeonPiece', { mapId: target.id, presetId: piece.id, x: 11, y: 3 });
  const [, secondPlate, secondGate] = target.objects.slice(3);
  assert.equal(secondPlate.linkId, secondGate.id);
  assert.notEqual(secondGate.id, newGate.id);

  act('deleteDungeonPiece', { presetId: piece.id });
  assert.deepEqual(viewFor(state, dm).dungeonPieces, []);
  assert.equal(target.objects.length, 6, 'deleting the preset keeps placed copies');
});

test('one enemy preset places five independent bandits and rejects a partial placement', () => {
  const { state, dm, player, act, addMap } = campaign();
  const map = addMap('West Road');
  const members = Array.from({ length: 5 }, (_, index) => ({
    monsterId: 'bandit', name: `Road Bandit ${index + 1}`, x: index % 3 - 1, y: Math.floor(index / 3), hidden: index === 4,
  }));
  assert.throws(() => act('saveEnemyGroup', { name: 'Overlapping bandits', members: [...members, members[0]] }),
    /distinct square/);
  act('saveEnemyGroup', { name: 'Five Bandits', members });
  const [group] = viewFor(state, dm).enemyGroups;
  assert.equal(group.members.length, 5);
  assert.equal(viewFor(state, player).enemyGroups, undefined);
  assert.throws(() => perform(state, player, { type: 'spawnEnemyGroup', presetId: group.id, mapId: map.id, x: 1, y: 1 }),
    error => error.status === 403);

  const before = state.actors.length;
  map.tiles[2][2] = 'wall';
  assert.throws(() => act('spawnEnemyGroup', { presetId: group.id, mapId: map.id, x: 1, y: 1, rotation: 1 }),
    error => error.status === 409);
  assert.equal(state.actors.length, before);
  map.tiles[2][2] = 'stone';
  act('spawnEnemyGroup', { presetId: group.id, mapId: map.id, x: 1, y: 1, rotation: 1 });
  const first = state.actors.slice(before);
  assert.equal(first.length, 5);
  assert.equal(new Set(first.map(({ id }) => id)).size, 5);
  assert.ok(first.every(actor => actor.kind === 'enemy' && actor.monsterId === 'bandit' && actor.hp === 11));
  assert.deepEqual(first.map(({ x, y }) => [x, y]), [[2, 1], [2, 2], [2, 3], [1, 1], [1, 2]]);
  assert.equal(first[4].hidden, true);

  act('spawnEnemyGroup', { presetId: group.id, mapId: map.id, x: 5, y: 2 });
  const second = state.actors.slice(before + 5);
  assert.equal(second.length, 5);
  assert.equal(new Set([...first, ...second].map(({ id }) => id)).size, 10);
  act('deleteEnemyGroup', { presetId: group.id });
  assert.deepEqual(viewFor(state, dm).enemyGroups, []);
  assert.equal(state.actors.length, before + 10);
});
