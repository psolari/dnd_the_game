import assert from 'node:assert/strict';
import test from 'node:test';
import { gridMesh, shallowWaterJoins, terrainMesh } from '../public/world-terrain.mjs';

test('shallow pools omit internal banks and grid lines while keeping shore edges', () => {
  const single = { width: 1, height: 1, tiles: [['shallow-water']] };
  const pool = { width: 2, height: 1, tiles: [['shallow-water', 'shallow-water']] };
  const terrainSize = map => terrainMesh(map, { board: false }).values.length;
  assert.ok(shallowWaterJoins(pool, 0, 0, 1, 0));
  assert.ok(!shallowWaterJoins(pool, 0, 0, -1, 0));
  assert.ok(!shallowWaterJoins({ ...pool, tiles: [['shallow-water', 'water']] }, 0, 0, 1, 0));
  assert.ok(!shallowWaterJoins({ ...pool, elevations: { '1,0': 1 } }, 0, 0, 1, 0));
  assert.equal(2 * terrainSize(single) - terrainSize(pool), 60 * 10, 'remove two interior bank boxes');
  assert.equal(2 * gridMesh(single).values.length - gridMesh(pool).values.length, 60 * 10, 'remove both interior grid lines');
});
