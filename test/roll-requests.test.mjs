import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'One').session;
  const other = register(state, 'player', 'Two').session;
  perform(state, player, { type: 'createCharacter', name: 'Mira', classId: 'wizard' });
  perform(state, other, { type: 'createCharacter', name: 'Pip', classId: 'fighter' });
  const send = (actorIds, spec = {}) => perform(state, dm, { type: 'requestRoll', actorIds,
    kind: 'skill', skill: 'perception', advantage: 'advantage', dc: 17, privateDc: true, ...spec });
  return { state, dm, player, other, send };
}

test('requested rolls are targeted, server-authoritative and keep private DCs and outcomes out of player views', () => {
  const { state, dm, player, other, send } = table();
  send([player.characterId, other.characterId, player.characterId]);
  const [first, second] = viewFor(state, dm).rollRequests;
  assert.equal(state.rollRequests.length, 2);
  assert.equal(first.dc, 17);
  assert.equal(first.advantage, 'advantage');
  const mine = viewFor(state, player).rollRequests;
  assert.deepEqual(mine.map(request => request.id), [first.id]);
  assert.equal(mine[0].dc, undefined);
  assert.equal(mine[0].accountId, undefined);
  assert.deepEqual(viewFor(state, other).rollRequests.map(request => request.id), [second.id]);
  assert.throws(() => perform(state, other, { type: 'answerRollRequest', requestId: first.id }), { status: 403 });
  const entries = state.log.length;
  perform(state, player, { type: 'answerRollRequest', requestId: first.id, notation: '1000d20', dc: 1, advantage: 'disadvantage' });
  const resolved = viewFor(state, dm).rollRequests[0];
  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.result.rolls.length, 2);
  assert.equal(resolved.result.passed, resolved.result.total >= 17);
  const visible = viewFor(state, player).rollRequests[0];
  assert.equal(visible.result.total, resolved.result.total);
  assert.equal(visible.result.passed, undefined);
  assert.equal(visible.dc, undefined);
  const event = viewFor(state, player).log.at(-1);
  assert.equal(event.dice.outcome, undefined);
  assert.equal(event.dice.summary, undefined);
  assert.doesNotMatch(event.text, /DC 17|Success|Failure/);
  assert(!viewFor(state, other).log.some(entry => entry.id === event.id));
  assert.equal(state.log.length, entries + 1);
  assert.throws(() => perform(state, player, { type: 'answerRollRequest', requestId: first.id }), { status: 409 });
  assert.equal(state.log.length, entries + 1);
});

test('pending requests survive save/reload and account reconnection, and only the DM can cancel', () => {
  const { state, dm, player, other, send } = table();
  send([player.characterId], { kind: 'save', ability: 'wis', advantage: 'normal' });
  const id = state.rollRequests[0].id;
  const restored = JSON.parse(JSON.stringify(state));
  const reconnect = register(restored, 'player', 'One').session;
  assert.equal(reconnect.id, player.id);
  assert.equal(viewFor(restored, reconnect).rollRequests[0].id, id);
  assert.throws(() => perform(restored, reconnect, { type: 'cancelRollRequest', requestId: id }), { status: 403 });
  const dmAgain = register(restored, 'dm', 'Guide').session;
  perform(restored, dmAgain, { type: 'cancelRollRequest', requestId: id });
  assert.equal(viewFor(restored, reconnect).rollRequests[0].status, 'cancelled');
  assert.throws(() => perform(restored, reconnect, { type: 'answerRollRequest', requestId: id }), { status: 409 });
  assert.equal(viewFor(restored, restored.playerAccounts[other.id]).rollRequests.length, 0);
});

test('public DC, custom dice, validation and multi-recipient atomicity', () => {
  const { state, dm, player, other, send } = table();
  assert.throws(() => perform(state, player, { type: 'requestRoll', actorIds: [other.characterId], kind: 'ability', ability: 'str' }), { status: 403 });
  assert.throws(() => send([player.characterId, 'missing']), { status: 409 });
  assert.throws(() => send([player.characterId], { dc: 99 }), /Difficulty Class/);
  assert.throws(() => send([player.characterId], { kind: 'dice', notation: '2d6', advantage: 'advantage' }), /normal rolls/);
  assert.throws(() => send([player.characterId], { kind: 'dice', notation: 'not dice', advantage: 'normal' }));
  assert.throws(() => send([player.characterId], { kind: 'skill', skill: 'made-up' }), /valid ability or skill/);
  assert.equal(state.rollRequests?.length ?? 0, 0);
  send([player.characterId], { kind: 'dice', notation: '1d2 + 4', advantage: 'normal', dc: 5, privateDc: false });
  const request = viewFor(state, player).rollRequests[0];
  assert.equal(request.dc, 5);
  perform(state, player, { type: 'answerRollRequest', requestId: request.id });
  const result = viewFor(state, player).rollRequests[0].result;
  assert([5, 6].includes(result.total));
  assert.equal(result.passed, true);
  assert.equal(viewFor(state, player).log.at(-1).dice.outcome, 'success');
});

test('older saves without rollRequests and temporarily absent characters are safe', () => {
  const { state, dm, player, send } = table();
  delete state.rollRequests;
  assert.deepEqual(viewFor(state, player).rollRequests, []);
  send([player.characterId], { kind: 'ability', ability: 'dex', advantage: 'disadvantage', dc: null });
  const request = state.rollRequests[0];
  const actor = state.actors.find(candidate => candidate.id === player.characterId);
  state.actors = state.actors.filter(candidate => candidate.id !== actor.id);
  state.outOfPlay.push(actor);
  assert.equal(viewFor(state, dm).rollRequests[0].available, false);
  assert.equal(viewFor(state, player).rollRequests[0].available, false);
  assert.throws(() => perform(state, player, { type: 'answerRollRequest', requestId: request.id }), { status: 409 });
  state.outOfPlay = state.outOfPlay.filter(candidate => candidate.id !== actor.id);
  state.actors.push(actor);
  perform(state, player, { type: 'answerRollRequest', requestId: request.id });
  assert.equal(viewFor(state, player).rollRequests[0].status, 'resolved');
});
