import assert from 'node:assert/strict';
import test from 'node:test';
import { planElevationRoute } from '../public/elevation-route.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { terrainMesh } from '../public/world-terrain.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap, findPath } from '../src/maps.mjs';

test('a 20-foot stair route previews and connects in both directions with one undo', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const act = (type, data) => perform(state, dm, { type, ...data });
  act('createMap', { name: 'Hillside', width: 10, height: 8, theme: 'grass' });
  const map = state.maps.at(-1);
  const high = { x: 6, y: 2 }, low = { x: 2, y: 2 };
  act('paintElevation', { mapId: map.id, tiles: [high], height: 4 });
  const before = structuredClone(map);
  const plan = planElevationRoute(map, high, low, 'stairs');
  assert.deepEqual(plan, planElevationRoute(map, low, high, 'stairs'));
  assert.deepEqual(plan.changes.map(({ height }) => height), [1, 2, 3]);
  assert.equal(plan.links.length, 4);
  assert.deepEqual(map, before, 'preview is read-only');
  const build = () => act('setElevationLink', { mapId: map.id, from: high, to: low, connection: 'stairs' });

  map.tiles[2][4] = 'wall';
  const blocked = structuredClone(map);
  assert.throws(build, { status: 409, message: /walkable surface/ });
  assert.deepEqual(map, blocked);
  map.tiles[2][4] = 'grass';
  act('placeObject', { mapId: map.id, objectType: 'chest', x: 4, y: 2 });
  assert.throws(build, { status: 409, message: /obstructing objects/ });
  act('deleteObject', { mapId: map.id, objectId: map.objects[0].id });

  build();
  assert.deepEqual(plan.tiles.map(({ x, y }) => elevationAt(map, x, y)), [0, 1, 2, 3, 4]);
  assert.deepEqual(findPath(map, low, high), plan.tiles.slice(1));
  assert.deepEqual(findPath(map, high, low), plan.tiles.slice(0, -1).reverse());
  const entry = viewFor(state, dm).mapEditHistory[map.id].undo;
  act('undoMapEdit', { mapId: map.id, historyId: entry.id });
  const restored = state.maps.find(candidate => candidate.id === map.id);
  assert.deepEqual(restored.elevations, before.elevations);
  assert.deepEqual(restored.elevationLinks ?? {}, {});
});

test('the route preserves painted heights and rejects a slope that is too steep', () => {
  const map = createMap({ id: 'ridge', name: 'Ridge', width: 9, height: 8, theme: 'stone' });
  map.elevations = { '3,2': 2, '6,2': 4 };
  const from = { x: 2, y: 2 }, to = { x: 6, y: 2 };
  assert.match(planElevationRoute(map, from, to, 'slope').error, /too steep/);
  assert.ok(!planElevationRoute(map, from, to, 'stairs').changes.some(({ x }) => x === 3));
  assert.match(planElevationRoute(map, from, { ...to, y: 3 }, 'stairs').error, /row or column/);
});

function verticesAt(mesh, x, y, z) {
  const vertices = [];
  for (let i = 0; i < mesh.values.length; i += 10) {
    if (mesh.values[i] !== x || mesh.values[i + 1] !== y || mesh.values[i + 2] !== z) continue;
    vertices.push({ normal: mesh.values.slice(i + 3, i + 6), tint: mesh.values.slice(i + 6, i + 9) });
  }
  return vertices;
}

function treadTint(mesh, x, y, z) {
  return verticesAt(mesh, x, y, z).findLast(({ normal }) => normal[1] > .99)?.tint;
}

test('stair treads blend continuously from the local approach tint to the landing tint', () => {
  const map = createMap({ id: 'slope', name: 'Slope', width: 6, height: 6, theme: 'grass' });
  map.elevations = { '2,1': 1 };
  const ground = terrainMesh(map, { board: false });
  map.elevationLinks = { '1,1:2,1': 'stairs' };
  const stairs = terrainMesh(map, { board: false });
  const approach = treadTint(stairs, 1, .2, 1);
  assert.ok(verticesAt(ground, 1, 0, 1).some(({ tint }) =>
    tint.every((channel, index) => channel === approach[index])));
  assert.deepEqual(treadTint(stairs, 2, 1, 1), treadTint(ground, 2, 1, 1));

  map.tiles[1][2] = 'wood';
  const mixed = terrainMesh(map, { board: false });
  const entry = treadTint(mixed, 1, .2, 1);
  const middle = treadTint(mixed, 1.4, .6, 1);
  const landing = treadTint(mixed, 2, 1, 1);
  assert.deepEqual(entry, treadTint(stairs, 1, .2, 1));
  assert.ok(entry[0] < middle[0] && middle[0] < landing[0]);
  assert.ok(entry[1] > middle[1] && middle[1] > landing[1]);
});

test('adjacent stair runs have one continuous tread color at their shared edge', () => {
  const map = createMap({ id: 'wide', name: 'Wide stairs', width: 6, height: 6, theme: 'grass' });
  map.elevations = { '2,1': 1, '2,2': 1 };
  map.elevationLinks = { '1,1:2,1': 'stairs', '1,2:2,2': 'stairs' };
  map.tiles[1][1] = 'stone';
  map.tiles[1][2] = 'stone';
  const mesh = terrainMesh(map, { board: false });
  const shared = verticesAt(mesh, 1.4, .6, 2);
  const treads = shared.filter(({ normal }) => normal[1] > .99);
  assert.ok(treads.length >= 2);
  assert.ok(treads.every(({ tint }) => tint.every((channel, index) => channel === treads[0].tint[index])));
  assert.ok(shared.every(({ normal }) => normal[2] === 0), 'no side faces in the middle of the stairs');
});
