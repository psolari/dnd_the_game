import assert from 'node:assert/strict';
import test from 'node:test';
import { materializeRoute, travelDistance, travelFrame, travelScenery } from '../public/travel-route.mjs';
import { createMap, isWalkable } from '../src/maps.mjs';
import { standardObject } from '../src/map-prefabs.mjs';
import { createTravelMap, projectTravelMap, setTravelMotion, travelActionBlocked } from '../src/travel.mjs';

function setup() {
  const state = { maps: [], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'The Green Road', blueprint: 'forest-road', pace: 1 });
  const map = state.maps[0];
  state.mapId = map.id;
  state.actors.push({ id: 'traveller', mapId: map.id, kind: 'player', ...map.spawn });
  return { state, map, current: () => state.maps.find(entry => entry.id === state.mapId) };
}

test('travel scrolls past a stationary party and pauses on a playable route window', () => {
  const { state, current } = setup();
  const startedAt = 1000;
  setTravelMotion(state, { moving: true }, { now: startedAt });
  const moving = current();
  const partyPosition = [state.actors[0].x, state.actors[0].y];
  const frame = travelFrame(moving, 4800);
  assert.equal(frame.moving, true);
  assert.ok(Math.abs(frame.shift - 0.8) < 1e-9);
  assert.deepEqual(frame.map.tiles, materializeRoute(moving, 3).tiles);
  assert.equal(travelFrame(moving, 4900, frame.window).map, null);
  assert.deepEqual([state.actors[0].x, state.actors[0].y], partyPosition);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'move', mapId: 'other' }), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'useItem', lightAction: 'drop' }), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'useItem', lightAction: 'light' }), false);
  assert.equal(travelActionBlocked(state, { role: 'dm' }, { type: 'startCombat', mapId: 'other' }), true);
  assert.equal(travelActionBlocked(state, { role: 'dm' }, { type: 'carveDungeon' }), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'chat' }), false);

  setTravelMotion(state, { moving: false }, { now: 4800 });
  const paused = current();
  assert.equal(paused.travel.startedAt, null);
  assert.equal(paused.travel.distance, 4);
  assert.deepEqual(paused.tiles, materializeRoute(moving, 4).tiles);
  assert.equal(isWalkable(paused, ...partyPosition), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'move' }), false);
  assert.equal(travelFrame(paused, 9999).moving, false);
  assert.equal(setTravelMotion(state, { moving: false }), false);
});

test('a modified and occupied stop is preserved when the party resumes', () => {
  const { state, current } = setup();
  setTravelMotion(state, { moving: true }, { now: 1000 });
  setTravelMotion(state, { moving: false }, { now: 3500 });
  const paused = current();
  const npc = { id: 'npc', mapId: paused.id, kind: 'enemy', x: 6, y: 10 };
  state.actors.push(npc);
  state.exploration = { traveller: { [`${paused.id}:${paused.travel.distance}`]: { '7,10': ['road', 0] } } };
  paused.elevations = { '2,10': 2 };
  paused.objects.push(standardObject('loot', 'chest', 7, 10, { items: ['rope'] }));
  state.combat = {};
  assert.throws(() => setTravelMotion(state, { moving: true }), /Finish the encounter/);
  state.combat = null;
  setTravelMotion(state, { moving: true }, { now: 5000 });

  assert.equal(state.maps.length, 2);
  const stop = state.maps.find(entry => !entry.travel);
  assert.equal(npc.mapId, stop.id);
  assert.equal(stop.elevations['2,10'], 2);
  assert.deepEqual(stop.objects.find(object => object.id === 'loot')?.items, ['rope']);
  assert.deepEqual(state.exploration.traveller[stop.id], { '7,10': ['road', 0] });
  assert.equal(current().objects.some(object => object.id === 'loot'), false);
  assert.equal(current().elevations['2,10'], undefined);
  assert.equal(travelDistance(current().travel, 5500), 3.5);
});

test('a custom scenery pattern repeats and its restricted projection omits the source recipe', () => {
  const source = createMap({ id: 'custom', name: 'Road study', width: 10, height: 7 });
  source.tiles[0][1] = 'stone';
  source.elevations = { '1,0': 2 };
  source.objects.push(
    standardObject('tree', 'oak', 2, 1),
    standardObject('secret', 'secret-door', 1, 1, { hidden: true, text: 'Secret room' }),
  );
  const state = { maps: [source], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'Repeat Study', blueprint: 'map', sourceMapId: source.id, pace: 1 });
  const map = state.maps[1];
  state.mapId = map.id;
  assert.equal(map.tiles[0][1], 'stone');
  assert.equal(map.tiles[7][1], 'stone');
  assert.equal(map.elevations['1,7'], 2);
  assert.ok(map.objects.some(object => object.type === 'oak'));
  assert.ok(!JSON.stringify(map).includes('Secret room'));
  source.tiles[0][1] = 'wall';
  assert.equal(materializeRoute(map, 0).tiles[0][1], 'stone', 'editing the source does not rewrite a saved blueprint');

  setTravelMotion(state, { moving: true }, { now: 1000 });
  const projection = projectTravelMap(state.maps[1], { restricted: true, now: 2000 });
  assert.equal(projection.travel.recipe, undefined);
  assert.equal(projection.travel.projectedAt, 1);
  assert.equal(projection.travel.sampledAt, 2000);
  assert.equal(projectTravelMap(state.maps[1], { now: 2000 }).travel.sampledAt, 2000);
  assert.equal(state.maps[1].travel.sampledAt, undefined);
  projection.tiles = projection.tiles.map(row => row.map(() => 'unseen'));
  const frame = travelFrame(projection, 4750);
  assert.ok(frame.map.tiles.every(row => row.every(cell => cell === 'unseen')));
});

test('scenery feeds the next route row into the board without exposing it in a restricted view', () => {
  const source = createMap({ id: 'striped', name: 'Striped road', width: 10, height: 7 });
  source.tiles[6][1] = 'sand';
  source.elevations = { '1,6': 2 };
  source.objects.push(standardObject('tree', 'oak', 1, 6));
  const state = { maps: [source], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'The sandbank', blueprint: 'map', sourceMapId: source.id, pace: 1 });
  state.mapId = state.maps[1].id;
  setTravelMotion(state, { moving: true }, { now: 1000 });
  const moving = state.maps[1];
  const earlier = travelScenery(travelFrame(moving, 1750).map);
  const later = travelScenery(travelFrame(moving, 2000).map);
  const padding = (earlier.height - moving.height) / 2;

  assert.equal(earlier.tiles[padding - 1][1], 'sand', 'the row enters before the one-tile rollover');
  assert.equal(later.tiles[padding][1], 'sand', 'the same row occupies the first board tile after rollover');
  assert.equal(earlier.elevations[`1,${padding - 1}`], 2);
  assert.equal(later.elevations[`1,${padding}`], 2);
  const tree = earlier.objects.find(object => object.y === padding - 1);
  assert.ok(tree);
  assert.equal(later.objects.find(object => object.id === tree.id).y, padding);

  const projected = projectTravelMap(moving, { restricted: true, now: 1750 });
  projected.visibility = projected.tiles.map(row => row.map(() => 4));
  const restricted = travelScenery(projected);
  assert.deepEqual(restricted.tiles[padding - 1], Array(10).fill('unseen'));
  assert.deepEqual(restricted.visibility[padding - 1], Array(10).fill(0));
  assert.equal(restricted.elevations[`1,${padding - 1}`], undefined);
  assert.ok(restricted.objects.every(object => object.y >= padding));
});
