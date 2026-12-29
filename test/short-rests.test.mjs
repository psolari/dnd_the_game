import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { hitDicePools, reconcileHitDice } from '../src/short-rests.mjs';
import { catalog, longRest } from '../src/rules.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const players = ['One', 'Two'].map(name => {
    const player = register(state, 'player', name).session;
    perform(state, player, { type: 'createCharacter', name, classId: 'fighter' });
    return player;
  });
  const actors = players.map(player => state.actors.find(actor => actor.id === player.characterId));
  const grant = (selected = actors) => perform(state, dm, { type: 'grantShortRest', actorIds: selected.map(actor => actor.id) });
  const action = (player, actor, type, extra = {}) => perform(state, player, {
    type, actorId: actor.id, restId: actor.shortRest.id, expectedSpent: actor.shortRest.spent, ...extra,
  });
  return { state, dm, players, actors, grant, action };
}

test('legacy multiclass spent dice migrate without refund; long rest resets every pool', () => {
  const actor = { classId: 'fighter', classLevels: [{ classId: 'fighter', level: 2 }, { classId: 'wizard', level: 3 }], level: 5, hitDiceUsed: 3, hp: 10, maxHp: 20 };
  assert.deepEqual(hitDicePools(actor, catalog.classes).map(({ sides, remaining }) => [sides, remaining]), [[10, 0], [6, 2]]);
  reconcileHitDice(actor, catalog.classes);
  assert.deepEqual(actor.hitDiceSpentBySize, { 10: 2, 6: 1 });
  longRest(actor);
  assert.equal(actor.hitDiceUsed, 0);
  assert.deepEqual(hitDicePools(actor, catalog.classes).map(pool => pool.remaining), [2, 3]);
});

test('DM grants separate rests, only owner can spend, dice are bounded and retries cannot spend twice', () => {
  const { state, dm, players, actors, grant, action } = table();
  const [actor, other] = actors;
  actor.classLevels = [{ classId: 'fighter', level: 1 }, { classId: 'wizard', level: 1 }];
  actor.level = 2; actor.hp = 1; actor.maxHp = 2;
  actor.abilities.con = 1; // even a negative roll heals at least one
  assert.throws(() => perform(state, players[0], { type: 'grantShortRest', actorIds: [actor.id] }), { status: 403 });
  grant();
  assert.equal(viewFor(state, dm).shortRests.length, 2);
  assert.deepEqual(viewFor(state, players[0]).shortRests.map(row => row.actorId), [actor.id]);
  assert.throws(() => action(players[1], actor, 'spendShortRestDie', { sides: 6 }), { status: 403 });
  assert.throws(() => action(players[0], actor, 'spendShortRestDie', { sides: 12 }), { status: 409 });
  action(players[0], actor, 'spendShortRestDie', { sides: 6 });
  assert.equal(actor.hp, 2);
  assert.equal(actor.hitDiceUsed, 1);
  assert.equal(actor.hitDiceSpentBySize[6], 1);
  assert.throws(() => action(players[0], actor, 'spendShortRestDie', { sides: 10, expectedSpent: 0 }), { status: 409 });
  actor.hp = 1;
  assert.throws(() => action(players[0], actor, 'spendShortRestDie', { sides: 6 }), { status: 409 });
  assert.equal(other.shortRest.spent, 0);
  action(players[0], actor, 'finishShortRest');
  assert.equal(actor.shortRest.status, 'completed');
  assert.throws(() => action(players[0], actor, 'finishShortRest'), { status: 409 });
});

test('zero-dice rest recovers Pact Magic and configured counters, not ordinary slots or manual counters', () => {
  const { state, players, actors, grant, action } = table();
  const actor = actors[0];
  actor.hitDiceUsed = actor.level;
  actor.pactMagic = { level: 1, max: 2, current: 0 };
  actor.maxSlots = { 1: 3 }; actor.slots = { 1: 0 };
  actor.resources = [
    { name: 'Focus', current: 0, max: 3, shortRestRecovery: 'all' },
    { name: 'Second Wind', current: 0, max: 2, shortRestRecovery: 'one' },
    { name: 'Custom charges', current: 0, max: 2 },
  ];
  grant([actor]);
  action(players[0], actor, 'finishShortRest');
  assert.equal(actor.pactMagic.current, 2);
  assert.equal(actor.slots[1], 0);
  assert.deepEqual(actor.resources.map(resource => resource.current), [3, 1, 0]);
  assert.equal(actor.hitDiceUsed, actor.level);
  const saved = JSON.parse(JSON.stringify(state));
  const reconnect = register(saved, 'player', 'One').session;
  assert.equal(viewFor(saved, reconnect).shortRests[0].rest.status, 'completed');
  const completion = 'One completes a short rest · 0 HP recovered.';
  assert.ok(viewFor(saved, reconnect).log.some(entry => entry.text === completion));
  assert.ok(!viewFor(state, players[1]).log.some(entry => entry.text === completion));
});

test('grant is atomic, combat interrupts pending rests, cancellation and reconnect are safe', () => {
  const { state, dm, players, actors, grant, action } = table();
  const [actor, other] = actors;
  other.hp = 0;
  assert.throws(() => grant(), { status: 409 });
  assert.equal(actor.shortRest, undefined);
  other.hp = 1;
  grant();
  const restored = JSON.parse(JSON.stringify(state));
  const reconnect = register(restored, 'player', 'One').session;
  assert.equal(viewFor(restored, reconnect).shortRests[0].rest.id, actor.shortRest.id);
  perform(state, dm, { type: 'cancelShortRest', actorId: other.id, restId: other.shortRest.id });
  assert.throws(() => action(players[1], other, 'finishShortRest'), { status: 409 });
  perform(state, dm, { type: 'startCombat', mapId: actor.mapId, actorIds: actors.map(entry => entry.id) });
  assert.equal(actor.shortRest.status, 'cancelled');
  const interruption = 'One ends the short rest without further recovery.';
  assert.ok(viewFor(state, players[0]).log.some(entry => entry.text === interruption));
  assert.ok(!viewFor(state, players[1]).log.some(entry => entry.text === interruption));
  assert.throws(() => grant([actor]), { status: 409 });
  assert.throws(() => action(players[0], actor, 'finishShortRest'), { status: 409 });
});
