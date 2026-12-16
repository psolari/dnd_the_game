import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCustomSpell } from '../public/custom-spells.mjs';
import { newCampaign, perform, previewSelectedSpell, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { withGameplayDice } from '../src/gameplay-dice.mjs';

const ray = {
  id: 'custom-spell-00000000000000000000000000000007', name: 'Echo Ray',
  level: 1, school: 'evocation', type: 'save', target: 'enemy', targetCount: 2,
  range: 30, castingTime: '1 Action', components: ['V', 'S'], concentration: false,
  animation: 'lightning', description: 'Private details about the spell.',
  save: 'dex', fixedDc: 16, saveSuccess: 'half', diceCount: 1, die: 6, modifier: 4, upcastDice: 1, damageType: 'force',
};
function table(definition = ray) {
  const map = createMap({ id: 'yard', name: 'Yard', width: 18, height: 14 });
  const annex = createMap({ id: 'annex', name: 'Annex', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, annex], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'DM').session;
  const mage = register(state, 'player', 'Mage').session;
  const left = register(state, 'player', 'Left').session;
  const right = register(state, 'player', 'Right').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const actor = seat => state.actors.find(a => a.id === seat.characterId);
  act(mage, 'createCharacter', {
    name: 'Ash', classId: 'wizard', buildSheet: true, customSpellDefinitions: [definition], spellIds: [ray.id],
    knownSpellIds: [ray.id], maxSlots: { 1: 3, 2: 2 }, maxHp: 80,
  });
  for (const [seat, name, x, y] of [[mage, 'Ash', 4, 5], [left, 'Elm', 6, 5], [right, 'Ivy', 6, 7]]) {
    if (seat !== mage) act(seat, 'createCharacter', { name, classId: 'wizard' });
    Object.assign(actor(seat), { x, y, hp: 80, maxHp: 80, heroicInspiration: false });
  }
  actor(mage).sheetOverrides = { initiative: 60 };
  const targetIds = [left.characterId, right.characterId];
  const cast = (fields = {}, seat = mage) => act(seat, 'cast', {
    spellId: ray.id, targetIds, confirmNonHostile: true, previewRevision: state.revision, ...fields,
  });
  const preview = (fields = {}, seat = mage) => previewSelectedSpell(state, seat, { spellId: ray.id, ...fields });
  const log = seat => viewFor(state, seat).log.filter(row => row.animation?.spellId === ray.id);
  const combat = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ...targetIds] });
  return { state, map, annex, dm, mage, left, right, actor, cast, preview, log, combat, act, targetIds };
}

test('target counts are bounded and old single-target definitions stay compatible', () => {
  assert.equal(normalizeCustomSpell(ray).targetCount, 2);
  assert.equal(normalizeCustomSpell({ ...ray, targetCount: undefined }).targetCount, undefined);
  for (const targetCount of [0, 9, '2', 2.5]) assert.throws(() => normalizeCustomSpell({ ...ray, targetCount }), /targets/);
  assert.throws(() => normalizeCustomSpell({ ...ray, target: 'self' }), /individual creatures/);
  assert.throws(() => normalizeCustomSpell({ ...ray, target: 'area', area: { type: 'cone', size: 15 } }), /individual creatures/);
});

