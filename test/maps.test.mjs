import assert from 'node:assert/strict';
import test from 'node:test';
import { propTiles } from '../public/prop-catalog.mjs';
import { bakeLighting, describeRooms, makeRoofs } from '../public/world-lighting.mjs';
import {
  createMap, createStarterCampaign, findPath, hasLineOfSight, isWalkable, movementCost, TILE_TYPES,
} from '../src/maps.mjs';

function openMap(width = 5, height = 3) {
  return createMap({ id: 'test-map', name: 'Test Map', width, height });
}

test('a furnished room covers its interior and leaves its approach outside', () => {
  const map = createMap({ id: 'inn', name: 'The Inn', width: 14, height: 12, theme: 'tavern' });
  const rooms = describeRooms(map);
  const { x, y } = map.spawn;
  assert.equal(rooms.rooms.length, 1);
  assert.equal(rooms.roomAt(x, y), 0);
  assert.equal(rooms.roomAt(x, y - 1), 0, 'the doorway is a threshold');
  const inside = rooms.roomAt(x, y - 2);
  assert.ok(inside > 0);
  assert.ok(makeRoofs(map, rooms, 0).mesh.values.length > 0);
  assert.equal(makeRoofs(map, rooms, inside).mesh.values.length, 0);

  map.roofOverrides = { [`${x},${y - 2}`]: 'open', '0,0': 'cover' };
  const revised = describeRooms(map);
  assert.equal(revised.roomAt(x, y - 2), 0);
  assert.ok(revised.roomAt(0, 0) > 0);
  assert.equal(revised.rooms.length, 2);
});

test('furnished templates offer reachable interactions from spawn at compact and standard sizes', () => {
  const cases = [
    ['tavern', ['wood-door', 'round-table', 'chair', 'noticeboard']],
    ['crypt', ['iron-gate', 'altar', 'brazier']],
    ['dungeon', ['ornate-chest', 'lever', 'rune-trap']],
    ['forest-camp', ['tent', 'campfire', 'log']],
    ['market', ['market-stall', 'feast', 'lantern']],
  ];
  for (const [theme, props] of cases) {
    for (const [width, height] of [[6, 6], [48, 6], [6, 48], [14, 12], [20, 16]]) {
      const map = createMap({ id: theme, name: theme, width, height, theme });
      assert.ok(isWalkable(map, map.spawn.x, map.spawn.y));
      for (const type of props) {
        const object = map.objects.find(entry => entry.type === type);
        assert.ok(object, `${theme} includes ${type} at ${width} × ${height}`);
        assert.ok(propTiles(object).some(({ x, y }) => [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) =>
          (x + dx === map.spawn.x && y + dy === map.spawn.y)
          || findPath(map, map.spawn, { x: x + dx, y: y + dy }).length)),
        `${theme} has an approach to ${type} at ${width} × ${height}`);
      }
      if (['tavern', 'crypt'].includes(theme)) {
        const entry = map.objects.find(object => object.x === map.spawn.x && object.y === map.spawn.y - 1);
        assert.equal(entry.rotation % 2, 0, 'entrance frame aligns with the south wall');
        assert.ok(describeRooms(map).roomAt(map.spawn.x, map.spawn.y - 2));
      }
      if (theme === 'tavern') {
        const table = map.objects.find(object => object.type === 'round-table');
        const seat = map.objects.find(object => object.type === 'chair' && object.x === table.x && object.y === table.y + 1);
        assert.equal(seat.rotation, 0, 'chair faces north toward the table');
      }
    }
  }
});

test('local lights warm adjoining tiles and terrain blocks light across walls', () => {
  const map = openMap(8, 7);
  map.lighting = 'night';
  for (const row of map.tiles) row[4] = 'wall';
  const lantern = { id: 'lamp', type: 'lantern', x: 3, y: 3, lit: true };
  const layout = describeRooms(map);
  const lit = bakeLighting(map, layout, [lantern]);
  const unlit = bakeLighting(map, layout, [{ ...lantern, lit: false }]);
  assert.ok(lit.at(2, 3)[0] > unlit.at(2, 3)[0] + .25);
  assert.ok(lit.at(2, 3)[0] > lit.at(2, 3)[2]);
  assert.deepEqual(lit.at(5, 3), unlit.at(5, 3));
  assert.ok(unlit.at(3, 3)[0] < unlit.at(1, 3)[0]);
  assert.ok(bakeLighting({ ...map, lighting: 'day' }, layout).at(1, 3)[0] > unlit.at(1, 3)[0]);
});

test('carried lanterns illuminate their facing or a hooded circle', () => {
  const map = openMap(12, 12);
  map.lighting = 'night';
  const layout = describeRooms(map);
  const holder = { mapId: map.id, x: 5, y: 5, light: { lit: true, rotation: 0, fuelMs: 10000, startedAt: Date.now() } };
  const baseline = bakeLighting(map, layout);
  const beam = bakeLighting(map, layout, [], [{ ...holder, light: { ...holder.light, itemId: 'lantern-bullseye' } }]);
  assert.ok(beam.at(5, 2)[0] > baseline.at(5, 2)[0] + .3);
  assert.deepEqual(beam.at(2, 5), baseline.at(2, 5));
  const hooded = bakeLighting(map, layout, [], [{ ...holder, light: { ...holder.light, itemId: 'lantern-hooded', hooded: true } }]);
  assert.ok(hooded.at(5, 5)[0] > baseline.at(5, 5)[0]);
  assert.deepEqual(hooded.at(5, 7), baseline.at(5, 7));
});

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
