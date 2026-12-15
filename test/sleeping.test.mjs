import assert from 'node:assert/strict';
import test from 'node:test';
import { objectUseLabel } from '../public/object-panel.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { sleepingPose, SLEEP_TRANSITION_MS } from '../public/world-motion.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { isWalkable } from '../src/maps.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Player').session;
  const other = register(state, 'player', 'Observer').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(dm, 'createMap', { name: 'Bunkroom', width: 14, height: 12, theme: 'stone' });
  const map = state.maps.at(-1);
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { name: 'Orin', ancestryId: 'human', classId: 'wizard' });
  act(other, 'createCharacter', { name: 'Bryn', ancestryId: 'human', classId: 'fighter' });
  const actor = state.actors.find(entry => entry.id === player.characterId);
  act(dm, 'updateActor', { actorId: actor.id, x: 4, y: 5 });
  act(dm, 'updateActor', { actorId: other.characterId, x: 5, y: 4 });
  const place = (objectType, x, y, rotation = 0) => {
    act(dm, 'placeObject', { objectType, x, y, rotation });
    return map.objects.at(-1);
  };
  const use = (object, action = 'lie-down', session = player, actorId = actor.id) =>
    act(session, 'interactObject', { actorId, objectId: object.id, action });
  return { state, dm, player, other, map, actor, act, use, place };
}

test('beds animate a persistent, visible posture without changing rest resources', () => {
  const { state, dm, player, other, map, actor, act, use, place } = table();
  const bed = place('bed', 5, 5, 1);
  act(player, 'editCharacter', { sheet: { hp: 2, exhaustion: 1 } });
  act(player, 'adjustSpellSlots', { level: 1, delta: -1 });
  const resources = () => {
    const { x, y, lastMove, seatedAt, lyingDown, ...character } = actor;
    return structuredClone({ character, shortRests: state.shortRests });
  };
  const before = resources();
  assert.deepEqual(objectUseLabel(bed, actor), ['Lie down', 'lie-down']);
  use(bed);
  assert.equal(actor.lyingDown, true);
  assert.equal(actor.seatedAt, bed.id);
  assert.deepEqual([actor.x, actor.y], [bed.x, bed.y]);
  assert.deepEqual(objectUseLabel(bed, actor), ['Get up', 'stand']);
  assert.equal(use(bed), false);
  assert.deepEqual(resources(), before);
  for (const session of [player, other, dm]) {
    const visible = viewFor(state, session).actors.find(entry => entry.id === actor.id);
    assert.equal(visible.lyingDown, true);
  }
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(viewFor(restored, other).actors.find(entry => entry.id === actor.id).lyingDown, true);
  assert.throws(() => use(bed, 'lie-down', other), { status: 403 });
  assert.throws(() => act(other, 'standFromSeat', { actorId: actor.id }), { status: 403 });
  assert.throws(() => use(bed, 'lie-down', other, other.characterId), /occupied/);
  assert.throws(() => act(dm, 'deleteObject', { objectId: bed.id }), /occupant/);
  act(player, 'standFromSeat');
  assert.equal(actor.lyingDown, undefined);
  assert.equal(actor.seatedAt, undefined);
  assert.ok(isWalkable(map, actor.x, actor.y), 'gets up onto a walkable square beside the bed');
  assert.deepEqual(resources(), before);
  act(dm, 'deleteObject', { objectId: bed.id });
});

test('bedrolls and legacy seated characters support lie-down, and movement clears the pose', () => {
  const { dm, player, actor, act, use, place } = table();
  const chair = place('chair', 4, 6);
  const mat = place('bedroll', 5, 5);
  assert.deepEqual(objectUseLabel(chair, actor), ['Sit', 'use']);
  assert.throws(() => use(chair), /bed or bedroll/);
  use(chair, 'use');
  assert.deepEqual(objectUseLabel(chair, actor), ['Stand up', 'stand']);
  assert.equal(actor.lyingDown, undefined);
  act(player, 'standFromSeat');
  act(dm, 'updateActor', { actorId: actor.id, x: 4, y: 5 });
  use(mat, 'use');
  assert.equal(actor.seatedAt, mat.id);
  assert.equal(actor.lyingDown, undefined);
  use(mat);
  act(player, 'standFromSeat');
  assert.deepEqual([actor.x, actor.y], [mat.x, mat.y], 'getting up from a bedroll does not move the token');
  use(mat);
  act(player, 'move', { x: 8, y: 7 });
  assert.equal(actor.lyingDown, undefined);
  assert.equal(actor.seatedAt, undefined);
  act(dm, 'updateActor', { actorId: actor.id, x: 4, y: 5 });
  use(mat);
  act(dm, 'updateActor', { actorId: actor.id, x: 8, y: 7 });
  assert.equal(actor.lyingDown, undefined);
  assert.equal(actor.seatedAt, undefined);
});

