import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh } from '../public/world-mesh.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { catalog } from '../src/rules.mjs';

function render(gear) {
  const mesh = new Mesh();
  actorMesh(mesh, { kind: 'player', name: 'Adventurer', hp: 10, color: '#748c66', ...gear }, {
    x: 0, z: 0, floor: 0, yaw: 0, gait: 0, phase: 0,
  }, {});
  return mesh.values;
}

test('each armor suit changes the player model and a shield extends the off-hand silhouette', () => {
  const bare = render({ armorId: 'unarmored' });
  assert.deepEqual(render({}), bare);
  const variants = new Set([JSON.stringify(bare)]);
  for (const armor of catalog.armor.filter(item => item.group !== 'shield' && item.id !== 'unarmored')) {
    const appearance = JSON.stringify(render({ armorId: armor.id }));
    assert.ok(!variants.has(appearance), `${armor.name} needs a distinct appearance`);
    variants.add(appearance);
  }
  const leftEdge = mesh => {
    let left = 0;
    for (let index = 0; index < mesh.length; index += 10) {
      if (mesh[index + 1] > .30) left = Math.min(left, mesh[index]);
    }
    return left;
  };
  assert.ok(leftEdge(render({ shieldId: 'shield' })) < leftEdge(bare) - .15);
  assert.deepEqual(render({ shieldId: null }), bare);
});
