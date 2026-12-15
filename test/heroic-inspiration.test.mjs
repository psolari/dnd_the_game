import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { inspirationChoices, replaceInspiredDie } from '../src/heroic-inspiration.mjs';
function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const players = ['One', 'Two'].map(name => {
    const player = register(state, 'player', name).session;
    perform(state, player, { type: 'createCharacter', name, classId: 'fighter' });
    return player;
  });
  const actors = players.map(player => state.actors.find(actor => actor.id === player.characterId));
  actors.forEach(actor => { actor.heroicInspiration = false; });
  return { state, dm, players, actors };
}
test('one die is replaced even when worse, preserving modifiers, signed dice and advantage/disadvantage', () => {
  const roll = { total: 8, rolls: [5, 4, -2], modifier: 1, diceGroups: [{ sides: 6, faces: [5, 4] }, { sides: 4, faces: [2], sign: -1 }] };
  assert.equal(replaceInspiredDie(roll, inspirationChoices(roll)[0], 1).total, 4);
  assert.equal(replaceInspiredDie(roll, inspirationChoices(roll)[2], 4).total, 6);
  assert.equal(roll.total, 8);
  for (const mode of [-1, 1]) {
    const d20 = { total: 8, rolls: [6, 6], modifier: 2, natural: 6, inspirationMode: mode,
      diceGroups: [{ sides: 20, faces: [1, 6, 6], kept: 2, modifier: 2 }] };
    const choices = inspirationChoices(d20);
    assert.equal(choices.length, 2);
    assert.equal(replaceInspiredDie(d20, choices[0], 15).total, mode === 1 ? 17 : 8);
  }
});
test('only DM awards; duplicate award can be redirected once to a character without Inspiration', () => {
  const { state, dm, players, actors } = table();
  const [actor, target] = actors;
  const award = () => perform(state, dm, { type: 'awardInspiration', actorId: actor.id });
  assert.throws(() => perform(state, players[0], { type: 'awardInspiration', actorId: actor.id }), { status: 403 });
  award(); assert.equal(actor.heroicInspiration, true);
  award(); const awardId = actor.inspirationAwardPending;
  assert(awardId);
  assert.throws(award, { status: 409 });
  assert.throws(() => perform(state, players[1], { type: 'redirectInspiration', actorId: actor.id, awardId, targetId: target.id }), { status: 403 });
  perform(state, players[0], { type: 'redirectInspiration', actorId: actor.id, awardId, targetId: target.id });
  assert(actor.heroicInspiration && target.heroicInspiration);
  assert.throws(() => perform(state, players[0], { type: 'redirectInspiration', actorId: actor.id, awardId }), { status: 409 });
});
test('private reroll is authoritative, persists, and cannot be spent twice', () => {
  const { state, dm, players, actors } = table();
  const [actor] = actors;
  perform(state, dm, { type: 'awardInspiration', actorId: actor.id });
  perform(state, players[0], { type: 'roll', notation: '2d6+3', privateRoll: true });
  const view = viewFor(state, players[0]).inspiration[0];
  assert.equal(view.roll.choices.length, 2);
  assert(!viewFor(state, players[1]).inspiration[0].roll);
  const saved = JSON.parse(JSON.stringify(state));
  const rejoined = register(saved, 'player', 'One').session;
  assert.equal(viewFor(saved, rejoined).inspiration[0].roll.id, view.roll.id);
  const payload = { type: 'rerollInspiration', actorId: actor.id, rollId: view.roll.id, group: 0, index: 0, face: 100 };
  assert.throws(() => perform(state, players[1], payload), { status: 403 });
  perform(state, players[0], payload);
  assert.equal(actor.heroicInspiration, false);
  const entry = viewFor(state, players[0]).log.at(-1);
  assert.equal(entry.playerPrivateRoll, true);
  const face = entry.dice.groups[0].faces[0];
  assert(face >= 1 && face <= 6);
  assert.equal(entry.dice.total, view.roll.total - view.roll.choices[0].face + face);
  assert(viewFor(state, dm).log.some(item => item.id === entry.id));
  assert(!viewFor(state, players[1]).log.some(item => item.id === entry.id));
  assert.throws(() => perform(state, players[0], payload), { status: 409 });
});
test('human long rest grants Inspiration or an extra redirectable award, and old rolls expire', () => {
  const { state, dm, players, actors } = table();
  const actor = actors[0];
  actor.ancestryId = 'human';
  perform(state, dm, { type: 'rest', actorId: actor.id });
  assert.equal(actor.heroicInspiration, true);
  perform(state, players[0], { type: 'check', actorId: actor.id, ability: 'wis', advantage: 'advantage' });
  const first = viewFor(state, players[0]).inspiration[0].roll;
  assert(first);
  perform(state, players[0], { type: 'roll', notation: 'd4' });
  assert.notEqual(viewFor(state, players[0]).inspiration[0].roll.id, first.id);
  perform(state, dm, { type: 'rest', actorId: actor.id });
  const rest = viewFor(state, players[0]).inspiration[0];
  assert(rest.available && rest.awardId && !rest.roll);
});
