import assert from 'node:assert/strict';
import test from 'node:test';
import { dryRunTrigger, newCampaign, perform, previewEnvironmentalAttack, register, viewFor } from '../src/game.mjs';
import { createMap, isWalkable, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { advancePose, createPose, displayedPose, updatePose } from '../public/world-motion.mjs';
import { mechanismAngle } from '../public/world-props.mjs';

function setup() {
  const map = createMap({ id: 'workshop', name: 'Workshop', width: 14, height: 14 });
  const mapId = map.id;
  const state = { ...newCampaign(), maps: [map], mapId, actors: [] };
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Scout').session;
  const act = (session, type, fields = {}) => perform(state, session, { type, ...fields });
  const actor = () => state.actors.find(entry => entry.id === player.characterId);
  act(player, 'createCharacter', { name: 'Scout', classId: 'fighter' });
  act(dm, 'updateActor', { actorId: player.characterId, x: 5, y: 5, maxHp: 30, hp: 30 });
  const scene = () => state.maps.find(entry => entry.id === mapId);
  const fixture = id => scene().objects.find(object => object.id === id);
  const edit = (objectId, fields) => act(dm, 'updateObject', { mapId, objectId, ...fields });
  function place(objectType, x, y, fields) {
    act(dm, 'placeObject', { mapId, objectType, x, y });
    const id = scene().objects.at(-1).id;
    if (fields) edit(id, fields);
    return id;
  }
  return { state, mapId, dm, player, act, actor, scene, fixture, edit, place };
}

const durability = { hp: 6, maxHp: 6, ac: 12, breakDc: 1 };
const blast = { name: 'Barrel blast', radius: 5, dice: '8', damageType: 'fire', style: 'blast', onBreak: true };
const copyCheck = (ok, message) => { if (!ok) throw new Error(message); };

test('explosive barrels require DM opt-in, release once on break and can be repaired and rearmed', () => {
  const { state, dm, player, act, actor, mapId, scene, fixture, edit, place } = setup();
  const objectId = place('barrel', 6, 5);
  assert.throws(() => edit(objectId, { environmentAttack: blast }), /durability/);
  edit(objectId, { durability });
  act(player, 'attackObject', { objectId, method: 'break' });
  assert.equal(actor().hp, 30);
  assert.equal(fixture(objectId).destroyed, true);
  edit(objectId, { durability, environmentAttack: blast });
  const preview = previewEnvironmentalAttack(state, dm, { mapId, objectId });
  assert.equal(preview.targets[0].id, player.characterId);
  act(player, 'attackObject', { objectId, method: 'break' });
  assert.equal(actor().hp, 22);
  assert.equal(fixture(objectId).environmentSpent, true);
  assert.equal(isWalkable(scene(), 6, 5), true);
  assert.equal(state.log.find(row => row.animation?.fixture === 'blast').areaResults[0].damage, 8);
  assert.throws(() => act(dm, 'rearmEnvironmentalAttack', { mapId, objectId }), /spent environmental attack/);
  edit(objectId, { durability });
  act(dm, 'rearmEnvironmentalAttack', { mapId, objectId });
  act(dm, 'releaseEnvironmentalAttack', { mapId, objectId, previewRevision: state.revision, confirm: true });
  assert.equal(actor().hp, 14);
  assert.equal(fixture(objectId).durability.hp, 0);
  assert.doesNotThrow(() => validatePortableState(portableState(state), TILE_TYPES, copyCheck));
});

test('an intact barrel can be released by a linked switch and a draft never damages the live scene', () => {
  const { state, dm, player, act, actor, mapId, fixture, edit, place } = setup();
  const barrel = place('barrel', 6, 5, { durability, environmentAttack: { ...blast, onBreak: false } });
  const lever = place('lever', 4, 5);
  const trigger = { event: 'use', reset: 'auto', effects: [{ targetId: barrel, action: 'release-hazard' }] };
  edit(lever, { trigger });
  const result = dryRunTrigger(state, dm, { mapId, objectId: lever, trigger });
  assert.equal(result.steps[0].accepted, true);
  assert.equal(actor().hp, 30);
  assert.equal(fixture(barrel).durability.hp, 6);
  act(player, 'interactObject', { objectId: lever });
  act(player, 'interactObject', { objectId: lever });
  assert.equal(actor().hp, 22);
  assert.equal(fixture(barrel).destroyed, true);
});

test('rope links are reciprocal, traverse level gaps and reject occupied or hidden landings', () => {
  const { state, mapId, dm, player, act, actor, fixture, scene, edit, place } = setup();
  const from = place('rope-anchor', 5, 5);
  const to = place('rope-anchor', 9, 5);
  act(dm, 'setTile', { mapId, x: 7, y: 5, tile: 'pit' });
  const request = { mapId, objectId: from, targetId: to };
  assert.throws(() => act(player, 'configureRope', request), { status: 403 });
  act(dm, 'configureRope', request);
  assert.equal(fixture(to).ropeLink.targetId, from);
  const published = () => viewFor(state, player).maps[0].objects.find(object => object.id === from);
  assert.equal(published().visibleRopeEnd, to);
  assert.equal(published().ropeLink, undefined);
  edit(to, { hidden: true });
  assert.equal(published().canTraverseRope, undefined);
  assert.throws(() => act(player, 'traverseRope', { objectId: from }), /unavailable/);
  edit(to, { hidden: false });
  act(dm, 'spawnActor', { mapId, name: 'Guard', kind: 'npc', x: 9, y: 5 });
  const guard = state.actors.at(-1);
  assert.throws(() => act(player, 'traverseRope', { objectId: from }), /blocked/);
  act(dm, 'updateActor', { actorId: guard.id, x: 9, y: 6 });
  const pose = createPose(actor());
  act(player, 'traverseRope', { objectId: from });
  assert.deepEqual([actor().x, actor().y, actor().lastMove.rope], [9, 5, 'cross']);
  updatePose(pose, actor(), 100, scene());
  advancePose(pose, 180);
  assert.equal(displayedPose(scene(), pose, { actor: actor() }).climb, true);
  act(player, 'traverseRope', { objectId: to });
  assert.equal(actor().x, 5);
  act(dm, 'deleteObject', { mapId, objectId: to });
  assert.equal(fixture(from).ropeLink, undefined);
});

test('raised rope routes use Athletics and can be waived by the DM', () => {
  const { state, mapId, dm, player, act, actor, place } = setup();
  const from = place('rope-anchor', 5, 5);
  act(dm, 'paintElevation', { mapId, tiles: [{ x: 6, y: 5 }], height: 2 });
  const to = place('rope-anchor', 6, 5);
  act(dm, 'configureRope', { mapId, objectId: from, targetId: to, dc: 40 });
  assert.throws(() => act(player, 'traverseRope', { objectId: from, override: true }), { status: 403 });
  act(player, 'traverseRope', { objectId: from });
  assert.equal(actor().x, 5);
  assert.equal(state.log.at(-1).dice.outcome, 'failure');
  act(dm, 'traverseRope', { actorId: actor().id, objectId: from, override: true });
  assert.equal(actor().x, 6);
  assert.equal(actor().lastMove.rope, 'climb');
  act(dm, 'traverseRope', { actorId: actor().id, objectId: to, override: true });
  assert.equal(actor().x, 5);
  assert.doesNotThrow(() => validatePortableState(portableState(state), TILE_TYPES, copyCheck));
});

test('rope movement charges the encounter budget after the opportunity reaction resolves', () => {
  const { state, mapId, dm, player, act, actor, place } = setup();
  const from = place('rope-anchor', 5, 5);
  const to = place('rope-anchor', 8, 5);
  act(dm, 'configureRope', { mapId, objectId: from, targetId: to });
  act(dm, 'spawnActor', { mapId, name: 'Guard', kind: 'enemy', monsterId: 'bandit', x: 5, y: 4 });
  const guard = state.actors.at(-1);
  actor().sheetOverrides = { initiative: 60 };
  act(dm, 'startCombat', { mapId, actorIds: [player.characterId, guard.id] });
  const available = viewFor(state, player).combat.movement;
  act(player, 'traverseRope', { objectId: from });
  const pending = viewFor(state, dm).combat.reaction;
  assert.equal(pending.kind, 'opportunity');
  assert.equal(actor().x, 5);
  assert.equal(viewFor(state, player).combat.movement, available);
  act(dm, 'resolveReaction', { mapId, reactionId: pending.id, choice: 'pass' });
  assert.equal(actor().x, 8);
  assert.equal(viewFor(state, player).combat.movement, available - 30);
});

test('rotation shows the visible position, fires only at activation and participates in switch sequences', () => {
  const { state, mapId, dm, player, act, fixture, edit, place } = setup();
  const dial = place('rotary-dial', 6, 5, { mechanism: { steps: 4, start: 0, activation: 1 } });
  const door = place('wood-door', 5, 6);
  const trap = place('pressure-plate', 7, 5, { armed: true });
  const lever = place('lever', 4, 5);
  const puzzle = place('lever', 4, 6);
  edit(dial, { trigger: { event: 'rotate', reset: 'manual', effects: [{ targetId: trap, action: 'disarm' }] } });
  edit(puzzle, { trigger: { event: 'sequence', reset: 'auto', effects: [{ targetId: door, action: 'open' }] },
    sequence: { order: [dial, lever] } });
  const rotate = direction => act(player, 'rotateMechanism', { objectId: dial, direction });
  rotate('left');
  assert.equal(fixture(dial).mechanism.position, 3);
  assert.equal(fixture(trap).armed, true);
  rotate('right');
  rotate('right');
  assert.equal(fixture(trap).armed, false);
  assert.equal(fixture(puzzle).switchPuzzle.progress, 1);
  act(player, 'interactObject', { objectId: lever });
  assert.equal(fixture(door).open, true);
  const shown = viewFor(state, player).maps[0].objects.find(object => object.id === dial);
  assert.equal(shown.mechanism, undefined);
  assert.equal(shown.mechanismPosition, 1);
  assert.equal(mechanismAngle(shown), Math.PI / 2);
  assert.throws(() => edit(dial, { mechanism: null }), /switch sequences/);
  act(dm, 'resetMechanism', { mapId, objectId: dial });
  assert.equal(fixture(dial).mechanism.position, 0);
  assert.equal(fixture(dial).triggerFired, false);
});
