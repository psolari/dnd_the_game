import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { groupSummary, pruneRollRequests } from '../src/group-checks.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const players = ['One', 'Two', 'Three'].map(name => {
    const player = register(state, 'player', name).session;
    perform(state, player, { type: 'createCharacter', name, classId: 'fighter' });
    return player;
  });
  const send = (selected = players.slice(0, 2), options = {}) => {
    perform(state, dm, { type: 'requestRoll', actorIds: selected.map(player => player.characterId),
      kind: 'skill', skill: 'perception', dc: 10, groupCheck: true, ...options });
    return state.rollGroups.at(-1).id;
  };
  return { state, dm, players, send };
}

test('group checks use half rounded up, not an average, and require all rolls', () => {
  const group = { id: 'g', groupCheck: true };
  const member = passed => ({ status: 'resolved', result: { passed } });
  assert.equal(groupSummary(group, [member(true), member(false)]).outcome, 'success');
  assert.equal(groupSummary(group, [member(true), member(false), member(false)]).outcome, 'failure');
  assert.equal(groupSummary(group, [member(true), member(true), member(false)]).outcome, 'success');
  assert.equal(groupSummary(group, [member(true), { status: 'pending' }]).outcome, null);
  assert.equal(groupSummary(group, [member(true), { status: 'cancelled' }]).outcome, null);
});

test('a group tracks individual answers, hides membership and outcome until DM shares, and persists', () => {
  const { state, dm, players, send } = table();
  const id = send(players.slice(0, 2), { secretResult: true, privateDc: true });
  const group = () => viewFor(state, dm).rollRequests.find(request => request.groupId === id).group;
  assert.equal(group().pending, 2);
  assert.throws(() => perform(state, dm, { type: 'shareGroupRoll', groupId: id }), { status: 409 });
  for (const player of players.slice(0, 2)) {
    const request = viewFor(state, player).rollRequests[0];
    assert.equal(request.groupRequest, true);
    assert.equal(request.group, undefined);
    assert.equal(request.groupId, undefined);
    perform(state, player, { type: 'answerRollRequest', requestId: request.id });
  }
  assert.equal(group().resolved, 2);
  assert.equal(group().outcome, group().passed >= 1 ? 'success' : 'failure');
  const before = viewFor(state, players[0]).rollRequests[0];
  assert.equal(before.result, undefined);
  assert.equal(before.groupOutcome, undefined);
  assert.throws(() => perform(state, players[0], { type: 'shareGroupRoll', groupId: id }), { status: 403 });
  perform(state, dm, { type: 'adjudicateGroupRoll', groupId: id, outcome: 'success' });
  perform(state, dm, { type: 'shareGroupRoll', groupId: id });
  for (const player of players.slice(0, 2)) {
    const request = viewFor(state, player).rollRequests[0];
    assert.equal(request.groupOutcome, 'success');
    assert.equal(request.result, undefined);
    assert.equal(request.dc, undefined);
    assert.equal(request.group, undefined);
  }
  assert.equal(viewFor(state, players[2]).rollRequests.length, 0);
  const restored = JSON.parse(JSON.stringify(state));
  const reconnect = register(restored, 'player', 'One').session;
  assert.equal(viewFor(restored, reconnect).rollRequests[0].groupOutcome, 'success');
  assert.throws(() => perform(state, dm, { type: 'shareGroupRoll', groupId: id }), { status: 409 });
});

test('cancelled and non-automatic batches need DM adjudication; invalid groups are rejected', () => {
  const { state, dm, players, send } = table();
  assert.throws(() => send([players[0]]), /at least two/);
  assert.throws(() => send(players, { dc: null }), /and a DC/);
  assert.throws(() => send(players, { kind: 'save', ability: 'wis' }), /ability or skill/);
  assert.equal(state.rollRequests.length, 0);
  const id = send();
  for (const request of state.rollRequests) perform(state, dm, { type: 'cancelRollRequest', requestId: request.id });
  assert.equal(viewFor(state, dm).rollRequests[0].group.outcome, null);
  perform(state, dm, { type: 'adjudicateGroupRoll', groupId: id, outcome: 'failure' });
  assert.equal(viewFor(state, dm).rollRequests[0].group.outcome, 'failure');
  perform(state, dm, { type: 'adjudicateGroupRoll', groupId: id, outcome: 'automatic' });
  assert.equal(viewFor(state, dm).rollRequests[0].group.outcome, null);
  const manual = send(players.slice(0, 2), { groupCheck: false, kind: 'dice', notation: 'd6', dc: null });
  for (const player of players.slice(0, 2)) {
    const request = viewFor(state, player).rollRequests.find(request => request.status === 'pending');
    perform(state, player, { type: 'answerRollRequest', requestId: request.id });
  }
  assert.equal(viewFor(state, dm).rollRequests.find(request => request.groupId === manual).group.outcome, null);
});

test('history pruning preserves active groups and removes whole completed groups', () => {
  const state = { rollGroups: [{ id: 'active', groupCheck: true }, { id: 'done', groupCheck: true }],
    rollRequests: [
      { id: '1', groupId: 'active', status: 'resolved', result: { passed: true } },
      { id: '2', groupId: 'active', status: 'pending' },
      { id: '3', groupId: 'done', status: 'resolved', result: { passed: true } },
      { id: '4', groupId: 'done', status: 'resolved', result: { passed: false } },
    ] };
  pruneRollRequests(state, 1);
  assert.deepEqual(state.rollRequests.map(request => request.id), ['1', '2']);
  assert.deepEqual(state.rollGroups.map(group => group.id), ['active']);
});
