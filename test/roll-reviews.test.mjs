import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const players = ['One', 'Two'].map(name => {
    const player = register(state, 'player', name).session;
    perform(state, player, { type: 'createCharacter', name, classId: 'fighter' });
    return player;
  });
  const actors = players.map(player => state.actors.find(actor => actor.id === player.characterId));
  actors.forEach(actor => { actor.heroicInspiration = true; delete actor.inspirationAwardPending; });
  const send = (selected = actors, extra = {}) => perform(state, dm, { type: 'requestRoll',
    actorIds: selected.map(actor => actor.id), kind: 'skill', skill: 'perception', dc: 10, privateDc: true,
    groupCheck: selected.length > 1, ...extra });
  return { state, dm, players, actors, send };
}

test('requested group checks await final Inspiration decisions and never expose a private DC', () => {
  const { state, dm, players, actors, send } = table();
  send();
  const [first, second] = state.rollRequests;
  const before = state.log.length;
  perform(state, players[0], { type: 'answerRollRequest', requestId: first.id, reviewInspiration: true });
  assert.equal(first.status, 'pending');
  assert.equal(first.result, undefined);
  assert.equal(state.log.length, before);
  const review = viewFor(state, players[0]).rollRequests[0].review;
  assert(Number.isInteger(review.total));
  assert.equal(review.choices.length, 1);
  assert.equal(viewFor(state, players[0]).rollRequests[0].dc, undefined);
  assert(!viewFor(state, players[1]).rollRequests.some(row => row.id === first.id));
  assert.throws(() => perform(state, players[0], { type: 'roll', notation: 'd20' }), { status: 409 });
  assert.throws(() => perform(state, players[0], { type: 'answerRollRequest', requestId: first.id }), { status: 409 });
  perform(state, players[1], { type: 'answerRollRequest', requestId: second.id });
  assert.equal(viewFor(state, dm).rollRequests[0].group.outcome, null);
  assert.throws(() => perform(state, dm, { type: 'shareGroupRoll', groupId: first.groupId }), { status: 409 });

  const saved = JSON.parse(JSON.stringify(state));
  const rejoined = register(saved, 'player', 'One').session;
  const again = viewFor(saved, rejoined).rollRequests[0].review;
  assert.deepEqual(again, review);
  const payload = { type: 'decideRequestedRoll', requestId: first.id, reviewId: review.id,
    decision: 'reroll', group: 0, index: 0, face: 100 };
  assert.throws(() => perform(state, players[1], payload), { status: 403 });
  assert.throws(() => perform(state, dm, payload), { status: 409 });
  perform(state, players[0], payload);
  assert.equal(first.status, 'resolved');
  assert.equal(first.review, undefined);
  assert.equal(actors[0].heroicInspiration, false);
  assert.equal(first.result.passed, first.result.total >= 10);
  assert(first.result.rolls[0] >= 1 && first.result.rolls[0] <= 20);
  assert.equal(viewFor(state, players[0]).rollRequests[0].result.passed, undefined);
  assert(viewFor(state, dm).rollRequests[0].group.outcome);
  assert.throws(() => perform(state, players[0], payload), { status: 409 });
});

test('blind reviews never expose dice faces, total or outcome; DM may keep but not spend', () => {
  const { state, dm, players, actors, send } = table();
  send([actors[0]], { kind: 'dice', notation: '2d6+3', secretResult: true, groupCheck: false });
  const request = state.rollRequests[0];
  perform(state, players[0], { type: 'answerRollRequest', requestId: request.id, reviewInspiration: true });
  const visible = viewFor(state, players[0]).rollRequests[0];
  assert.equal(visible.review.blind, true);
  assert.equal(visible.review.total, undefined);
  assert.equal(visible.result, undefined);
  assert.equal(visible.dc, undefined);
  assert.equal(visible.review.roll, undefined);
  assert(visible.review.choices.every(die => !Object.hasOwn(die, 'face')));
  assert.equal(viewFor(state, dm).rollRequests[0].review.roll.rolls.length, 2);
  const original = request.review.roll.total;
  perform(state, dm, { type: 'decideRequestedRoll', requestId: request.id, reviewId: visible.review.id, decision: 'keep' });
  assert.equal(actors[0].heroicInspiration, true);
  assert.equal(request.result.total, original);
  assert.equal(viewFor(state, players[0]).rollRequests[0].result, undefined);
  assert.equal(viewFor(state, players[0]).rollRequests[0].review, undefined);
  assert(!viewFor(state, players[0]).log.some(entry => entry.id === state.log.at(-1).id));
  perform(state, dm, { type: 'revealRequestedRoll', requestId: request.id });
  assert.equal(viewFor(state, players[0]).rollRequests[0].result.total, original);
  assert.equal(viewFor(state, players[1]).rollRequests.length, 0);
});