test('previews show authorized eligibility and Dexterity cover; each target saves and takes damage separately', () => {
  const { state, dm, mage, left, right, actor, act, cast, preview, log, targetIds } = table();
  actor(left).saveBonuses = { dex: 50 };
  actor(right).saveBonuses = { dex: -50 };
  actor(right).resistances = ['force'];
  act(dm, 'updateActor', { actorId: left.characterId, coverOverride: 'half' });
  const shape = preview();
  assert.deepEqual(shape.targets.find(x => x.id === left.characterId), {
    id: left.characterId, name: 'Elm', feet: 10, cover: 'half', issue: undefined, warn: true,
  });
  assert.equal(shape.targets.find(x => x.id === mage.characterId).issue, 'Choose another creature.');
  assert.throws(() => preview({}, left), { status: 404 });
  for (const fields of [
    { targetIds: [] }, { targetIds: [left.characterId, left.characterId] }, { targetIds: [...targetIds, mage.characterId] },
    { targetIds: undefined, targetId: left.characterId }, { previewRevision: -1 }, { confirmNonHostile: false },
  ]) assert.throws(() => cast(fields));
  assert.equal(actor(mage).slots[2], 2);
  assert.equal(actor(left).hp, 80);
  assert.deepEqual(log(dm), []);
  cast({ slotLevel: 2 });
  assert.equal(actor(mage).slots[2], 1);
  const events = log(mage);
  assert.deepEqual(events.map(event => event.animation.targetId), targetIds);
  assert.deepEqual(events.map(event => event.dice.outcome), ['success', 'failure']);
  assert.match(events[0].dice.summary, /Half cover/);
  for (const [index, seat] of [left, right].entries()) {
    const damage = events[index].dice.groups.find(group => group.label === 'Damage · force');
    assert.equal(damage.faces.length, 2);
    assert.equal(80 - actor(seat).hp, Math.floor((damage.faces[0] + damage.faces[1] + 4) / 2));
    assert(!JSON.stringify(log(seat)).includes(ray.description));
  }
  assert.deepEqual(log(left), log(right));
  assert.equal(validatePortableState(portableState(state), TILE_TYPES, assert.ok).actors.find(a => a.id === mage.characterId).customSpellDefinitions[0].targetCount, 2);
});

test('one unavailable target rejects the whole cast and previews omit concealed creatures', () => {
  const { map, dm, mage, left, right, actor, act, cast, preview, log } = table();
  act(dm, 'spawnActor', { mapId: map.id, kind: 'enemy', x: 7, y: 5, hidden: true, name: 'Secret figure' });
  assert(!preview().targets.some(target => target.name === 'Secret figure'));
  assert(preview({ actorId: mage.characterId }, dm).targets.some(target => target.name === 'Secret figure'));
  act(dm, 'updateActor', { actorId: right.characterId, x: 15, y: 9 });
  assert.equal(preview().targets.find(target => target.id === right.characterId).issue, 'Out of range');
  assert.throws(() => cast(), /out of range/);
  assert.equal(actor(left).hp, 80);
  assert.equal(actor(mage).slots[1], 3);
  assert.equal(log(dm).length, 0);
});

test('a healing spell accepts two allies, can use a bonus action and pays Pact Magic once', () => {
  const { mage, left, right, dm, map, actor, act, combat, cast, log, state } = table({
    ...ray, type: 'heal', target: 'ally', castingTime: '1 Bonus Action', animation: 'heal', addModifier: true,
  });
  actor(left).hp = actor(right).hp = 20;
  act(dm, 'editCharacter', { actorId: mage.characterId, sheet: { pactMagic: { level: 2, max: 2, current: 2 } } });
  combat();
  cast({ slotLevel: 'pact', confirmNonHostile: false });
  assert.equal(actor(mage).pactMagic.current, 1);
  assert.equal(actor(mage).slots[2], 2);
  assert.equal(viewFor(state, mage).combat.bonus, false);
  assert.equal(viewFor(state, mage).combat.action, true);
  assert(actor(left).hp > 20 && actor(right).hp > 20);
  assert.equal(log(mage).length, 2);
});

function fixedAttacks(execute) {
  return withGameplayDice((actor, label, signature, generate) => {
    if (label !== 'Attack') return generate();
    const [, modifier] = signature;
    return { total: 12 + modifier, rolls: [12], natural: 12, modifier,
      diceGroups: [{ sides: 20, faces: [12], kept: 0, modifier, label }] };
  }, Date.now(), execute);
}

test('each hit may trigger Shield, with one slot and all effects held until both decisions finish', () => {
  const { state, dm, mage, left, right, actor, act, cast, log, combat } = table({ ...ray, type: 'attack', attackMode: 'melee' });
  for (const seat of [left, right]) act(seat, 'editCharacter', { sheet: { spellIds: ['shield'], overrides: { ac: 15 } } });
  combat();
  fixedAttacks(() => cast());
  const first = viewFor(state, left).combat.reaction;
  assert.equal(first.kind, 'shield');
  assert.equal(first.responderId, left.characterId);
  assert.equal(viewFor(state, right).combat.reaction.canChoose, false);
  assert.equal(actor(mage).slots[1], 2);
  assert.deepEqual(log(dm), []);
  act(left, 'resolveReaction', { reactionId: first.id, choice: 'use' });
  const second = viewFor(state, right).combat.reaction;
  assert.equal(second.responderId, right.characterId);
  assert.deepEqual(log(dm), []);
  act(right, 'resolveReaction', { reactionId: second.id, choice: 'pass' });
  assert.equal(actor(left).hp, 80);
  assert(actor(right).hp < 80);
  assert.equal(actor(mage).slots[1], 2);
  assert.deepEqual(log(dm).map(row => row.dice.attack.hit), [false, true]);
});

