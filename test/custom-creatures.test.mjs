import assert from 'node:assert/strict';
import test from 'node:test';
import { makeCustomCreature } from '../src/custom-creatures.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { abilityCheck, catalog, getAttackProfile, resolveAttack } from '../src/rules.mjs';

const melee = { name: 'Coil Lash', mode: 'melee', bonus: 8, range: 10, damage: [{ dice: '2d8+3', type: 'slashing' }] };
const ranged = {
  name: 'Ember Bolt', mode: 'ranged', bonus: 10, range: 10, longRange: 30,
  damage: [{ dice: '8', type: 'fire' }, { dice: '3', type: 'cold' }],
};

test('custom scores, check bonuses, attack profiles, and defenses are used by the rules', () => {
  const actor = makeCustomCreature({
    hp: 27, ac: 15, speed: 20, creatureType: 'construct', size: 'Small', abilities: { str: 18, dex: 14 },
    skillBonuses: { athletics: 7 }, saveBonuses: { dex: 5 }, attacks: [melee, ranged],
  }, { name: 'Cindercoil' });
  assert.equal(actor.monsterId, undefined);
  assert.equal(actor.name, 'Cindercoil');
  assert.equal(actor.creatureType, 'construct');
  assert.equal(actor.hp, 27);
  assert.equal(actor.maxHp, 27);
  assert.equal(abilityCheck(actor, { ability: 'str' }).modifier, 4);
  assert.equal(abilityCheck(actor, { ability: 'dex', save: true }).modifier, 5);
  assert.equal(abilityCheck(actor, { skill: 'athletics' }).modifier, 7);
  assert.deepEqual(getAttackProfile(actor), { id: 'coil-lash', ...melee });
  const profile = getAttackProfile(actor, { attackId: 'ember-bolt' });
  assert.deepEqual(profile, { id: 'ember-bolt', ...ranged });

  const target = makeCustomCreature({ ac: 14, resistances: ['fire'], vulnerabilities: ['cold'] });
  const roll = { natural: 10, total: 20, rolls: [10], modifier: 10, diceGroups: [] };
  assert.equal(resolveAttack(actor, target, { profile, roll }).damage, 10);
  assert.equal(resolveAttack(actor, { ...target, immunities: ['fire'] }, { profile, roll }).damage, 6);
});

test('a bestiary starting point inherits existing stats and is independent of the catalog', () => {
  const goblin = catalog.monsters.find(monster => monster.id === 'goblin-warrior');
  const actor = makeCustomCreature({ hp: 23, creatureType: 'humanoid', abilities: { cha: 14 } }, { templateId: 'goblin' });
  assert.equal(actor.name, goblin.name);
  assert.equal(actor.monsterId, goblin.id);
  assert.equal(actor.abilities.dex, goblin.abilities.dex);
  assert.equal(actor.abilities.cha, 14);
  assert.equal(actor.hp, 23);
  assert.deepEqual(actor.attacks, goblin.attacks);
  assert.deepEqual(actor.skillBonuses, goblin.skillBonuses);
  actor.attacks[0].damage[0].dice = '5d8';
  assert.notEqual(goblin.attacks[0].damage[0].dice, '5d8');
  for (const template of catalog.monsters) {
    assert.doesNotThrow(() => makeCustomCreature({}, { templateId: template.id }), template.name);
  }
});

test('custom stat blocks reject unusable attacks and assign distinct profile IDs', () => {
  assert.throws(() => makeCustomCreature({ attacks: [{ ...ranged, longRange: 5 }] }), /long range/);
  assert.throws(() => makeCustomCreature({ attacks: [{ ...melee, damage: [{ dice: '51d6', type: 'fire' }] }] }), /50 dice/);
  assert.throws(() => makeCustomCreature({ attacks: [{ ...melee, damage: [{ dice: '2d6', type: 'dazzling' }] }] }), /damage type/);
  assert.throws(() => makeCustomCreature({ abilities: { con: 0 } }), /CON score/);
  const { attacks } = makeCustomCreature({ attacks: [melee, melee] });
  assert.deepEqual(attacks.map(attack => attack.id), ['coil-lash', 'coil-lash-2']);
});

test('DM placements use authored attacks, range, movement, and initiative in encounters', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Observer').session;
  const doAsDm = (type, data) => perform(state, dm, { type, ...data });
  doAsDm('createMap', { name: 'Training field', width: 10, height: 10 });
  const map = state.maps.at(-1);
  const placement = {
    type: 'spawnActor', mapId: map.id, x: 2, y: 2, kind: 'enemy', name: 'Cindercoil',
    statBlock: { creatureType: 'construct', hp: 32, speed: 15, initiative: 60, attacksPerAction: 2, attacks: [melee, ranged] },
  };
  assert.throws(() => perform(state, player, placement), /Dungeon Master/);
  perform(state, dm, placement);
  const actor = state.actors.at(-1);
  assert.equal(actor.creatureType, 'construct');
  assert.equal(actor.hp, 32);
  doAsDm('spawnActor', { mapId: map.id, x: 5, y: 2, kind: 'npc', monsterId: 'commoner' });
  const target = state.actors.at(-1);
  assert.equal(target.hp, 4);
  doAsDm('updateActor', { actorId: target.id, hp: 40, maxHp: 40 });
  doAsDm('startCombat', { mapId: map.id, actorIds: [actor.id, target.id] });
  const encounter = () => viewFor(state, dm).encounters[map.id];
  assert.equal(encounter().activeId, actor.id);
  assert.equal(encounter().movement, 15);

  const attack = { actorId: actor.id, targetId: target.id };
  assert.throws(() => doAsDm('attack', attack), /out of range \(10 ft\)/);
  assert.equal(encounter().action, true);
  doAsDm('attack', { ...attack, attackId: 'ember-bolt' });
  assert.equal(encounter().attacksRemaining, 1);
  const entry = state.log.at(-1);
  assert.match(entry.text, /Ember Bolt/);
  assert.equal(entry.animation.mode, 'ranged');
  assert.equal(entry.dice.groups[0].modifier, 10);
  assert.equal(entry.dice.groups[0].faces.length, 2, 'long range rolls with disadvantage');

  const restored = JSON.parse(JSON.stringify(state));
  assert.deepEqual(restored.actors.find(candidate => candidate.id === actor.id).attacks, actor.attacks);
});
