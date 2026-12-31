import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planBuilding } from '../public/building-catalog.mjs';
import { describeRooms, makeRoofs, roofView } from '../public/world-lighting.mjs';
import { stageBuildingFloor } from '../src/building-placement.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';
import { projectStoreyExterior } from '../src/storey-exteriors.mjs';
import { SIGHT } from '../src/vision.mjs';

function mapAt(level, tile = 'void') {
  const map = createMap({ id: `floor-${level}`, name: `Floor ${level}`, width: 24, height: 24 });
  map.tiles = map.tiles.map(row => row.map(() => tile));
  map.storey = { rootId: 'floor-0', level };
  return map;
}

function townhouse() {
  const plan = planBuilding('merchant-townhouse', { x: 2, y: 3 }, 1);
  const floors = plan.levels.map(floor => {
    const map = mapAt(floor.level, floor.level ? 'void' : 'grass');
    if (!floor.level) map.elevations = Object.fromEntries(floor.tiles.map(({ x, y }) => [`${x},${y}`, 2]));
    return stageBuildingFloor(map, floor, { canBuildOn: () => true });
  });
  return { plan, floors };
}

const coordinatesFor = cells => cells.map(([x, y]) => `${x},${y}`).sort();

test('a rotated, elevated townhouse projects its full bedroom floor and the smaller attic', () => {
  const { plan, floors } = townhouse();
  const [ground, bedrooms, attic] = floors;
  const exterior = projectStoreyExterior([...floors, mapAt(-1)], ground);
  assert.deepEqual(exterior.map(({ level, enclosed }) => [level, enclosed]), [[1, true], [2, true]]);
  for (const { level, cells } of exterior) {
    assert.deepEqual(coordinatesFor(cells), plan.levels[level].tiles.map(({ x, y }) => `${x},${y}`).sort());
  }
  assert.ok(exterior[1].cells.length < exterior[0].cells.length);
  assert.deepEqual(projectStoreyExterior(floors, bedrooms).map(({ level }) => level), [1]);
  assert.equal(projectStoreyExterior(floors, attic), undefined);
  assert.equal(projectStoreyExterior(floors, mapAt(-1)), undefined);

  const map = { ...ground, storeyExterior: exterior };
  const layout = describeRooms(map);
  const view = roofView(map, layout, { viewer: { x: .5, z: .5 } });
  const { faces } = makeRoofs(map, layout, view);
  const roofHeights = faces.filter(face => face.roof).flatMap(({ points }) => points.map(([, y]) => y));
  assert.ok(Math.min(...roofHeights) > 5, 'the shoulder roofs sit above the ground-level roof');
  assert.ok(Math.max(...roofHeights) > 8, 'the attic roof sits above the shoulder roofs');
  assert.ok(faces.some(face => !face.roof && face.points.every(([, y]) => y > 3 && y < 5)));
  assert.ok(faces.some(face => !face.roof && face.points.every(([, y]) => y > 5 && y < 8)));
});

test('roof visibility and the room cutaway follow independent settings', () => {
  const { floors } = townhouse();
  const map = { ...floors[0], storeyExterior: projectStoreyExterior(floors, floors[0]) };
  const layout = describeRooms(map);
  const outside = { x: .5, z: .5 };
  const room = layout.rooms[0];
  const [x, y] = room.cells[0];
  const inside = { x: x + .5, z: y + .5 };
  const normal = roofView(map, layout, { viewer: outside });
  const off = roofView(map, layout, { viewer: outside, hideRoofs: true });
  const offInside = roofView(map, layout, { viewer: inside, hideRoofs: true });
  const airborne = roofView(map, layout, { viewer: { ...inside, airborne: true, floor: 5, groundFloor: 2 } });
  assert.equal(off.uncovered, normal.uncovered);
  assert.equal(offInside.uncovered, room.id);
  assert.equal(offInside.storeys.length, 0);
  assert.notEqual(offInside.key, off.key);
  assert.equal(airborne.key, normal.key);
  assert.equal(makeRoofs(map, layout, normal).faces.some(face => face.roof), true);
  assert.deepEqual(makeRoofs(map, layout, off).faces, makeRoofs(map, layout, normal).faces.filter(face => !face.roof));
  assert.deepEqual(makeRoofs(map, layout, offInside).faces, []);
  assert.equal(makeRoofs(map, layout, roofView(map, layout, { showInteriors: true })).faces.length, 0);
});

test('entering either building cuts all roofs for that player without changing the outdoor or DM view', () => {
  const map = mapAt(0, 'grass');
  map.roofOverrides = { '3,4': 'cover', '4,4': 'cover', '8,4': 'cover', '9,4': 'cover' };
  const layout = describeRooms(map);
  const options = { playerView: true };
  const outside = { x: 2.5, z: 4.5 };
  const first = { x: 3.5, z: 4.5 };
  const second = { x: 8.5, z: 4.5 };
  const coveredRooms = view => makeRoofs(map, layout, view).coveredRooms;
  const outdoors = roofView(map, layout, { ...options, viewer: outside });
  assert.equal(coveredRooms(outdoors), 2);
  for (const viewer of [first, second]) {
    const indoors = roofView(map, layout, { ...options, viewer });
    assert.equal(indoors.uncovered, 'all');
    assert.equal(coveredRooms(indoors), 0);
    assert.equal(coveredRooms(roofView(map, layout, { viewer })), 1, 'DM keeps their room cutaway');
  }
  assert.equal(roofView(map, layout, { ...options, viewer: outside }).key, outdoors.key);
  assert.equal(coveredRooms(roofView(map, layout, { ...options, viewer: outside, hideRoofs: true })), 0);
  const ignored = roofView(map, layout, { ...options, viewer: { ...first, floor: 4, groundFloor: 0, airborne: true } });
  assert.equal(coveredRooms(ignored), 2);
});

