import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createMap, createStarterCampaign, findPath, hasLineOfSight, isWalkable, movementCost, TILE_TYPES,
} from '../src/maps.mjs';

function openMap(width = 5, height = 3) {
  return createMap({ id: 'test-map', name: 'Test Map', width, height });
}

test('starter maps use valid tiles and each prepared actor is reachable', () => {
  const { maps, mapId, placements } = createStarterCampaign();
  assert.equal(maps[0].id, mapId);
  assert.equal(maps.length, 2);

  for (const map of maps) {
    assert.equal(map.tiles.length, map.height);
    assert.equal(isWalkable(map, map.spawn.x, map.spawn.y), true);
    for (const row of map.tiles) {
      assert.equal(row.length, map.width);
      assert.ok(row.every(tile => TILE_TYPES.includes(tile)));
    }
  }

  for (const actor of placements) {
    const map = maps.find(candidate => candidate.id === actor.mapId);
    assert.ok(map, actor.name);
    assert.ok(findPath(map, map.spawn, actor).length, actor.name);
  }
});

test('pathfinding minimizes movement cost around sand and occupied tiles', () => {
  const map = openMap();
  map.tiles[1].splice(1, 3, 'sand', 'sand', 'sand');
  const start = { x: 0, y: 1 };
  const goal = { x: 4, y: 1 };
  const occupied = (x, y) => x === 2 && y === 0;

  const path = findPath(map, start, goal, occupied);
  assert.deepEqual(path.at(-1), goal);
  assert.ok(path.every(({ x, y }) => !occupied(x, y)));
  assert.equal(path.reduce((total, { x, y }) => total + movementCost(map, x, y), 0), 20);
  assert.equal(movementCost(map, 1, 1), 10);
});

test('diagonal movement respects blocked corners and boundaries', () => {
  const map = openMap(2, 2);
  const start = { x: 0, y: 0 };
  const goal = { x: 1, y: 1 };
  map.tiles[0][1] = 'wall';
  assert.deepEqual(findPath(map, start, goal), [{ x: 0, y: 1 }, goal]);

  map.tiles[1][0] = 'tree';
  assert.deepEqual(findPath(map, start, goal), []);
  assert.deepEqual(findPath(map, start, { x: -1, y: 1 }), []);
});

test('line of sight checks each crossed tile and allows sight across water', () => {
  const map = openMap();
  const start = { x: 0, y: 0 };
  const target = { x: 4, y: 2 };
  map.tiles[0][1] = 'water';
  assert.equal(isWalkable(map, 1, 0), false);
  assert.equal(hasLineOfSight(map, start, target), true);

  map.tiles[0][1] = 'wall';
  assert.equal(hasLineOfSight(map, start, target), false);
  assert.equal(hasLineOfSight(map, target, start), false);
});

test('line of sight cannot pass through a sealed diagonal', () => {
  const map = openMap(2, 2);
  const start = { x: 0, y: 0 };
  const target = { x: 1, y: 1 };
  map.tiles[0][1] = 'wall';
  assert.equal(hasLineOfSight(map, start, target), true);

  map.tiles[1][0] = 'tree';
  assert.equal(hasLineOfSight(map, start, target), false);
});
