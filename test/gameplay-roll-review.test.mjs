import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const one = register(state, 'player', 'One').session;
  const two = register(state, 'player', 'Two').session;
  const action = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  action(dm, 'createMap', { name: 'Review arena', width: 12, height: 12 });
  const mapId = state.maps.at(-1).id;
  action(dm, 'activateMap', { mapId });
  action(one, 'createCharacter', { name: 'Mira', classId: 'wizard' });
  action(two, 'createCharacter', { name: 'Pip', classId: 'fighter' });
  const actor = seat => state.actors.find(candidate => candidate.id === seat.characterId);
  action(dm, 'updateActor', { actorId: one.characterId, x: 4, y: 4, maxHp: 60, hp: 30 });
  action(dm, 'updateActor', { actorId: two.characterId, x: 4, y: 5, maxHp: 60, hp: 60 });
  for (const seat of [one, two]) {
    actor(seat).heroicInspiration = true;
    delete actor(seat).inspirationAwardPending;
  }
  const enable = seat => action(seat, 'setGameplayReviewPreference', { enabled: true });
  const review = seat => viewFor(state, seat).gameplayReview;
  const decide = (seat, decision = 'keep', extra = {}) => {
    const current = review(seat);
    return action(seat, 'decideGameplayRoll', { transactionId: current.id, decisionId: current.decisionId, decision, ...extra });
  };
  return { state, dm, one, two, mapId, actor, action, enable, review, decide };
}