test('a DM can pose a creature without revealing it to an observer in darkness', () => {
  const { state, dm, other, act, use, place, map } = table();
  const mat = place('bedroll', 8, 6);
  act(dm, 'spawnActor', { kind: 'enemy', monsterId: 'bandit', x: 8, y: 5 });
  const bandit = state.actors.at(-1);
  act(dm, 'setSceneVision', { enabled: true, ambient: 'darkness' });
  use(mat, 'lie-down', dm, bandit.id);
  assert.equal(viewFor(state, dm).actors.find(entry => entry.id === bandit.id).lyingDown, true);
  assert.equal(viewFor(state, other).actors.some(entry => entry.id === bandit.id), false);
  assert.equal(viewFor(state, other).log.some(entry => entry.text.includes('lies down')), false);
  assert.equal(bandit.mapId, map.id);
  act(dm, 'standFromSeat', { actorId: bandit.id });
  assert.equal(bandit.lyingDown, undefined);
});

test('sleep transitions can reverse smoothly and reduced motion snaps to the target', () => {
  const surface = { x: 5.5, z: 6, y: .52, length: 1.52, yaw: 0 };
  const pose = {};
  const duration = SLEEP_TRANSITION_MS;
  sleepingPose(pose, null, 0, false);
  assert.deepEqual(sleepingPose(pose, surface, 10, false), { active: true, sleep: null });
  const half = 10 + duration / 2;
  assert.equal(sleepingPose(pose, surface, half, false).sleep.blend, .5);
  assert.equal(sleepingPose(pose, null, half, false).sleep.blend, .5);
  assert.equal(sleepingPose(pose, null, half + duration, false).sleep, null);
  assert.equal(sleepingPose(pose, surface, half + duration, true).sleep.blend, 1);
  assert.equal(sleepingPose({}, surface, 0, false).sleep.blend, 1, 'a reloaded sleeping actor is already lying down');
});

test('the reclining mesh follows mattress height and pillow direction', () => {
  const actor = { kind: 'player', hp: 10, ancestryId: 'human', weaponId: 'longsword', shieldId: 'shield' };
  const position = { x: 5.5, z: 5.5, floor: 2, yaw: 0, phase: 0, gait: 0 };
  const standing = actorMesh(new Mesh(), actor, position, {});
  const render = sleep => {
    const mesh = new Mesh();
    const model = actorMesh(mesh, actor, position, { sleep });
    const withoutEquipment = new Mesh();
    actorMesh(withoutEquipment, { ...actor, weaponId: 'unarmed-strike', shieldId: null }, position, { sleep });
    assert.deepEqual(mesh.values, withoutEquipment.values, 'held equipment is lowered for the pose');
    return model;
  };
  const bed = render({ x: 5.5, z: 6, y: 2.52, length: 1.52, yaw: 0, blend: 1 });
  const rotated = render({ x: 6, z: 5.5, y: 2.52, length: 1.52, yaw: Math.PI / 2, blend: 1 });
  const mat = render({ x: 5.5, z: 5.5, y: 2.12, length: .86, yaw: Math.PI, blend: 1 });
  assert.ok(bed.head[2] > 6.4 && rotated.head[0] < 5.6 && mat.head[2] < 5.25);
  assert.ok(bed.height < standing.height && mat.height < bed.height);
  assert.deepEqual(bed.ground, standing.ground, 'the miniature retains its original tile anchor');
});
