import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

const json = value => JSON.parse(JSON.stringify(value));

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'One').session;
  const other = register(state, 'player', 'Two').session;
  perform(state, player, { type: 'createCharacter', name: 'Mira', classId: 'wizard' });
  perform(state, other, { type: 'createCharacter', name: 'Pip', classId: 'fighter' });
  return { state, dm, player, other };
}

test('DM dice and sheet checks are private in player and preview views, and reveal once after reload', () => {
  const { state, dm, player, other } = table();
  perform(state, dm, { type: 'roll', notation: '2d6+3', label: 'Sentry secret', secret: true });
  perform(state, dm, { type: 'check', actorId: player.characterId, skill: 'perception', dc: 17, secret: true });
  const secret = json(viewFor(state, dm).log.filter(entry => entry.secretRoll));
  assert.equal(secret.length, 2);
  for (const viewer of [player, other, { ...dm, previewActorId: player.characterId }]) {
    assert(!viewFor(state, viewer).log.some(entry => secret.some(original => entry.id === original.id)));
    assert(!JSON.stringify(viewFor(state, viewer).log).includes('Sentry secret'));
  }
  assert.throws(() => perform(state, player, { type: 'revealSecretRoll', entryId: secret[0].id }), { status: 403 });
  assert.throws(() => perform(state, { ...dm, previewActorId: player.characterId }, { type: 'revealSecretRoll', entryId: secret[0].id }), { status: 409 });
  const restored = json(state);
  const dmAgain = register(restored, 'dm', 'Guide').session;
  assert.deepEqual(json(viewFor(restored, dmAgain).log.filter(entry => entry.secretRoll)), secret);
  for (const original of secret) {
    perform(restored, dmAgain, { type: 'revealSecretRoll', entryId: original.id });
    const event = viewFor(restored, restored.playerAccounts[player.id]).log.at(-1);
    assert.notEqual(event.id, original.id);
    assert.equal(event.text, 'DM reveals: ' + original.text);
    assert.deepEqual(json(event.dice), original.dice);
    assert.equal(event.secretRoll, undefined);
    assert(viewFor(restored, restored.playerAccounts[other.id]).log.some(entry => entry.id === event.id));
    assert.throws(() => perform(restored, dmAgain, { type: 'revealSecretRoll', entryId: original.id }), { status: 409 });
  }
  assert(viewFor(restored, dmAgain).log.filter(entry => entry.secretRoll).every(entry => entry.secretRoll.revealed));
});

test('public and legacy private entries cannot be revealed by the secret action', () => {
  const { state, dm, player, other } = table();
  perform(state, player, { type: 'roll', notation: 'd6', secret: true });
  const entry = viewFor(state, dm).log.at(-1);
  assert(viewFor(state, other).log.some(item => item.id === entry.id));
  assert.equal(entry.secretRoll, undefined);
  assert.throws(() => perform(state, dm, { type: 'revealSecretRoll', entryId: entry.id }), { status: 404 });
  state.log.push({ id: 'legacy-private', kind: 'dice', text: 'Old private roll', privateTo: dm.id });
  assert(!viewFor(state, player).log.some(item => item.id === 'legacy-private'));
  assert.throws(() => perform(state, dm, { type: 'revealSecretRoll', entryId: 'legacy-private' }), { status: 404 });
});