test('opted-in potion healing waits for the owner; keep or reroll applies one item and one heal', () => {
  const { state, dm, one, two, actor, action, enable, review, decide } = table();
  enable(one);
  const count = () => actor(one).inventory.filter(id => id === 'potion-of-healing').length;
  const original = count();
  action(one, 'useItem', { itemId: 'potion-of-healing' });
  assert.equal(actor(one).hp, 30);
  assert.equal(count(), original);
  const pending = review(one);
  assert.equal(pending.label, 'Healing');
  assert.equal(pending.choices.length, 2);
  assert.deepEqual(review(two), { waiting: true });
  assert.equal(review(dm).director, true);
  assert.throws(() => action(two, 'decideGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId, decision: 'keep' }), { status: 403 });
  assert.throws(() => decide(dm, 'reroll', { group: 0, index: 0 }), { status: 409 });
  const saved = JSON.parse(JSON.stringify(state));
  const reconnect = register(saved, 'player', 'One').session;
  assert.deepEqual(viewFor(saved, reconnect).gameplayReview, pending);
  const old = pending.choices[0].face;
  decide(one, 'reroll', { group: 0, index: 0 });
  assert.equal(count(), original - 1);
  assert.equal(actor(one).heroicInspiration, false);
  assert.equal(review(one), null);
  const healed = actor(one).hp - 30;
  assert(healed >= pending.total - old + 1 && healed <= pending.total - old + 4);
  assert.throws(() => action(one, 'decideGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId, decision: 'keep' }), { status: 409 });
  assert.equal(count(), original - 1);
});

test('initiative waits for each opted-in participant; DM can keep absent player roll', () => {
  const { state, dm, one, two, mapId, actor, action, enable, review, decide } = table();
  enable(one); enable(two);
  action(dm, 'startCombat', { mapId, actorIds: [one.characterId, two.characterId] });
  assert.equal(viewFor(state, dm).combat, null);
  const a = review(one);
  assert.equal(a.label, 'Initiative');
  assert.deepEqual(review(two), { waiting: true });
  assert.throws(() => action(two, 'move', { x: 3, y: 5 }), { status: 409 });
  action(two, 'chat', { text: 'Ready.' });
  decide(dm);
  const b = review(two);
  assert.equal(b.label, 'Initiative');
  assert.equal(viewFor(state, dm).combat, null);
  decide(two);
  const combat = viewFor(state, dm).combat;
  assert(combat);
  assert.equal(combat.order.find(row => row.id === one.characterId).initiative, a.total);
  assert.equal(combat.order.find(row => row.id === two.characterId).initiative, b.total);
  assert.equal(actor(one).heroicInspiration, true);
  assert.equal(actor(two).heroicInspiration, true);
  assert.equal(review(one), null);
  assert(state.log.some(entry => entry.text.includes('Ready.')));
});

test('attack check and damage are staged; final weapon action damages target once', () => {
  const { state, dm, one, two, actor, action, enable, review, decide } = table();
  action(dm, 'updateActor', { actorId: two.characterId, ac: 0 });
  enable(one);
  action(one, 'attack', { targetId: two.characterId, confirmNonHostile: true });
  const check = review(one);
  assert.equal(check.label, 'Attack');
  assert.equal(actor(two).hp, 60);
  decide(one);
  if (review(one)) {
    const damage = review(one);
    assert(damage.label.startsWith('Damage'));
    assert.equal(actor(two).hp, 60);
    decide(one, 'reroll', { group: 0, index: 0 });
    assert.equal(actor(one).heroicInspiration, false);
  }
  assert.equal(review(one), null);
  const strikes = state.log.filter(entry => entry.animation?.actorId === one.characterId && entry.animation?.targetId === two.characterId);
  assert.equal(strikes.length, 1);
  assert(actor(two).hp <= 60);
});

test('Magic Missile uses one slot and commits damage only after the damage die decision', () => {
  const { state, dm, one, two, actor, action, enable, review, decide } = table();
  actor(one).spellIds = ['magic-missile'];
  actor(one).slots = { 1: 2 };
  actor(one).maxSlots = { 1: 2 };
  enable(one);
  action(one, 'cast', { spellId: 'magic-missile', targetId: two.characterId, confirmNonHostile: true });
  const pending = review(one);
  assert(pending.label.includes('Damage'));
  assert.equal(actor(one).slots[1], 2);
  assert.equal(actor(two).hp, 60);
  const expected = pending.total * 3;
  decide(one);
  assert.equal(actor(one).slots[1], 1);
  assert.equal(actor(two).hp, 60 - expected);
  assert.equal(review(one), null);
  assert.equal(state.log.filter(entry => entry.animation?.spellId === 'magic-missile').length, 1);
});

test('search can be cancelled without spending Inspiration and stale context cannot be committed', () => {
  const { state, dm, one, actor, action, enable, review, decide } = table();
  enable(one);
  const before = state.log.length;
  action(one, 'searchObjects');
  assert.equal(review(one).label, 'Perception');
  assert.equal(state.log.length, before);
  state.maps.find(map => map.id === state.mapId).lighting = 'night';
  assert.throws(() => decide(one), { status: 409 });
  const pending = review(dm);
  action(dm, 'cancelGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId });
  assert.equal(state.log.length, before);
  assert.equal(actor(one).heroicInspiration, true);
  assert.equal(review(one), null);
});

test('death save waits before updating success/failure counters', () => {
  const { state, dm, one, two, mapId, actor, action, enable, review, decide } = table();
  actor(one).sheetOverrides = { initiative: 100 };
  action(dm, 'startCombat', { mapId, actorIds: [one.characterId, two.characterId] });
  action(dm, 'updateActor', { actorId: one.characterId, hp: 0 });
  enable(one);
  const previous = structuredClone(actor(one).deathSaves);
  action(one, 'deathSave');
  const pending = review(one);
  assert.equal(pending.label, 'Death save');
  assert.deepEqual(actor(one).deathSaves, previous);
  decide(one);
  if (pending.choices[0].face === 20) assert.equal(actor(one).hp, 1);
  else if (pending.total >= 10) assert.equal(actor(one).deathSaves.successes, previous.successes + 1);
  else assert.equal(actor(one).deathSaves.failures, previous.failures + (pending.choices[0].face === 1 ? 2 : 1));
  assert.equal(review(one), null);
  assert.equal(state.log.filter(entry => entry.text.includes('death save') || entry.text.includes('natural 20')).length, 1);
});
