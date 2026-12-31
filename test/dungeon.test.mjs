import assert from 'node:assert/strict';
import test from 'node:test';
import { getElevationConnections, isDifficultTerrain, planDungeon, surfaceAt } from '../public/map-geometry.mjs';
import { advancePose, createPose, displayedPose, updatePose } from '../public/world-motion.mjs';
import { terrainMesh } from '../public/world-terrain.mjs';
import { newCampaign, perform, register } from '../src/game.mjs';
import {
  canTraverse, createMap, findPath, hasLineOfSight, isWalkable, paintElevation, setElevationLink, stepCost,
} from '../src/maps.mjs';

function board(width = 8, height = 8, theme = 'stone') {
  return createMap({ id: 'test-dungeon', name: 'Dungeon', width, height, theme });
}

test('dungeon brushes make enclosed rooms and connect them through a passage', () => {
  const map = board();
  const from = { x: 2, y: 2 };
  const to = { x: 6, y: 6 };
  for (const { x, y, tile } of planDungeon(map, from, to, 'room', 'rubble')) map.tiles[y][x] = tile;
  assert.equal(map.tiles[2][4], 'wall');
  assert.equal(map.tiles[3][4], 'rubble');
  assert.deepEqual(findPath(map, { x: 3, y: 1 }, { x: 4, y: 4 }), []);

  const passage = planDungeon(map, { x: 3, y: 1 }, { x: 4, y: 4 }, 'corridor');
  for (const { x, y, tile } of passage) map.tiles[y][x] = tile;
  assert.deepEqual(findPath(map, { x: 3, y: 1 }, { x: 4, y: 4 }).at(-1), { x: 4, y: 4 });
  assert.equal(map.tiles[2][5], 'wall');
  assert.ok(planDungeon(map, from, to, 'cavern').some(point => point.tile === 'wall'));
  assert.deepEqual(planDungeon(map, from, { x: 20, y: 20 }, 'room'), []);
});

test('L-shaped corridor walls keep ends, doors and existing features clear', () => {
  const map = board(12, 11, 'grass');
  map.objects = [
    { id: 'door', type: 'wood-door', x: 6, y: 5, open: true },
    { id: 'chest', type: 'chest', x: 4, y: 4 },
  ];
  map.elevations = { '2,6': 1 };
  map.tiles[6][4] = 'road';
  map.tiles[5][7] = 'wall';
  map.tiles[7][7] = 'wall';
  const start = { x: 2, y: 5 }, finish = { x: 6, y: 8 };
  const plan = planDungeon(map, start, finish, 'corridor', 'stone', 1);
  for (const { x, y, tile } of plan) map.tiles[y][x] = tile;
  assert.equal(map.tiles[4][3], 'wall');
  assert.equal(map.tiles[6][5], 'wall');
  assert.equal(map.tiles[5][1], 'grass', 'entry stays open');
  assert.equal(map.tiles[9][6], 'grass', 'exit stays open');
  assert.equal(map.tiles[5][6], 'grass', 'a door keeps its tile');
  assert.equal(map.tiles[4][4], 'grass', 'a prop keeps its tile');
  assert.equal(map.tiles[6][2], 'grass', 'a raised tile keeps its terrain');
  assert.equal(map.tiles[6][4], 'road');
  assert.equal(map.tiles[6][7], 'grass', 'preserve a pre-cut opening in the neighboring wall');
  assert.ok(findPath(map, start, finish).length);
});

test('the difficult terrain classifier matches the movement charge', () => {
  const map = board();
  for (const tile of ['grass', 'stone', 'wood', 'road', 'grate', 'sand', 'shallow-water', 'ice', 'rubble']) {
    map.tiles[0][1] = tile;
    assert.equal(stepCost(map, { x: 0, y: 0 }, { x: 1, y: 0 }), isDifficultTerrain(tile) ? 10 : 5, tile);
  }
});

test('connectors govern pathfinding, movement costs, and 3D surfaces after terrain edits', () => {
  const map = board(3, 1);
  const low = { x: 0, y: 0 };
  const middle = { x: 1, y: 0 };
  const high = { x: 2, y: 0 };
  paintElevation(map, [middle], 1);
  paintElevation(map, [high], 3);
  assert.equal(canTraverse(map, low, middle), false);
  assert.deepEqual(findPath(map, low, high), []);
  assert.throws(() => setElevationLink(map, middle, high, 'slope'), /Slopes span 5 feet/);
  setElevationLink(map, low, middle, 'slope');
  setElevationLink(map, middle, high, 'stairs');
  assert.deepEqual(findPath(map, low, high), [middle, high]);
  assert.equal(stepCost(map, middle, high), 10);
  assert.equal(surfaceAt(map, 0.25, 0.02), 0.25, 'full tile and edge used by the slope');
  assert.equal(surfaceAt(map, 0.75, 0.5), 0.75);
  assert.equal(surfaceAt(map, 1.75, 0.5), 2.5);
  assert.ok(terrainMesh(map).values.every(Number.isFinite));

  paintElevation(map, [high], 5);
  assert.equal(canTraverse(map, middle, high), false);
  assert.deepEqual(getElevationConnections(map).map(connection => connection.type), ['slope']);
  assert.equal(surfaceAt(map, 1.75, 0.5), 1);
  setElevationLink(map, high, middle, 'ladder');
  assert.equal(canTraverse(map, middle, high), true);
  assert.equal(stepCost(map, middle, high), 45);
  map.tiles[0][2] = 'wall';
  assert.equal(canTraverse(map, middle, high), false);
  assert.equal(surfaceAt(map, 1.99, 0.5), 1);
});

