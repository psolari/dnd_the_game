import assert from 'node:assert/strict';
import test from 'node:test';
import { BUILDING_CATALOG, BUILDING_CATEGORIES, planBuilding } from '../public/building-catalog.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { propTiles, propType } from '../public/prop-catalog.mjs';
import { describeRooms } from '../public/world-lighting.mjs';
import { BuildingPlacementError, stageBuildingFloor } from '../src/building-placement.mjs';
import { standardObject } from '../src/map-prefabs.mjs';
import { createMap, findPath, isWalkable, paintElevation, setElevationLink, TILE_TYPES } from '../src/maps.mjs';
import { catalog } from '../src/rules.mjs';

const origin = { x: 2, y: 3 };
const freshMap = () => createMap({ id: 'test-map', name: 'Test map', width: 32, height: 28 });
const key = ({ x, y }) => `${x},${y}`;

test('all buildings can be furnished in each orientation using valid terrain and inventory', () => {
  for (const category of BUILDING_CATEGORIES) {
    assert.ok(BUILDING_CATALOG.filter(entry => entry.category === category).length >= 2, category);
  }
  const itemIds = new Set(catalog.items.map(({ id }) => id));
  for (const building of BUILDING_CATALOG) {
    for (const rotation of [0, 1, 2, 3]) {
      const plan = planBuilding(building.id, origin, rotation);
      assert.equal(plan.width, rotation % 2 ? building.height : building.width);
      assert.equal(plan.height, rotation % 2 ? building.width : building.height);
      assert.equal(plan.levels.length, building.storeys);
      for (const floor of plan.levels) {
        const map = freshMap();
        const staged = stageBuildingFloor(map, floor);
        const area = `${building.name} on level ${floor.level} at rotation ${rotation}`;
        assert.ok(floor.tiles.every(({ x, y, tile }) => TILE_TYPES.includes(tile)
          && x >= origin.x && x < origin.x + plan.width && y >= origin.y && y < origin.y + plan.height), area);
        assert.equal(staged.objects.length, floor.objects.length, area);
        assert.ok(staged.objects.every(object => object.items.every(id => itemIds.has(id))), area);
        assert.equal(map.objects.length, 0, area);
      }
    }
  }

  const { levels: [rotated] } = planBuilding('lantern-taproom', { x: 3, y: 4 }, 1);
  const bar = rotated.objects.find(object => object.type === 'bar-counter');
  const mug = rotated.objects.find(object => object.type === 'mug');
  assert.equal(bar.rotation, 1);
  assert.deepEqual(propTiles(bar), [{ x: 9, y: 6 }, { x: 9, y: 7 }]);
  assert.deepEqual({ x: mug.x, y: mug.y }, { x: 9, y: 6 });
  assert.equal(planBuilding('farm-cottage', origin, 4), null);
});

test('every floor has connected walks from the exterior door or stair landing', () => {
  for (const building of BUILDING_CATALOG) {
    const plan = planBuilding(building.id, origin);
    for (const floor of plan.levels) {
      const map = stageBuildingFloor(freshMap(), floor);
      for (const object of map.objects) {
        if (propType(object.type).interaction === 'door') object.open = true;
      }
      const entry = floor.entrance ?? floor.objects.find(object => object.passage);
      assert.ok(isWalkable(map, entry.x, entry.y), building.name);
      const footprint = new Set(floor.tiles.map(key));
      const outside = (x, y) => !footprint.has(key({ x, y }));
      for (const point of floor.tiles) {
        if (key(point) === key(entry) || !isWalkable(map, point.x, point.y)) continue;
        assert.ok(findPath(map, entry, point, outside).length, `${building.name} · ${floor.label} · ${key(point)}`);
      }
    }
  }
});

