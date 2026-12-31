import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { withGameplayDice } from '../src/gameplay-dice.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { abilityCheck } from '../src/rules.mjs';
import { gridWidth } from '../public/creature-size.mjs';

function table() {
  const map = createMap({ id: 'courtyard', name: 'Courtyard', width: 14, height: 12 });
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Mage').session;
  const act = (seat, type, data = {}) => perform(state, seat, { type, ...data });
  act(player, 'createCharacter', {
    name: 'Ash', classId: 'wizard', level: 5, buildSheet: true,
    knownSpellIds: ['enlarge-reduce'], spellIds: ['enlarge-reduce'],
    maxSlots: { 2: 3 }, slots: { 2: 3 },
  });
  const caster = state.actors.at(-1);
  act(dm, 'updateActor', { actorId: caster.id, x: 3, y: 3 });
  act(dm, 'spawnActor', { mapId: map.id, x: 5, y: 3, kind: 'enemy', monsterId: 'bandit' });
  const enemy = state.actors.at(-1);
  act(dm, 'spawnActor', { mapId: map.id, x: 5, y: 6, kind: 'npc', monsterId: 'commoner' });
  const friend = state.actors.at(-1);
  const cast = (target, resizeMode, extra = {}) => act(player, 'cast', {
    spellId: 'enlarge-reduce', targetId: target.id, resizeMode, ...extra,
  });
  return { state, map, dm, player, caster, enemy, friend, act, cast };
}

function save(natural, callback) {
  return withGameplayDice((_actor, label, signature, generate) => {
    if (signature[0] !== 'd20' || label !== 'CON save') return generate();
    const [, modifier] = signature;
    return { natural, total: natural + modifier, modifier, rolls: [natural], diceGroups: [{ sides: 20, faces: [natural], kept: 0, modifier }] };
  }, Date.now(), callback);
}

test('hostile creatures can save, shrink, and return to their original size when concentration ends', () => {
  const { state, player, caster, enemy, act, cast } = table();
  save(20, () => cast(enemy, 'reduce'));
  assert.equal(enemy.size, 'Medium');
  assert.equal(caster.slots[2], 2);
  assert.equal(caster.concentration, undefined);
  save(1, () => cast(enemy, 'reduce'));
  assert.equal(enemy.size, 'Small');
  assert.equal(caster.slots[2], 1);
  assert.equal(caster.concentration, 'Enlarge/Reduce');
  assert.equal(viewFor(state, player).actors.find(actor => actor.id === enemy.id).size, 'Small');
  assert.equal(abilityCheck(enemy, { ability: 'str', save: true }).rolls.length, 2);
  act(player, 'endConcentration');
  assert.equal(enemy.size, 'Medium');
  assert.equal(enemy.sizeSpell, undefined);
  assert.equal(state.timedConditions.length, 0);
});

test('willing creatures skip the save, a friendly Reduce requires confirmation, and blockages reject Enlarge before spending', () => {
  const { state, map, dm, caster, friend, act, cast } = table();
  assert.throws(() => cast(friend, 'reduce'), /confirm before/i);
  act(dm, 'setTile', { mapId: map.id, x: 6, y: 7, tile: 'wall' });
  assert.throws(() => cast(friend, 'enlarge'), /no room/i);
  assert.equal(caster.slots[2], 3);
  act(dm, 'setTile', { mapId: map.id, x: 6, y: 7, tile: 'grass' });
  cast(friend, 'enlarge');
  assert.equal(friend.size, 'Large');
  assert.equal(gridWidth(friend), 2);
  assert.throws(() => act(dm, 'spawnActor', { mapId: map.id, x: 6, y: 7, kind: 'npc' }), /open terrain/i);
  const id = state.timedConditions[0].id;
  const snapshot = portableState(state);
  const imported = validatePortableState(snapshot, TILE_TYPES, (ok, message) => assert.ok(ok, message));
  assert.equal(imported.actors.find(actor => actor.id === friend.id).sizeSpell.id, id);
  for (let i = 0; i < 10; i++) act(dm, 'advanceSpellCondition', { effectId: id });
  assert.equal(friend.size, 'Medium');
  assert.equal(caster.concentration, undefined);
  cast(friend, 'reduce', { confirmNonHostile: true });
  assert.equal(friend.size, 'Small');
});

test('range and wall checks apply before spending and a readied spell uses the chosen size and save', () => {
  const { map, dm, player, state, caster, enemy, act, cast } = table();
  act(dm, 'updateActor', { actorId: enemy.id, x: 11, y: 3 });
  assert.throws(() => cast(enemy, 'reduce'), /out of range/i);
  act(dm, 'updateActor', { actorId: enemy.id, x: 5, y: 3 });
  act(dm, 'setTile', { mapId: map.id, x: 4, y: 3, tile: 'wall' });
  assert.throws(() => cast(enemy, 'reduce'), /unavailable|line of sight/i);
  assert.equal(caster.slots[2], 3);
  act(dm, 'setTile', { mapId: map.id, x: 4, y: 3, tile: 'grass' });
  caster.sheetOverrides = { initiative: 60 };
  act(dm, 'startCombat', { mapId: map.id, actorIds: [caster.id, enemy.id] });
  act(player, 'readyAction', { kind: 'spell', spellId: 'enlarge-reduce', trigger: 'The guard advances' });
  const readyId = viewFor(state, player).combat.readyActions[caster.id].id;
  save(1, () => act(player, 'resolveReady', {
    readyId, choice: 'use', confirmTrigger: true, targetId: enemy.id, resizeMode: 'enlarge',
  }));
  assert.equal(enemy.size, 'Large');
  assert.equal(caster.slots[2], 2);
  assert.equal(caster.concentration, 'Enlarge/Reduce');
});

test('ending Reduce moves a creature out of a blocked footprint before restoring its size', () => {
  const { map, dm, player, friend, act, cast } = table();
  act(dm, 'updateActor', { actorId: friend.id, size: 'Large' });
  cast(friend, 'reduce', { confirmNonHostile: true });
  assert.equal(friend.size, 'Medium');
  act(dm, 'setTile', { mapId: map.id, x: 6, y: 7, tile: 'wall' });
  act(player, 'endConcentration');
  assert.equal(friend.size, 'Large');
  assert.notDeepEqual([friend.x, friend.y], [5, 6]);
  assert.equal([...Array(2).keys()].some(dy => [...Array(2).keys()].some(dx =>
    map.tiles[friend.y + dy][friend.x + dx] === 'wall')), false);
  assert.equal(friend.sizeSpell, undefined);
});