test('a taller ladder takes longer and moves the climbing model vertically', () => {
  function climb(height) {
    const map = board(3, 3);
    const from = { x: 0, y: 1 }, to = { x: 1, y: 1 };
    paintElevation(map, [to], height);
    setElevationLink(map, from, to, 'ladder');
    const pose = createPose(from, 0);
    updatePose(pose, { ...to, lastMove: { id: 'climb', from, path: [to] } }, 0, map);
    advancePose(pose, 400);
    const first = displayedPose(map, pose);
    advancePose(pose, 700);
    return { first, next: displayedPose(map, pose), moving: pose.moving };
  }
  const short = climb(1), tall = climb(4);
  assert.equal(short.first.climb, true);
  assert.equal(tall.first.climb, true);
  assert.equal(tall.first.x, tall.next.x, 'hands and feet stay on the ladder as the model rises');
  assert.ok(tall.next.floor > tall.first.floor);
  assert.notEqual(tall.next.phase, tall.first.phase);
  assert.ok(short.next.x > tall.next.x, 'the shorter climb reaches its landing first');
});

test('raised terrain blocks sight below it and leaves a clear view from above', () => {
  const map = board(3, 1);
  const first = { x: 0, y: 0 };
  const last = { x: 2, y: 0 };
  paintElevation(map, [{ x: 1, y: 0 }], 2);
  assert.equal(hasLineOfSight(map, first, last), false);
  assert.equal(hasLineOfSight(map, last, first), false);
  paintElevation(map, [first, last], 3);
  assert.equal(hasLineOfSight(map, first, last), true);
});

test('keyboard steps and click paths both cross a ladder from the same game state', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Builder').session;
  const player = register(state, 'player', 'Explorer').session;
  const map = board();
  state.maps.push(map);
  perform(state, dm, { type: 'activateMap', mapId: map.id });
  perform(state, player, { type: 'createCharacter', name: 'Explorer', classId: 'fighter' });
  const actor = state.actors.find(({ id }) => id === player.characterId);
  const down = { ...map.spawn };
  const up = { x: down.x + 1, y: down.y };
  perform(state, dm, { type: 'paintElevation', mapId: map.id, tiles: [up], height: 3 });
  assert.equal(perform(state, player, { type: 'step', dx: 1, dy: 0 }), false);
  assert.throws(() => perform(state, player, { type: 'move', ...up }), /There is no open path/);
  perform(state, dm, { type: 'setElevationLink', mapId: map.id, from: down, to: up, connection: 'ladder' });
  perform(state, player, { type: 'step', dx: 1, dy: 0 });
  assert.deepEqual(actor.lastMove.path, [up]);
  perform(state, player, { type: 'move', ...down });
  assert.deepEqual(actor.lastMove.path, [down]);

  const firstStair = { x: down.x, y: down.y - 1 };
  const secondStair = { x: up.x, y: up.y - 1 };
  paintElevation(map, [firstStair], 1);
  paintElevation(map, [secondStair], 2);
  setElevationLink(map, down, firstStair, 'stairs');
  setElevationLink(map, firstStair, secondStair, 'stairs');
  setElevationLink(map, secondStair, up, 'stairs');
  assert.deepEqual(findPath(map, down, up), [firstStair, secondStair, up]);
  perform(state, player, { type: 'step', dx: 1, dy: 0 });
  assert.deepEqual(actor.lastMove.path, [up]);
});

test('the furnished dungeon keeps both connector landings accessible', () => {
  for (const [width, height] of [[12, 10], [20, 16], [48, 48]]) {
    const map = board(width, height, 'dungeon');
    assert.equal(isWalkable(map, map.spawn.x, map.spawn.y), true);
    const connections = getElevationConnections(map);
    assert.deepEqual(new Set(connections.map(connection => connection.type)), new Set(['stairs', 'ladder']));
    for (const { low, high } of connections) {
      assert.equal(canTraverse(map, low, high), true);
      assert.ok(findPath(map, map.spawn, high).length > 0);
    }
    assert.ok(map.objects.some(({ type }) => type.endsWith('-trap')));
  }
});