test('a custom floor silhouette hides spaces inside its outline and filters individual cells by sight', () => {
  const ground = mapAt(0, 'grass');
  const floor = mapAt(1);
  for (let y = 4; y < 9; y++) {
    for (let x = 6; x < 11; x++) {
      floor.tiles[y][x] = x === 6 || x === 10 || y === 4 || y === 8 ? 'wall' : 'wood';
    }
  }
  floor.tiles[5][10] = 'void';
  floor.tiles[6][8] = 'void';
  floor.tiles[6][9] = 'wall';
  floor.objects.push({ id: 'hidden-chest', type: 'chest', x: 7, y: 5, hidden: true, items: ['secret'] });
  const original = projectStoreyExterior([ground, floor], ground);
  assert.equal(original.length, 1);
  assert.equal(original[0].cells.length, 24);
  assert.ok(original[0].cells.some(([x, y, edge]) => x === 8 && y === 6 && edge === 0));
  assert.ok(original[0].cells.some(([x, y, edge]) => x === 9 && y === 5 && edge === 2));
  floor.objects = [];
  floor.tiles[6][8] = 'wood';
  floor.tiles[6][9] = 'stone';
  assert.deepEqual(projectStoreyExterior([ground, floor], ground), original);

  const field = { at: (x, y) => x === 6 && y === 5 ? SIGHT.bright : SIGHT.remembered };
  const exterior = projectStoreyExterior([ground, floor], ground, field);
  assert.deepEqual(exterior, [{ level: 1, enclosed: true, cells: [[6, 5, 8]] }]);
  const map = { ...ground, storeyExterior: exterior, visibility: [[SIGHT.bright]] };
  const layout = describeRooms(map);
  const { faces } = makeRoofs(map, layout, roofView(map, layout));
  assert.ok(faces.length > 0);
  assert.ok(faces.every(({ roof, points }) => !roof && points.every(([x, , y]) => x >= 6 && x < 7 && y >= 5 && y <= 6)));
  assert.equal(projectStoreyExterior([ground, floor], ground, { at: () => SIGHT.remembered }), undefined);
});

test('the DM roof preference reaches players on different floors and their previews', () => {
  const { floors } = townhouse();
  const [ground, bedrooms] = floors;
  const state = { ...newCampaign(), maps: floors, mapId: ground.id, actors: [] };
  const dm = register(state, 'dm', 'Guide').session;
  const scout = register(state, 'player', 'Scout').session;
  const ranger = register(state, 'player', 'Ranger').session;
  perform(state, scout, { type: 'createCharacter', name: 'Aster', classId: 'fighter' });
  perform(state, ranger, { type: 'createCharacter', name: 'Rowan', classId: 'fighter' });
  const upstairs = state.actors.find(actor => actor.id === ranger.characterId);
  const landing = bedrooms.objects.find(object => object.type === 'stairs');
  Object.assign(upstairs, { mapId: bedrooms.id, x: landing.x, y: landing.y });
  const off = { type: 'setPlayerRoofs', visible: false };
  assert.ok([scout, ranger].every(seat => viewFor(state, seat).playerRoofs));
  assert.throws(() => perform(state, scout, off), { status: 403 });
  assert.throws(() => perform(state, dm, { ...off, visible: 'false' }), { status: 400 });

  perform(state, dm, off);
  assert.equal(perform(state, dm, off), false);
  const saved = JSON.parse(JSON.stringify(state));
  assert.ok([scout, ranger].every(seat => viewFor(saved, seat).playerRoofs === false));
  const downstairsView = viewFor(state, scout);
  const upstairsView = viewFor(state, ranger);
  assert.deepEqual(downstairsView.maps.map(map => map.id), [ground.id]);
  assert.deepEqual(upstairsView.maps.map(map => map.id), [bedrooms.id]);
  assert.deepEqual(downstairsView.maps[0].storeyExterior.map(({ level }) => level), [1, 2]);
  assert.deepEqual(upstairsView.maps[0].storeyExterior.map(({ level }) => level), [1]);

  perform(state, dm, { type: 'setVisionPreview', actorId: ranger.characterId });
  const preview = viewFor(state, dm);
  assert.equal(preview.playerRoofs, false);
  assert.deepEqual(preview.maps, upstairsView.maps);
  assert.throws(() => perform(state, dm, { ...off, visible: true }), { status: 409 });
  perform(state, dm, { type: 'setVisionPreview', actorId: null });
  perform(state, dm, { ...off, visible: true });
  assert.ok([scout, ranger].every(seat => viewFor(state, seat).playerRoofs));
});
