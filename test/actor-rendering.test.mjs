import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh } from '../public/world-mesh.mjs';
import { createCombatTimeline } from '../public/world-combat.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { catalog } from '../src/rules.mjs';

function render(gear, flags = {}) {
  const mesh = new Mesh();
  actorMesh(mesh, { kind: 'player', name: 'Adventurer', hp: 10, color: '#748c66', ...gear }, {
    x: 0, z: 0, floor: 0, yaw: 0, gait: 0, phase: 0,
  }, flags);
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

test('drinking raises the mug and tilts the head before returning to the equipped weapon', () => {
  const timeline = createCombatTimeline();
  const event = { id: 'first-sip', kind: 'drink', mapId: 'inn', actorId: 'hero' };
  const poses = new Map();
  const gear = { weaponId: 'longsword', shieldId: 'shield', ancestryId: 'dragonborn' };
  timeline.update([event], 'inn', 0);
  const begin = timeline.frame(0, poses);
  const sip = timeline.frame(870, poses);
  const pose = sip.drinks.get('hero');
  assert.ok(pose.lift > begin.drinks.get('hero').lift && pose.tilt > 1 && pose.headTilt > .2);
  assert.deepEqual(sip.frames, []);
  assert.equal(sip.reactions.size, 0);
  assert.notDeepEqual(render(gear, { drink: pose }), render({ ...gear, weaponId: 'unarmed-strike' }));
  assert.deepEqual(render(gear, { drink: pose }), render({ ...gear, weaponId: 'dagger' }, { drink: pose }));
  assert.equal(timeline.frame(1450, poses, true).drinks.get('hero').tilt, pose.tilt);
  assert.ok(timeline.frame(1450, poses).drinks.get('hero').lift < pose.lift);
  const finished = timeline.frame(1700, poses);
  assert.equal(finished.active, false);
  assert.deepEqual(render(gear, { drink: finished.drinks.get('hero') }), render(gear));
});
