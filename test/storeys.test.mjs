import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { isWalkable } from '../src/maps.mjs';
import { storeyOf, storeysOf } from '../public/storeys.mjs';

function prepare() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Scout').session;
  const other = register(state, 'player', 'Ranger').session;
  perform(state, player, { type: 'createCharacter', name: 'Aster', classId: 'fighter' });
  perform(state, other, { type: 'createCharacter', name: 'Rowan', classId: 'fighter' });
  perform(state, dm, { type: 'createMap', name: 'Village', width: 22, height: 22, theme: 'grass' });
  const map = state.maps.at(-1);
  perform(state, dm, { type: 'activateMap', mapId: map.id });
  return { state, dm, player, other, map };
}

test('a stacked building can be explored through aligned stairs while the other player stays on the ground', () => {
  const { state, dm, player, other, map } = prepare();
  perform(state, dm, { type: 'placeBuilding', mapId: map.id, buildingId: 'merchant-townhouse', x: 1, y: 1, rotation: 1 });
  const restored = JSON.parse(JSON.stringify(state));
  const floors = storeysOf(restored.maps, map);
  assert.deepEqual(floors.map(floor => storeyOf(floor).level), [0, 1, 2]);
  assert.equal(isWalkable(floors[1], 0, 0), false);
  assert.equal(isWalkable(floors[0], 0, 0), true);
  const scout = restored.actors.find(actor => actor.id === player.characterId);
  const useStairs = (from, to) => {
    const stair = floors[from].objects.find(object => object.type === 'stairs' && object.targetMapId === floors[to].id);
    const departure = { x: stair.x, y: stair.y };
    perform(restored, dm, { type: 'updateActor', actorId: scout.id, ...departure });
    perform(restored, player, { type: 'interactObject', objectId: stair.id, action: 'use' });
    assert.deepEqual([scout.mapId, scout.x, scout.y], [floors[to].id, departure.x, departure.y]);
    assert.deepEqual(viewFor(restored, player).maps.map(floor => floor.id), [floors[to].id]);
    assert.equal(viewFor(restored, other).mapId, floors[0].id);
  };
  useStairs(0, 1);
  useStairs(1, 2);
  useStairs(2, 1);
  useStairs(1, 0);
});

test('a collision on an upper floor prevents the whole building placement', () => {
  const { state, dm, map } = prepare();
  perform(state, dm, { type: 'addStorey', mapId: map.id, direction: 1, at: { x: 5, y: 5 } });
  const upper = state.maps.at(-1);
  perform(state, dm, { type: 'placeObject', mapId: upper.id, x: 5, y: 5, objectType: 'candle' });
  const snapshot = structuredClone(state.maps);
  assert.throws(() => perform(state, dm, { type: 'placeBuilding', mapId: map.id, buildingId: 'merchant-townhouse', x: 1, y: 1 }),
    error => error.status === 409);
  assert.deepEqual(state.maps, snapshot);
});

test('custom stairs require matching walkable ground and use the moved landing', () => {
  const { state, dm, player, map } = prepare();
  perform(state, dm, { type: 'addStorey', mapId: map.id, direction: -1, at: { x: 3, y: 4 } });
  const lower = state.maps.at(-1);
  const link = { type: 'linkStoreys', mapId: map.id, targetMapId: lower.id, x: 3, y: 4 };
  assert.throws(() => perform(state, player, link), error => error.status === 403);
  assert.throws(() => perform(state, dm, { ...link, x: 4 }), error => error.status === 409);
  perform(state, dm, link);
  const stair = map.objects.find(object => object.type === 'stairs');
  const landing = lower.objects.find(object => object.id === stair.targetStairId);
  perform(state, dm, { type: 'setTile', mapId: lower.id, x: 4, y: 4, tile: 'wood' });
  perform(state, dm, { type: 'updateObject', mapId: lower.id, objectId: landing.id, x: 4, y: 4 });
  perform(state, dm, { type: 'updateActor', actorId: player.characterId, x: 3, y: 4 });
  perform(state, player, { type: 'interactObject', objectId: stair.id, action: 'use' });
  const actor = state.actors.find(actor => actor.id === player.characterId);
  assert.deepEqual([actor.mapId, actor.x, actor.y], [lower.id, 4, 4]);
  perform(state, dm, { type: 'deleteObject', mapId: map.id, objectId: stair.id });
  assert.equal(landing.targetMapId, undefined);
  assert.equal(landing.targetStairId, undefined);
});

test('paired stairs land away from the spawn in both directions and ordinary passages use the destination spawn', () => {
  const { state, dm, player, other, map } = prepare();
  const dmAction = (type, data) => perform(state, dm, { type, ...data });
  dmAction('addStorey', { mapId: map.id, direction: 1, name: 'Loft' });
  const loft = state.maps.at(-1);
  const landing = { x: map.spawn.x + 1, y: map.spawn.y };
  dmAction('setTile', { mapId: loft.id, ...landing, tile: 'wood' });
  dmAction('linkStoreys', { mapId: map.id, targetMapId: loft.id, ...landing });
  const [up, down] = [map, loft].map(floor => floor.objects.find(object => object.type === 'stairs'));
  assert.equal(up.targetStairId, down.id);
  assert.equal(down.targetStairId, up.id);

  const follower = state.actors.find(actor => actor.id === other.characterId);
  const originalPosition = [follower.mapId, follower.x, follower.y];
  const position = () => {
    const actor = viewFor(state, player).actors.find(actor => actor.id === player.characterId);
    return [actor.mapId, actor.x, actor.y];
  };
  const use = object => perform(state, player, { type: 'interactObject', objectId: object.id, action: 'use' });
  dmAction('updateActor', { actorId: player.characterId, ...landing });
  use(up);
  assert.deepEqual(position(), [loft.id, landing.x, landing.y]);
  use(down);
  assert.deepEqual(position(), [map.id, landing.x, landing.y]);

  const entry = { x: landing.x + 1, y: landing.y };
  dmAction('placeObject', { mapId: map.id, objectType: 'stairs', ...entry });
  const ordinary = map.objects.at(-1);
  dmAction('updateObject', { mapId: map.id, objectId: ordinary.id, targetMapId: loft.id, travelScope: 'actor' });
  assert.equal(ordinary.targetStairId, undefined);
  dmAction('updateActor', { actorId: player.characterId, ...entry });
  use(ordinary);
  assert.deepEqual(position(), [loft.id, loft.spawn.x, loft.spawn.y]);
  assert.deepEqual([follower.mapId, follower.x, follower.y], originalPosition);
});