test('blind requested results, dice and private DCs are withheld until DM reveals to the original player only', () => {
  const { state, dm, player, other } = table();
  perform(state, dm, { type: 'requestRoll', actorIds: [player.characterId], kind: 'dice', notation: '1d2+14', dc: 15, privateDc: true, secretResult: true });
  const id = state.rollRequests.at(-1).id;
  perform(state, player, { type: 'answerRollRequest', requestId: id, secretResult: false });
  const full = viewFor(state, dm).rollRequests[0];
  assert([15, 16].includes(full.result.total));
  assert.equal(full.result.passed, true);
  const privateEvent = viewFor(state, dm).log.at(-1);
  for (const viewer of [player, other, { ...dm, previewActorId: player.characterId }]) {
    const view = viewFor(state, viewer);
    assert(!view.log.some(entry => entry.id === privateEvent.id));
    assert(!JSON.stringify(view.log).includes('1d2+14'));
  }
  const own = viewFor(state, player).rollRequests[0];
  assert.equal(own.status, 'resolved');
  assert.equal(own.secretResult, true);
  assert.equal(own.result, undefined);
  assert.equal(own.resultDice, undefined);
  assert.equal(own.dc, undefined);
  assert.equal(viewFor(state, other).rollRequests.length, 0);
  assert.throws(() => perform(state, player, { type: 'revealRequestedRoll', requestId: id }), { status: 403 });
  assert.throws(() => perform(state, dm, { type: 'revealSecretRoll', entryId: privateEvent.id }), { status: 404 });
  assert.throws(() => perform(state, player, { type: 'answerRollRequest', requestId: id }), { status: 409 });
  const restored = json(state);
  const reconnect = register(restored, 'player', 'One').session;
  assert.equal(viewFor(restored, reconnect).rollRequests[0].result, undefined);
  const dmAgain = register(restored, 'dm', 'Guide').session;
  perform(restored, dmAgain, { type: 'revealRequestedRoll', requestId: id });
  const revealed = viewFor(restored, reconnect).rollRequests[0];
  assert.equal(revealed.result.total, full.result.total);
  assert.deepEqual(revealed.result.rolls, full.result.rolls);
  assert.equal(revealed.result.passed, undefined);
  assert.equal(revealed.dc, undefined);
  const event = viewFor(restored, reconnect).log.at(-1);
  assert.deepEqual(json(event.dice.groups), json(privateEvent.dice.groups));
  assert.equal(event.dice.outcome, undefined);
  assert.equal(event.dice.summary, undefined);
  assert(!viewFor(restored, restored.playerAccounts[other.id]).log.some(entry => entry.id === event.id));
  assert.throws(() => perform(restored, dmAgain, { type: 'revealRequestedRoll', requestId: id }), { status: 409 });
});

test('blind public-DC rolls reveal outcome only on sharing; ordinary requests retain their behaviour', () => {
  const { state, dm, player } = table();
  const send = extra => perform(state, dm, { type: 'requestRoll', actorIds: [player.characterId], kind: 'dice',
    notation: '1d2+4', dc: 5, privateDc: false, ...extra });
  assert.throws(() => send({ secretResult: 'yes' }), /who can see/);
  send({ secretResult: true });
  let id = state.rollRequests.at(-1).id;
  assert.equal(viewFor(state, player).rollRequests.at(-1).dc, 5);
  assert.throws(() => perform(state, dm, { type: 'revealRequestedRoll', requestId: id }), { status: 404 });
  perform(state, player, { type: 'answerRollRequest', requestId: id });
  assert.equal(viewFor(state, player).rollRequests.at(-1).result, undefined);
  perform(state, dm, { type: 'revealRequestedRoll', requestId: id });
  assert.equal(viewFor(state, player).rollRequests.at(-1).result.passed, true);
  send({});
  id = state.rollRequests.at(-1).id;
  perform(state, player, { type: 'answerRollRequest', requestId: id });
  assert.equal(viewFor(state, player).rollRequests.at(-1).result.passed, true);
  assert.throws(() => perform(state, dm, { type: 'revealRequestedRoll', requestId: id }), { status: 404 });
});


test('players can make voluntary private dice and sheet checks without exposing them to other players', () => {
  const { state, dm, player, other } = table();
  const actions = [
    { type: 'roll', notation: '2d6+3', label: 'Private player roll' },
    { type: 'check', actorId: player.characterId, skill: 'perception', dc: 15 },
    { type: 'check', actorId: player.characterId, ability: 'wis', save: true },
  ];
  for (const action of actions) {
    perform(state, player, { ...action, privateRoll: true });
    const entry = viewFor(state, player).log.at(-1);
    assert.equal(entry.playerPrivateRoll, true);
    assert(entry.dice);
    assert.deepEqual(viewFor(state, dm).log.at(-1), entry);
    assert(!viewFor(state, other).log.some(item => item.id === entry.id));
    assert.throws(() => perform(state, dm, { type: 'revealSecretRoll', entryId: entry.id }), { status: 404 });
    const saved = json(state);
    const rejoined = register(saved, 'player', 'One').session;
    assert.equal(viewFor(saved, rejoined).log.at(-1).id, entry.id);
    assert(!viewFor(saved, saved.playerAccounts[other.id]).log.some(item => item.id === entry.id));
    perform(state, player, { ...action, privateRoll: false });
    const publicEntry = viewFor(state, player).log.at(-1);
    assert.equal(publicEntry.playerPrivateRoll, undefined);
    assert(viewFor(state, other).log.some(item => item.id === publicEntry.id));
  }
  // Player visibility cannot override a DM-requested blind result.
  perform(state, dm, { type: 'requestRoll', actorIds: [player.characterId], kind: 'dice',
    notation: 'd20', secretResult: true });
  const id = state.rollRequests.at(-1).id;
  perform(state, player, { type: 'answerRollRequest', requestId: id, privateRoll: false });
  assert.equal(viewFor(state, player).rollRequests.at(-1).result, undefined);
});
