import assert from 'node:assert/strict';
import test from 'node:test';
import { createCombatTimeline } from '../public/world-combat.mjs';
import { EAT_DURATION, eatingGrip, eatingPose } from '../public/world-food.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { createPose, updatePose } from '../public/world-motion.mjs';
import { propMesh } from '../public/world-props.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Player').session;
  const other = register(state, 'player', 'Observer').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(dm, 'createMap', { name: 'Dining room', width: 14, height: 12, theme: 'stone' });
  const map = state.maps.at(-1);
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { name: 'Orin', ancestryId: 'human', classId: 'wizard' });
  act(other, 'createCharacter', { name: 'Bryn', ancestryId: 'human' });
  const actor = state.actors.find(entry => entry.id === player.characterId);
  act(dm, 'updateActor', { actorId: actor.id, x: 4, y: 5 });
  act(dm, 'updateActor', { actorId: other.characterId, x: 6, y: 5 });
  const place = (objectType, x, y) => {
    act(dm, 'placeObject', { objectType, x, y });
    return map.objects.at(-1);
  };
  return { state, dm, player, other, actor, map, act, place };
}

test('eating a platter or ration animates only after its existing use succeeds', () => {
  const { state, dm, player, other, actor, map, act, place } = table();
  const platter = place('feast', 5, 5);
  const treat = place('bush', 3, 5);
  const far = place('feast', 12, 10);
  act(player, 'editCharacter', { sheet: { hp: 1, exhaustion: 1 } });
  act(dm, 'giveItem', { actorId: actor.id, itemId: 'rations' });
  const stats = () => structuredClone({
    hp: actor.hp, slots: actor.slots, exhaustion: actor.exhaustion, conditions: actor.conditions,
    shortRests: state.shortRests, drunkUntil: actor.drunkUntil,
  });
  const before = stats();
  assert.throws(() => act(player, 'interactObject', { objectId: far.id }), /within 5 ft/);
  assert.equal(far.spent, false);
  assert.throws(() => act(other, 'interactObject', { objectId: platter.id, actorId: actor.id }), { status: 403 });
  assert.equal(platter.spent, false);
  act(player, 'interactObject', { objectId: platter.id });
  assert.equal(platter.spent, true);
  const propEvent = state.log.at(-1).animation;
  assert.deepEqual({ ...propEvent, startedAt: 0 }, {
    kind: 'eat', food: 'platter', mapId: map.id, actorId: actor.id, targetId: actor.id,
    from: { x: 4, y: 5 }, to: { x: 4, y: 5 }, startedAt: 0,
  });
  assert.ok(Number.isFinite(propEvent.startedAt));
  for (const session of [player, other, dm]) assert.deepEqual(viewFor(state, session).log.at(-1).animation, propEvent);
  const logSize = state.log.length;
  assert.throws(() => act(player, 'interactObject', { objectId: platter.id }), /already been used/);
  assert.equal(state.log.length, logSize);
  act(player, 'interactObject', { objectId: treat.id });
  assert.equal(state.log.at(-1).animation, undefined, 'gathering berries retains its existing action');
  const rations = item => item === 'rations';
  const quantity = actor.inventory.filter(rations).length;
  act(player, 'useItem', { itemId: 'rations' });
  assert.equal(actor.inventory.filter(rations).length, quantity - 1);
  assert.equal(state.log.at(-1).animation.food, 'rations');
  assert.deepEqual(stats(), before);
});

test('DM-piloted eating respects player line of sight and scene boundaries', () => {
  const { state, dm, player, other, act, place, map } = table();
  const platter = place('feast', 9, 6);
  act(dm, 'spawnActor', { kind: 'npc', monsterId: 'guard', x: 9, y: 5 });
  const guard = state.actors.at(-1);
  act(dm, 'sendCharacters', { actorIds: [other.characterId], mapId: state.maps.find(candidate => candidate.id !== map.id).id });
  act(dm, 'setSceneVision', { enabled: true, ambient: 'darkness' });
  act(dm, 'interactObject', { actorId: guard.id, objectId: platter.id });
  assert.equal(viewFor(state, dm).log.at(-1).animation.actorId, guard.id);
  for (const seat of [player, other]) {
    assert.equal(viewFor(state, seat).log.some(entry => entry.animation?.kind === 'eat'), false);
  }
});

test('eating plays two bites, settles, and supports still poses in reduced motion', () => {
  const first = eatingPose('platter', 680);
  const between = eatingPose('platter', 1055);
  const second = eatingPose('platter', 1380);
  const finished = eatingPose('platter', 2070);
  assert.equal(first.portion, 1);
  assert.ok(first.lift > between.lift && second.lift > between.lift);
  assert.equal(between.portion, .58);
  assert.equal(finished.lift, 0);
  assert.equal(finished.portion, 0);
  assert.ok(eatingPose('platter', 830).crumbs > 0);
  assert.deepEqual(eatingPose('rations', 0, true), eatingPose('rations', EAT_DURATION - 1, true));
  assert.equal(eatingPose('rations', 800, true).crumbs, 0);

  const rest = [.36, .55, -.06];
  const mouth = [0, 1.035, -.158];
  const grip = eatingGrip(rest, mouth, first);
  assert.ok(grip[1] > .9 && Math.abs(grip[0] - mouth[0]) < .06);
});