test('request cancellation discards review without spending Inspiration', () => {
  const { state, dm, players, actors, send } = table();
  send([actors[0]]);
  const request = state.rollRequests[0];
  perform(state, players[0], { type: 'answerRollRequest', requestId: request.id, reviewInspiration: true });
  const reviewId = request.review.id;
  perform(state, dm, { type: 'cancelRollRequest', requestId: request.id });
  assert.equal(request.review, undefined);
  assert.equal(request.status, 'cancelled');
  assert.equal(actors[0].heroicInspiration, true);
  assert.throws(() => perform(state, players[0], { type: 'decideRequestedRoll', requestId: request.id, reviewId, decision: 'keep' }), { status: 409 });
  perform(state, players[0], { type: 'roll', notation: 'd20' });
});

test('Hit Die is reserved before review and healing is applied exactly once after choice', () => {
  const { state, dm, players, actors } = table();
  const actor = actors[0];
  actor.hp = 1;
  actor.maxHp = 50;
  perform(state, dm, { type: 'grantShortRest', actorIds: [actor.id] });
  const restId = actor.shortRest.id;
  const payload = { type: 'spendShortRestDie', actorId: actor.id, restId, expectedSpent: 0, sides: 10, reviewInspiration: true };
  perform(state, players[0], payload);
  assert.equal(actor.hp, 1);
  assert.equal(actor.hitDiceUsed, 1);
  assert.equal(actor.shortRest.spent, 1);
  assert.equal(actor.shortRest.healed, 0);
  const review = viewFor(state, players[0]).shortRests[0].review;
  assert(review);
  assert.equal(viewFor(state, players[1]).shortRests[0].review, undefined);
  assert.throws(() => perform(state, players[0], payload), { status: 409 });
  assert.throws(() => perform(state, players[0], { type: 'finishShortRest', actorId: actor.id, restId, expectedSpent: 1 }), { status: 409 });
  const decision = { type: 'decideShortRestDie', actorId: actor.id, restId, expectedSpent: 1, reviewId: review.id, decision: 'reroll', group: 0, index: 0 };
  assert.throws(() => perform(state, players[1], decision), { status: 403 });
  perform(state, players[0], decision);
  assert(actor.hp > 1);
  assert.equal(actor.shortRest.healed, actor.hp - 1);
  assert.equal(actor.hitDiceUsed, 1);
  assert.equal(actor.heroicInspiration, false);
  assert.equal(actor.shortRest.pendingDie, undefined);
  assert.throws(() => perform(state, players[0], decision), { status: 409 });
  perform(state, players[0], { type: 'finishShortRest', actorId: actor.id, restId, expectedSpent: 1 });
  assert.equal(actor.shortRest.status, 'completed');
});

test('DM can keep reserved Hit Die or cancel rest without refunding a reserved die', () => {
  const { state, dm, players, actors } = table();
  const actor = actors[0];
  actor.level = 2;
  actor.classLevels = [{ classId: 'fighter', level: 2 }];
  actor.hp = 1;
  actor.maxHp = 50;
  perform(state, dm, { type: 'grantShortRest', actorIds: [actor.id] });
  const restId = actor.shortRest.id;
  const payload = { type: 'spendShortRestDie', actorId: actor.id, restId, expectedSpent: 0, sides: 10, reviewInspiration: true };
  perform(state, players[0], payload);
  const first = actor.shortRest.pendingDie;
  perform(state, dm, { type: 'decideShortRestDie', actorId: actor.id, restId, reviewId: first.id, decision: 'keep' });
  assert.equal(actor.hp, 1 + Math.max(1, first.roll.total));
  assert.equal(actor.heroicInspiration, true);
  const hp = actor.hp;
  perform(state, players[0], { ...payload, expectedSpent: 1 });
  perform(state, dm, { type: 'cancelShortRest', actorId: actor.id, restId });
  assert.equal(actor.shortRest.status, 'cancelled');
  assert.equal(actor.shortRest.pendingDie, undefined);
  assert.equal(actor.hitDiceUsed, 2);
  assert.equal(actor.hp, hp);
  assert.equal(actor.heroicInspiration, true);
});
