import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dryRunTrigger, newCampaign, perform, previewEnvironmentalAttack, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { createCombatTimeline } from '../public/world-combat.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { drawEnvironmentalImpact, propMesh } from '../public/world-props.mjs';

function workshop() {
  const map = createMap({ id: 'workshop', name: 'Workshop', width: 14, height: 14 });
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Scout').session;
  const other = register(state, 'player', 'Watcher').session;
  const act = (session, type, fields = {}) => perform(state, session, { type, ...fields });
  const actor = seat => state.actors.find(entry => entry.id === seat.characterId);
  for (const seat of [player, other]) act(seat, 'createCharacter', { name: seat.name, classId: 'fighter' });
  act(dm, 'updateActor', { actorId: player.characterId, x: 5, y: 5, maxHp: 30, hp: 30 });
  act(dm, 'updateActor', { actorId: other.characterId, x: 8, y: 5, maxHp: 30, hp: 30 });
  const scene = () => state.maps[0];
  function prop(objectType, x, y, fields = {}) {
    act(dm, 'placeObject', { mapId: map.id, objectType, x, y });
    const id = scene().objects.at(-1).id;
    act(dm, 'updateObject', { mapId: map.id, objectId: id, ...fields });
    return id;
  }
  const config = { name: 'Falling chandelier', radius: 10, dice: '8', damageType: 'bludgeoning', save: null };
  return { state, mapId: map.id, dm, player, other, act, actor, scene, config, prop };
}

test('the DM previews and releases exactly the grounded creatures in the impact area', () => {
  const { state, mapId, dm, player, other, act, actor, scene, config, prop } = workshop();
  const objectId = prop('chandelier', 6, 5, { environmentAttack: config });
  act(dm, 'setTile', { mapId, x: 7, y: 5, tile: 'wall' });
  const fields = { mapId, objectId };
  assert.throws(() => act(dm, 'updateObject', { ...fields, environmentAttack: { ...config, dice: 'invalid' } }), { status: 400 });
  assert.throws(() => act(dm, 'updateObject', { ...fields, environmentAttack: { ...config, radius: 25 } }), { status: 400 });
  const before = structuredClone(state);
  assert.throws(() => previewEnvironmentalAttack(state, player, fields), { status: 403 });
  assert.throws(() => previewEnvironmentalAttack(state, { ...dm, previewActorId: player.characterId }, fields), { status: 403 });
  const preview = previewEnvironmentalAttack(state, dm, fields);
  assert.deepEqual(state, before);
  assert(preview.cells.some(point => point.x === 5 && point.y === 5));
  assert(!preview.cells.some(point => point.x === 8 && point.y === 5));
  assert.deepEqual(preview.targets.map(row => row.id), [player.characterId]);
  assert.throws(() => act(player, 'releaseEnvironmentalAttack', { ...fields, previewRevision: preview.revision, confirm: true }), { status: 403 });
  assert.throws(() => act(dm, 'releaseEnvironmentalAttack', { ...fields, previewRevision: preview.revision + 1, confirm: true }), /review/i);
  act(dm, 'releaseEnvironmentalAttack', { ...fields, previewRevision: preview.revision, confirm: true });
  assert.equal(actor(player).hp, 22);
  assert.equal(actor(other).hp, 30);
  assert.equal(scene().objects.find(object => object.id === objectId).environmentSpent, true);
  assert.equal(previewEnvironmentalAttack(state, dm, fields).available, false);
  assert.throws(() => act(dm, 'releaseEnvironmentalAttack', { ...fields, previewRevision: preview.revision, confirm: true }), /spent/);
  const projection = viewFor(state, player).maps[0].objects.find(object => object.id === objectId);
  assert.equal(projection.environmentSpent, true);
  assert.equal(projection.environmentAttack, undefined);
  act(dm, 'rearmEnvironmentalAttack', fields);
  assert.equal(previewEnvironmentalAttack(state, dm, fields).available, true);
  const imported = portableState(state);
  assert.doesNotThrow(() => validatePortableState(imported, TILE_TYPES, (ok, message) => { if (!ok) throw new Error(message); }));
});