test('the timeline deduplicates meals, waits for arrival, and ends on departure', () => {
  const actor = { id: 'hero', x: 4, y: 5 };
  const pose = createPose({ ...actor, x: 3 }, 0);
  updatePose(pose, { ...actor, lastMove: { id: 'arrive', from: { x: 3, y: 5 }, path: [actor] } }, 0);
  const poses = new Map([[actor.id, pose]]);
  const event = { id: 'first', kind: 'eat', food: 'rations', mapId: 'tavern', actorId: actor.id, from: actor, startedAt: 1000 };
  const timeline = createCombatTimeline();
  timeline.update([event, event, { ...event, id: 'old', startedAt: 1000 - EAT_DURATION }], 'tavern', 0, false, 1000);
  assert.equal(timeline.frame(0, poses).meals.size, 0);
  pose.x = 4.5;
  pose.path.length = 0;
  pose.moving = false;
  assert.equal(timeline.frame(200, poses).meals.get(actor.id).food, 'rations');
  const done = timeline.frame(200 + EAT_DURATION, poses);
  assert.equal(done.active, false);
  assert.equal(done.frames.length, 0, 'meals never enter the attack effects pipeline');
  timeline.update([{ ...event, id: 'second' }], 'tavern', 2600, false, 3600);
  assert.equal(timeline.frame(2600, poses).active, false, 'historical meals do not replay');
  timeline.update([{ ...event, id: 'third', startedAt: 3800 }], 'tavern', 2800, false, 3800);
  assert.equal(timeline.frame(2800, poses).meals.size, 1);
  updatePose(pose, { ...actor, y: 6, lastMove: { id: 'leave', from: actor, path: [{ x: 4, y: 6 }] } }, 3100);
  assert.equal(timeline.frame(3100, poses).meals.size, 0);
});

test('the food meshes distinguish a roast, bread, and an emptied platter', () => {
  const actor = { kind: 'player', hp: 8, ancestryId: 'human', weaponId: 'longsword' };
  const pose = { x: 4.5, z: 5.5, floor: 0, yaw: 0, gait: 0, phase: 0 };
  const render = (miniature, flags) => {
    const mesh = new Mesh();
    const model = actorMesh(mesh, miniature, pose, flags);
    assert.ok(mesh.values.every(Number.isFinite));
    return { values: mesh.values, model };
  };
  const seat = { blend: 1, height: .37, yaw: 0 };
  const meal = eatingPose('rations', 680);
  const bread = render(actor, { meal, seat });
  const roast = render(actor, { meal: { ...meal, food: 'platter' }, seat });
  assert.notDeepEqual(bread.values, roast.values);
  assert.deepEqual(bread.values, render({ ...actor, weaponId: 'unarmed-strike' }, { meal, seat }).values);
  assert.ok(bread.model.hand[1] > render(actor, { seat }).model.hand[1]);
  const mealForBeast = render({ kind: 'npc', hp: 10, monsterId: 'wolf' }, { meal });
  assert.ok(mealForBeast.values.length > render({ kind: 'npc', hp: 10, monsterId: 'wolf' }, {}).values.length);
  const platter = { type: 'feast', x: 1, y: 1 };
  const full = new Mesh(), empty = new Mesh();
  propMesh(full, platter);
  propMesh(empty, { ...platter, spent: true });
  assert.ok(full.values.length > empty.values.length && empty.values.length > 0);
});

test('waterskin plays a visible sip without spending an item, action, or resource', () => {
  const { state, dm, player, other, actor, map, act } = table();
  assert.throws(() => act(player, 'useItem', { itemId: 'waterskin' }), /not in your inventory/);
  act(dm, 'giveItem', { actorId: actor.id, itemId: 'waterskin' });
  assert.throws(() => act(other, 'useItem', { actorId: actor.id, itemId: 'waterskin' }), { status: 403 });
  act(dm, 'startCombat', { actorIds: [actor.id, other.characterId] });
  const before = structuredClone(actor);
  const resources = () => {
    const { action, bonus, movement, objectInteraction, attacksRemaining, activeId } = state.encounters[map.id];
    return { action, bonus, movement, objectInteraction, attacksRemaining, activeId };
  };
  const turns = resources();
  act(player, 'useItem', { itemId: 'waterskin' });
  assert.deepEqual(actor, before);
  assert.deepEqual(resources(), turns);
  const { animation, text } = state.log.at(-1);
  assert.equal(text, '');
  assert.equal(animation.vessel, 'waterskin');
  assert.equal(animation.kind, 'drink');
  for (const seat of [player, other, dm]) {
    assert.deepEqual(viewFor(state, seat).log.at(-1).animation, animation);
  }
  const timeline = createCombatTimeline();
  timeline.update([{ ...animation, id: 'sip' }], map.id, 0, false, animation.startedAt);
  timeline.frame(0, new Map());
  assert.equal(timeline.frame(650, new Map()).drinks.get(actor.id)?.vessel, 'waterskin');
  const reconnect = createCombatTimeline();
  reconnect.update([{ ...animation, id: 'sip' }], map.id, 2500, false, animation.startedAt + 2500);
  assert.equal(reconnect.frame(2500, new Map()).drinks.size, 0);
  act(dm, 'endCombat');
  act(dm, 'sendCharacters', { actorIds: [other.characterId], mapId: state.maps.find(scene => scene.id !== map.id).id });
  act(player, 'useItem', { itemId: 'waterskin' });
  const secondSipId = state.log.at(-1).id;
  assert.equal(viewFor(state, other).log.some(entry => entry.id === secondSipId), false);
});