test('Counterspell cancels all recipients and returns one slot before any results commit', () => {
  const { state, mage, left, right, actor, act, cast, log, combat } = table();
  actor(mage).saveBonuses = { con: -50 };
  act(left, 'editCharacter', { sheet: { spellIds: ['counterspell'], maxSlots: { 3: 1 }, slots: { 3: 1 } } });
  combat();
  cast();
  const reaction = viewFor(state, left).combat.reaction;
  assert.equal(reaction.kind, 'counterspell');
  act(left, 'resolveReaction', { reactionId: reaction.id, choice: 'use' });
  assert.equal(actor(mage).slots[1], 3);
  assert.equal(actor(left).hp, 80);
  assert.equal(actor(right).hp, 80);
  assert.equal(log(mage).length, 0);
});

test('Ready can release a multi-target spell on another turn and the spent slot is preserved', () => {
  const { state, mage, left, right, actor, act, log, preview, combat, targetIds } = table({ ...ray, type: 'damage', concentration: true });
  combat();
  act(mage, 'readyAction', { kind: 'spell', spellId: ray.id, slotLevel: 2, trigger: 'The signal is given' });
  const ready = viewFor(state, mage).combat.readyActions[mage.characterId];
  assert.equal(actor(mage).slots[2], 1);
  act(mage, 'endTurn');
  const plan = preview({ readyId: ready.id });
  assert(plan.targets.some(target => target.id === left.characterId));
  assert.throws(() => act(mage, 'resolveReady', { readyId: ready.id, choice: 'use', confirmTrigger: true, targetId: left.characterId, previewRevision: plan.revision }), /distinct creatures/);
  act(mage, 'resolveReady', { readyId: ready.id, choice: 'use', confirmTrigger: true,
    targetIds, confirmNonHostile: true, previewRevision: plan.revision });
  assert.equal(actor(mage).slots[2], 1);
  assert.equal(actor(mage).concentration, ray.name);
  assert(actor(left).hp < 80 && actor(right).hp < 80);
  assert.equal(log(mage).length, 2);
});

test('hidden target events are withheld even if a later view can see the target', () => {
  const { state, map, annex, dm, mage, left, actor, act, cast, log } = table({ ...ray, type: 'damage' });
  act(dm, 'spawnActor', { mapId: map.id, kind: 'enemy', x: 7, y: 6, name: 'Hidden Wolf', hidden: true });
  const hidden = state.actors.at(-1);
  cast({ actorId: mage.characterId, targetIds: [left.characterId, hidden.id] }, dm);
  assert.equal(log(dm).length, 2);
  assert.equal(log(mage).length, 1);
  assert(!JSON.stringify(viewFor(state, left).log).includes('Hidden Wolf'));
  act(dm, 'updateActor', { actorId: hidden.id, hidden: false });
  assert.equal(log(left).length, 1);
  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [left.characterId] });
  assert.equal(log(left).length, 0);
});

test('a dice review on the second recipient keeps the first recipient and slot in the same transaction', () => {
  const { state, mage, dm, left, right, actor, act, cast, log } = table();
  Object.assign(actor(right), { heroicInspiration: true, reviewGameplayDice: true });
  cast();
  let pending = viewFor(state, right).gameplayReview;
  assert(pending.decisionId);
  assert.equal(actor(left).hp, 80);
  assert.equal(actor(right).hp, 80);
  assert.equal(actor(mage).slots[1], 3);
  assert.deepEqual(log(dm), []);
  act(dm, 'cancelGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId });
  assert.deepEqual(log(dm), []);
  cast();
  pending = viewFor(state, right).gameplayReview;
  state.revision++;
  act(right, 'decideGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId, decision: 'keep' });
  assert.equal(actor(mage).slots[1], 2);
  assert.equal(log(dm).length, 2);
  assert(actor(left).hp < 80 && actor(right).hp < 80);
});
