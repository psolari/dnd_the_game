import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { resolveAttack } from '../src/rules.mjs';

function encounter({ first, x = 3, threeParticipants = false }) {
  const state = newCampaign();
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Mage').session;
  const other = register(state, 'player', 'Observer').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  act(dm, 'createMap', { name: 'Arena', width: 10, height: 10 });
  const map = state.maps.at(-1);
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { name: 'Nyra', classId: 'wizard' });
  act(other, 'createCharacter', { name: 'Orrin', classId: 'fighter' });
  act(dm, 'updateActor', { actorId: player.characterId, x: 3, y: 3, maxHp: 60, hp: 60 });
  const mage = state.actors.find(actor => actor.id === player.characterId);
  mage.spellIds = ['shield'];
  act(dm, 'spawnActor', { mapId: map.id, kind: 'enemy', monsterId: 'bandit', x, y: 4 });
  const enemy = state.actors.at(-1);
  const leader = first === 'mage' ? mage : enemy;
  leader.sheetOverrides = { initiative: 60 };
  const actorIds = [mage.id, enemy.id];
  if (threeParticipants) actorIds.push(other.characterId);
  act(dm, 'startCombat', { mapId: map.id, actorIds });
  return { state, dm, player, other, act, map, mage, enemy };
}

test('Shield stays available across saved views and stops Magic Missile before damage', () => {
  const { state, dm, player, other, act, map, mage, enemy } = encounter({ first: 'enemy' });
  const startSlots = mage.slots[1];
  Object.assign(enemy, { spellIds: ['magic-missile'], slots: { 1: 2 } });
  act(dm, 'cast', { actorId: enemy.id, spellId: 'magic-missile', targetId: mage.id });
  assert.equal(mage.hp, 60, 'damage waits on the reaction');
  const pending = viewFor(state, player).combat.reaction;
  assert.equal(pending.kind, 'shield');
  assert.equal(pending.canChoose, true);
  assert.equal(viewFor(state, other).combat.reaction.canChoose, false);
  assert.equal(viewFor(structuredClone(state), player, { now: Date.now() + 120_000 }).combat.reaction.id, pending.id);
  assert.throws(() => act(dm, 'endTurn', { actorId: enemy.id }), /reaction/);
  assert.throws(() => act(other, 'resolveReaction', { mapId: map.id, reactionId: pending.id, choice: 'pass' }), /control/i);
  act(player, 'resolveReaction', { reactionId: pending.id, choice: 'use' });
  assert.equal(mage.hp, 60);
  assert.equal(mage.slots[1], startSlots - 1);
  assert.equal(viewFor(state, player).combat.reaction, null);
  assert.deepEqual(viewFor(state, player).combat.shieldedIds, [mage.id]);
  assert.throws(() => act(player, 'resolveReaction', { reactionId: pending.id, choice: 'use' }), /no longer/i);
  act(dm, 'endTurn', { actorId: enemy.id });
  assert.deepEqual(viewFor(state, player).combat.shieldedIds, []);
});

test('leaving reach pauses the mover before the step and lets the responder pass', () => {
  const { state, dm, player, act, mage, enemy } = encounter({ first: 'enemy' });
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 5 });
  assert.equal(enemy.y, 4, 'the creature is still in reach when the reaction is offered');
  const pending = viewFor(state, player).combat.reaction;
  assert.equal(pending.kind, 'opportunity');
  assert.equal(pending.canChoose, true);
  act(player, 'resolveReaction', { reactionId: pending.id, choice: 'pass' });
  assert.equal(enemy.y, 5);
  assert.deepEqual(enemy.lastMove.path, [{ x: 3, y: 5 }]);
  assert.equal(viewFor(state, player).combat.reaction, null);

  // Passing leaves the reaction available for another departure.
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 4 });
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 5 });
  const second = viewFor(state, player).combat.reaction;
  assert.equal(second.responderId, mage.id);
  act(player, 'resolveReaction', { reactionId: second.id, choice: 'use' });
  assert.equal(enemy.y, 5);
  assert.ok(state.log.some(entry => entry.animation?.actorId === mage.id && entry.animation.targetId === enemy.id));
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 4 });
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 5 });
  assert.equal(enemy.y, 5);
  assert.equal(viewFor(state, player).combat.reaction, null, 'the reaction is spent until the next turn');
});

test('Shield can turn a weapon hit into a miss using the same attack check', () => {
  const attacker = { name: 'Bandit' };
  const defender = { name: 'Nyra', ac: 13 };
  const profile = { id: 'scimitar', name: 'Scimitar', damage: [{ dice: '4', type: 'slashing' }] };
  const attackDice = [{ label: 'Attack', sides: 20, faces: [12], modifier: 3 }];
  const roll = { natural: 12, total: 15, modifier: 3, rolls: [12], diceGroups: attackDice };
  assert.equal(resolveAttack(attacker, defender, { profile, roll }).hit, true);
  const blocked = resolveAttack(attacker, { ...defender, ac: 18 }, { profile, roll });
  assert.equal(blocked.hit, false);
  assert.equal(blocked.damage, 0);
  assert.deepEqual(blocked.diceGroups, attackDice);
});

test('taking the active character out of play advances initiative without skipping a round', () => {
  const { state, dm, act, map, mage } = encounter({ first: 'mage', threeParticipants: true });
  const original = viewFor(state, dm).combat;
  assert.equal(original.activeId, mage.id);
  act(dm, 'setCharacterPresence', { actorId: mage.id, present: false });
  const next = viewFor(state, dm).combat;
  assert.equal(next.activeId, original.order[1].id);
  assert.equal(next.round, 1);
  assert.ok(!next.order.some(turn => turn.id === mage.id));

  act(dm, 'endTurn', { mapId: map.id });
  const beforeReturn = viewFor(state, dm).combat;
  assert.equal(beforeReturn.activeId, original.order[2].id);
  act(dm, 'setCharacterPresence', { actorId: mage.id, present: true, mapId: map.id });
  const afterReturn = viewFor(state, dm).combat;
  assert.ok(afterReturn.order.some(turn => turn.id === mage.id));
  assert.equal(afterReturn.activeId, beforeReturn.activeId);
  assert.equal(afterReturn.round, beforeReturn.round);
  assert.equal(afterReturn.movement, beforeReturn.movement);
});

test('taking a character out of play releases their pending opportunity reaction', () => {
  const { state, dm, player, act, mage, enemy } = encounter({ first: 'enemy', threeParticipants: true });
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 5 });
  assert.equal(viewFor(state, player).combat.reaction.responderId, mage.id);
  act(dm, 'setCharacterPresence', { actorId: mage.id, present: false });
  const remaining = viewFor(state, dm).combat;
  assert.equal(remaining.reaction, null);
  assert.equal(remaining.activeId, enemy.id);
  act(dm, 'move', { actorId: enemy.id, x: 3, y: 5 });
  assert.equal(enemy.y, 5);
});