test('upper floors have matching stair positions on adjacent levels after rotation', () => {
  const buildings = BUILDING_CATALOG.filter(entry => entry.storeys > 1);
  assert.ok(buildings.some(entry => entry.storeys > 2));
  for (const building of buildings) {
    for (const rotation of [0, 1, 2, 3]) {
      const plan = planBuilding(building.id, origin, rotation);
      for (const floor of plan.levels) {
        const stairs = floor.objects.filter(object => object.passage);
        assert.ok(stairs.length);
        for (const { x, y, passage } of stairs) {
          assert.equal(Math.abs(passage.level - floor.level), 1);
          assert.deepEqual({ x: passage.x, y: passage.y }, { x, y });
          assert.ok(plan.levels[passage.level].objects.some(object => object.type === 'stairs' && object.x === x && object.y === y
            && object.passage.level === floor.level));
        }

        const map = freshMap();
        if (floor.level) {
          const { x, y } = stairs[0];
          map.spawn = { x, y };
          for (const row of map.tiles) row.fill('void');
        }
        const staged = stageBuildingFloor(map, floor, {
          canBuildOn: floor.level ? (surface, x, y) => surface.tiles[y][x] === 'void' : undefined,
          resolvePassage: ({ level, x, y }) => ({ targetMapId: `floor-${level}`, targetPoint: { x, y }, travelScope: 'actor' }),
        });
        const installed = staged.objects.find(object => object.type === 'stairs');
        const { x, y, level } = stairs[0].passage;
        assert.deepEqual(installed.targetPoint, { x, y });
        assert.equal(installed.targetMapId, `floor-${level}`);
        assert.equal(installed.travelScope, 'actor');
        assert.ok(isWalkable(staged, installed.x, installed.y));
        if (floor.level) assert.equal(staged.tiles[0][0], 'void');
      }
    }
  }
});

test('building placement preserves unpainted cells and retains an even foundation height', () => {
  const map = freshMap();
  const { levels: [floor] } = planBuilding('lantern-taproom', origin);
  map.tiles[origin.y][origin.x] = 'water';
  map.roofOverrides = { [key(origin)]: 'open' };
  paintElevation(map, floor.tiles, 2);
  const original = structuredClone(map);
  const staged = stageBuildingFloor(map, floor);
  assert.deepEqual(map, original);
  assert.equal(staged.tiles[origin.y][origin.x], 'water');
  assert.equal(staged.roofOverrides[key(origin)], 'open');
  assert.ok(floor.tiles.every(({ x, y }) => elevationAt(staged, x, y) === 2));
  const rooms = describeRooms(staged);
  assert.ok(rooms.roomAt(origin.x + 4, origin.y + 3) > 0);
  assert.equal(rooms.roomAt(origin.x + 4, origin.y + 5), 0);
});

test('building placement rejects conflicts without editing the supplied map', () => {
  const { levels: [floor] } = planBuilding('farm-cottage', origin);
  const map = freshMap();
  const assertUnchanged = (target, expectedMessage, options) => {
    const previous = structuredClone(target);
    assert.throws(() => stageBuildingFloor(target, floor, options), error => (
      error instanceof BuildingPlacementError && expectedMessage.test(error.message)
    ));
    assert.deepEqual(target, previous);
  };
  const small = createMap({ id: 'small', name: 'Small', width: 6, height: 6 });
  assertUnchanged(small, /whole building/);
  assertUnchanged(map, /creatures/, { occupied: (x, y) => x === origin.x && y === origin.y });
  assertUnchanged({ ...map, spawn: origin }, /party spawn/);
  assertUnchanged({ ...map, objects: [standardObject('barrel', 'barrel', origin.x + 1, origin.y + 2)] }, /Move Barrel/);

  const water = structuredClone(map);
  water.tiles[origin.y][origin.x] = 'water';
  assertUnchanged(water, /clear ground/);

  const slope = structuredClone(map);
  paintElevation(slope, [origin], 1);
  assertUnchanged(slope, /Level the building site/);

  const connection = structuredClone(map);
  paintElevation(connection, floor.tiles, 1);
  setElevationLink(connection, { x: origin.x, y: origin.y - 1 }, origin, 'stairs');
  assertUnchanged(connection, /stairs, ladders, and slopes/);
});
