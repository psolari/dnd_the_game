import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'One').session;
  const other = register(state, 'player', 'Two').session;
  const dmAction = (type, payload) => perform(state, dm, { ...payload, type });
  perform(state, player, { type: 'createCharacter', name: 'Mira', classId: 'wizard' });
  perform(state, other, { type: 'createCharacter', name: 'Pip', classId: 'fighter' });
  dmAction('createMap', { name: 'Taproom', theme: 'wood', width: 12, height: 12 });
  const map = state.maps.at(-1);
  dmAction('activateMap', { mapId: map.id });
  dmAction('updateActor', { actorId: player.characterId, x: 4, y: 4 });
  dmAction('updateActor', { actorId: other.characterId, x: 4, y: 5 });
  const actor = state.actors.find(actor => actor.id === player.characterId);
  return { state, dm, player, other, actor, map, dmAction };
}

test('players confirm attacks on non-hostile creatures before spending anything', () => {
  const { state, player, other, map, dmAction } = table();
  dmAction('spawnActor', { mapId: map.id, kind: 'npc', monsterId: 'commoner', x: 3, y: 4 });
  const npc = state.actors.at(-1);
  const attacks = [
    { type: 'attack', targetId: npc.id },
    { type: 'cast', spellId: 'fire-bolt', targetId: other.characterId },
  ];
  for (const payload of attacks) {
    const entries = state.log.length;
    assert.throws(() => perform(state, player, payload), { status: 409, message: /confirm/i });
    assert.equal(state.log.length, entries);
    perform(state, player, { ...payload, confirmNonHostile: true });
    assert.equal(state.log.slice(entries).find(entry => entry.animation)?.animation.targetId, payload.targetId);
  }
  dmAction('spawnActor', { mapId: map.id, kind: 'enemy', monsterId: 'wolf', x: 4, y: 3 });
  const wolf = state.actors.at(-1);
  perform(state, player, { type: 'attack', targetId: wolf.id });
  assert(state.log.some(entry => entry.animation?.targetId === wolf.id));
});

test('the DM can attack in free play with an enemy or NPC', () => {
  const { state, actor, map, dmAction } = table();
  dmAction('spawnActor', { mapId: map.id, kind: 'enemy', monsterId: 'bandit', x: 5, y: 4 });
  const bandit = state.actors.at(-1);
  dmAction('spawnActor', { mapId: map.id, kind: 'npc', monsterId: 'commoner', x: 5, y: 5 });
  const commoner = state.actors.at(-1);
  dmAction('attack', { actorId: commoner.id, targetId: bandit.id });
  dmAction('attack', { actorId: bandit.id, targetId: actor.id });
  assert(state.log.some(entry => entry.animation?.actorId === commoner.id && entry.animation.targetId === bandit.id));
  assert(state.log.some(entry => entry.animation?.actorId === bandit.id && entry.animation.targetId === actor.id));
});

test('both ways of drinking ale send a visible animation and cause one minute of local drunken movement', t => {
  const { state, player, actor, other, map, dmAction } = table();
  let now = 180_000;
  t.mock.method(Date, 'now', () => now);
  dmAction('placeObject', { mapId: map.id, objectType: 'mug', x: 4, y: 4 });
  const mug = map.objects.at(-1);
  perform(state, player, { type: 'interactObject', action: 'use', objectId: mug.id });
  assert.equal(mug.spent, true);
  assert.equal(actor.drunkUntil, now + 60_000);
  assert.equal(viewFor(state, player).actors.find(item => item.id === actor.id).drunkUntil, actor.drunkUntil);
  assert.equal(viewFor(state, other).actors.find(item => item.id === actor.id).drunkUntil, undefined);
  const drinkingAnimations = () => viewFor(state, other).log.map(entry => entry.animation).filter(animation => animation?.kind === 'drink');
  assert.equal(drinkingAnimations().length, 1);
  assert.equal(drinkingAnimations()[0].actorId, actor.id);
  assert.equal(drinkingAnimations()[0].mapId, map.id);
  assert.throws(() => perform(state, player, { type: 'interactObject', action: 'use', objectId: mug.id }), /already been used/);
  assert.equal(drinkingAnimations().length, 1);
  perform(state, player, { type: 'step', dx: 1, dy: 0 });
  assert.deepEqual([actor.x, actor.y], [5, 5]);
  now += 60_000;
  perform(state, player, { type: 'step', dx: 1, dy: 0 });
  assert.deepEqual([actor.x, actor.y], [6, 5]);
  dmAction('giveItem', { actorId: actor.id, itemId: 'ale' });
  perform(state, player, { type: 'useItem', itemId: 'ale' });
  assert.equal(actor.drunkUntil, now + 60_000);
  assert.equal(actor.inventory.includes('ale'), false);
  assert.equal(drinkingAnimations().length, 2);
  assert.equal(drinkingAnimations()[1].actorId, actor.id);
  assert.throws(() => perform(state, player, { type: 'useItem', itemId: 'ale' }), /inventory/);
  assert.equal(drinkingAnimations().length, 2);
});