test('delayed lever attacks dry-run on a copy and do not disclose hidden sources', () => {
  const { state, mapId, dm, player, other, act, actor, scene, config, prop } = workshop();
  const objectId = prop('chandelier', 5, 5, { hidden: true, environmentAttack: { ...config, name: 'Secret release' } });
  const lever = prop('lever', 4, 5);
  const trigger = { event: 'use', reset: 'auto', effects: [{ targetId: objectId, action: 'release-hazard', delay: 1 }] };
  const draft = { mapId, objectId: lever, trigger };
  const before = structuredClone(state);
  const testResult = dryRunTrigger(state, dm, draft);
  assert.equal(testResult.steps[0].accepted, true);
  assert.deepEqual(state, before);
  act(dm, 'updateObject', draft);
  act(player, 'interactObject', { objectId: lever });
  assert.equal(actor(player).hp, 30);
  act(dm, 'advanceTriggers', { mapId });
  assert.equal(actor(player).hp, 22);
  assert.equal(actor(other).hp, 30);
  assert.equal(scene().objects.find(object => object.id === objectId).environmentSpent, true);
  const resultId = state.log.findLast(row => row.animation?.kind === 'environment').id;
  assert.deepEqual(viewFor(state, player).log.find(row => row.id === resultId), {
    id: resultId, kind: 'combat', text: 'An environmental attack reaches you. 8 damage.',
  });
  assert.equal(viewFor(state, other).log.some(row => row.id === resultId), false);
});

test('saving throw review commits a configured impact once and respects resistance', () => {
  const { state, mapId, dm, player, act, actor, scene, config, prop } = workshop();
  const objectId = prop('chandelier', 6, 5, { environmentAttack: {
    ...config, save: { ability: 'dex', dc: 40, success: 'half' },
  } });
  const scout = actor(player);
  scout.heroicInspiration = true;
  scout.resistances = ['bludgeoning'];
  act(player, 'setGameplayReviewPreference', { enabled: true });
  const preview = previewEnvironmentalAttack(state, dm, { mapId, objectId });
  act(dm, 'releaseEnvironmentalAttack', { mapId, objectId, previewRevision: preview.revision, confirm: true });
  const pending = viewFor(state, player).gameplayReview;
  assert(pending?.id);
  assert.equal(actor(player).hp, 30);
  assert.equal(scene().objects.find(object => object.id === objectId).environmentSpent, undefined);
  act(player, 'decideGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId, decision: 'keep' });
  assert.equal(actor(player).hp, 26);
  assert.equal(scene().objects.find(object => object.id === objectId).environmentSpent, true);
  assert.equal(state.log.filter(row => row.animation?.kind === 'environment').length, 1);
});

test('the chandelier has distinct hung and fallen geometry and produces an impact animation', () => {
  const hung = new Mesh(), fallen = new Mesh();
  const prop = { x: 4, y: 4, type: 'chandelier' };
  propMesh(hung, prop);
  propMesh(fallen, { ...prop, environmentSpent: true });
  assert(hung.values.length > fallen.values.length);
  const timeline = createCombatTimeline();
  const event = { id: 'impact', mapId: 'room', kind: 'environment', from: prop, to: prop,
    cells: [prop], fixture: 'chandelier', damageType: 'bludgeoning', targets: [] };
  timeline.update([event], 'room', 100, false);
  const fall = timeline.frame(100, new Map()).frames[0];
  const impact = timeline.frame(520, new Map()).frames[0];
  const fallMesh = new Mesh(), impactMesh = new Mesh();
  drawEnvironmentalImpact(fallMesh, fall, 0, false);
  drawEnvironmentalImpact(impactMesh, impact, 0, false);
  assert(fallMesh.values.length && impactMesh.values.length);
  assert.notDeepEqual(fallMesh.values, impactMesh.values);
});
