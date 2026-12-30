import assert from 'node:assert/strict';
import test from 'node:test';
import { creatureStatBlockForActor, creatureTemplate } from '../public/creature-stat-block.mjs';
import { editCreatureSheet, makeCustomCreature } from '../src/custom-creatures.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { abilityCheck, catalog, getAttackProfile, makeMonster, prepareSpell, resolveAttack } from '../src/rules.mjs';
import { creatureCategory } from '../public/catalog-picker.mjs';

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

test('the homebrew Beholder is an editable aberration with automated flying and ray attacks', () => {
  const template = creatureTemplate(catalog, 'beholder');
  assert.equal(template.homebrew, true);
  assert.equal(creatureCategory(template), 'Aberrations');
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const action = (type, fields) => perform(state, dm, { type, ...fields });
  action('createMap', { name: 'Prism vault', width: 12, height: 10 });
  const mapId = state.maps.at(-1).id;
  action('spawnActor', { mapId, x: 2, y: 2, kind: 'enemy', monsterId: template.id, statBlock: { hp: 100 } });
  const actor = state.actors.at(-1);
  assert.equal(actor.hp, 100);
  assert.equal(actor.size, 'Large');
  assert.equal(actor.flySpeed, 25);
  assert.equal(actor.attacksPerAction, 2);
  action('spawnActor', { mapId, x: 5, y: 3, kind: 'npc', monsterId: 'commoner' });
  const target = state.actors.at(-1);
  action('fly', { actorId: actor.id, dz: 1 });
  assert.equal(actor.altitude, 1);
  action('attack', { actorId: actor.id, targetId: target.id, attackId: 'prism-ray' });
  assert.equal(state.log.at(-1).animation.style, 'ray');
  assert.equal(state.log.at(-1).animation.damageType, 'radiant');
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
    creatureAppearance: { model: 'construct', bodyColor: '#8f5a4c' },
  };
  assert.throws(() => perform(state, player, placement), /Dungeon Master/);
  perform(state, dm, placement);
  const actor = state.actors.at(-1);
  assert.equal(actor.creatureType, 'construct');
  assert.equal(actor.hp, 32);
  assert.equal(actor.creatureAppearance.model, 'construct');
  assert.equal(actor.creatureAppearance.bodyColor, '#8f5a4c');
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

test('a DM can edit a placed enemy during an encounter without replacing it', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Observer').session;
  const doAsDm = (type, data) => perform(state, dm, { type, ...data });
  const actor = state.actors.find(candidate => candidate.monsterId === 'goblin-warrior');
  const target = state.actors.find(candidate => candidate.monsterId === 'commoner');
  const [oldMelee, oldRanged] = actor.attacks;
  Object.assign(actor, {
    attackId: oldRanged.id, inventory: ['torch'], hp: 3, temporaryHp: 2, conditions: ['poisoned', 'frightened'],
    sheetOverrides: { initiative: 10, spellSaveDc: 14 },
    lastMove: { id: 'past-move', from: { x: actor.x - 1, y: actor.y }, path: [{ x: actor.x, y: actor.y }] },
  });
  const { id, mapId, x, y, notes, lastMove } = actor;
  doAsDm('startCombat', { mapId, actorIds: [id, target.id] });
  const encounter = structuredClone(state.encounters[mapId]);
  const edit = {
    type: 'editCreature', actorId: id, name: 'Ash Bow', kind: 'npc', hidden: true,
    statBlock: {
      hp: 24, ac: 17, speed: 25, flySpeed: 40, initiative: null, abilities: { dex: 18 },
      conditionImmunities: ['poisoned'], attacks: [{ ...oldRanged, name: 'Ash Bolt', bonus: 8 }, { ...melee, name: oldMelee.name }],
    },
    creatureAppearance: { model: 'dragon', bodyColor: '#294562', accentColor: '#e8a105', scale: 'large', details: false },
  };
  assert.throws(() => perform(state, player, edit), { status: 403 });
  perform(state, dm, edit);

  assert.equal(state.actors.find(candidate => candidate.id === id), actor);
  assert.deepEqual([actor.mapId, actor.x, actor.y, actor.notes, actor.lastMove], [mapId, x, y, notes, lastMove]);
  assert.deepEqual([actor.name, actor.kind, actor.hp, actor.maxHp, actor.ac, actor.speed, actor.flySpeed], ['Ash Bow', 'npc', 3, 24, 17, 25, 40]);
  assert.deepEqual([actor.inventory, actor.temporaryHp], [['torch'], 2]);
  assert.deepEqual(actor.conditions, ['frightened']);
  assert.deepEqual(actor.sheetOverrides, { spellSaveDc: 14 });
  assert.equal(abilityCheck(actor, { ability: 'dex' }).modifier, 4);
  assert.equal(getAttackProfile(actor).name, 'Ash Bolt');
  assert.equal(getAttackProfile(actor).id, oldRanged.id);
  assert.equal(getAttackProfile(actor).bonus, 8);
  assert.notEqual(actor.attacks[1].id, oldMelee.id);
  const editedAttacks = actor.attacks;
  perform(state, dm, edit);
  assert.deepEqual(actor.attacks, editedAttacks);
  assert.deepEqual(state.encounters[mapId], encounter);
  assert.ok(!viewFor(state, player).actors.some(candidate => candidate.id === id));

  doAsDm('editCreature', { actorId: id, hidden: false, creatureAppearance: { details: true } });
  const restored = JSON.parse(JSON.stringify(state));
  const saved = restored.actors.find(candidate => candidate.id === id);
  assert.deepEqual(saved.creatureAppearance, { ...edit.creatureAppearance, details: true });
  const projection = viewFor(restored, player).actors.find(candidate => candidate.id === id);
  assert.equal(projection.creatureVisual.model, 'dragon');
  assert.equal(projection.creatureVisual.bodyColor, '#294562');
  assert.equal(projection.attacks, undefined);
  assert.equal(projection.creatureAppearance, undefined);

  const originalName = actor.name;
  assert.throws(() => doAsDm('editCreature', { actorId: id, name: 'Unapplied', creatureAppearance: { model: 'unknown' } }), /base model/);
  assert.equal(actor.name, originalName);
  perform(state, player, { type: 'createCharacter', name: 'Observer' });
  assert.throws(() => doAsDm('editCreature', { actorId: player.characterId }), /player characters/);
});

test('legacy bestiary actors keep inherited flight, traits, and special actions when edited', () => {
  const template = creatureTemplate(catalog, 'air-elemental');
  const actor = makeMonster(template.id);
  const sheet = creatureStatBlockForActor(actor, template);
  assert.equal(sheet.flySpeed, 90);
  assert.equal(sheet.size, template.size);
  assert.deepEqual(sheet.traits, template.traits);
  assert.deepEqual(sheet.specialActions, template.specialActions);
  assert.equal(makeCustomCreature({}, { templateId: template.id }).flySpeed, 90);

  const patch = editCreatureSheet(actor, { specialActions: ['Gale'] });
  assert.deepEqual(patch, { featureNames: template.traits, specialActions: ['Gale'] });
  assert.throws(() => editCreatureSheet({ ...actor, altitude: 1 }, { flySpeed: 0 }), /Land the creature/);
  assert.deepEqual(editCreatureSheet(actor, { flySpeed: 0 }), { flySpeed: 0 });
});

test('editing maximum HP preserves downed creatures and caps current HP', () => {
  const actor = makeCustomCreature({ hp: 10 });
  assert.deepEqual(editCreatureSheet(actor, { hp: 16 }), { maxHp: 16, hp: 16 });
  assert.deepEqual(editCreatureSheet({ ...actor, hp: 0 }, { hp: 16 }), { maxHp: 16, hp: 0 });
  assert.deepEqual(editCreatureSheet({ ...actor, hp: 8 }, { hp: 4 }), { maxHp: 4, hp: 4 });
});

test('configured creature spells use persisted slots, DM authority, and encounter action and reaction costs', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const act = (type, fields) => perform(state, dm, { type, ...fields });
  act('createPlayerAccount', { name: 'Observer' });
  const player = register(state, 'player', 'Observer').session;
  act('createMap', { name: 'Spell lab', width: 12, height: 10 });
  const mapId = state.maps.at(-1).id;
  act('activateMap', { mapId });
  perform(state, player, { type: 'createCharacter', name: 'Observer', classId: 'fighter' });
  act('updateActor', { actorId: player.characterId, x: 8, y: 7 });

  act('spawnActor', { mapId, x: 2, y: 2, kind: 'enemy', name: 'Mage', statBlock: {
    hp: 40, initiative: 60, abilities: { cha: 18 }, spellAbility: 'cha',
    spellIds: ['magic-missile', 'healing-word', 'light'], maxSlots: { 1: 3, 2: 1 },
    spellAttackOverride: 9, spellSaveDcOverride: 15,
  } });
  const mage = state.actors.at(-1);
  act('spawnActor', { mapId, x: 4, y: 2, kind: 'npc', name: 'Warden', statBlock: { hp: 100 } });
  const warden = state.actors.at(-1);
  act('editCreature', { actorId: warden.id, statBlock: { spellIds: ['shield'], maxSlots: { 1: 1 } } });
  const missile = { actorId: mage.id, targetId: warden.id, spellId: 'magic-missile' };
  const stats = prepareSpell(mage, warden, 'magic-missile', { holdOnly: true });
  assert.equal(stats.castModifier, 4);
  assert.equal(stats.attackBonus, 9);
  assert.equal(stats.saveDc, 15);
  assert.throws(() => perform(state, player, { type: 'cast', ...missile }), /your own character/);
  assert.throws(() => act('editCreature', { actorId: mage.id, statBlock: { spellIds: ['made-up'] } }), /creature spells/);
  assert.throws(() => act('editCreature', { actorId: mage.id, statBlock: { maxSlots: { 10: 1 } } }), /slot levels/);
  act('cast', { ...missile, slotLevel: 2 });
  assert.ok(warden.hp < warden.maxHp);
  assert.deepEqual(mage.slots, { 1: 3, 2: 0 });
  act('editCreature', { actorId: mage.id, statBlock: { speed: 35, maxSlots: { 1: 2, 2: 1 } } });
  assert.deepEqual(mage.slots, { 1: 2, 2: 0 });
  assert.equal(viewFor(state, player).actors.find(actor => actor.id === mage.id)?.spellIds, undefined);

  act('startCombat', { mapId, actorIds: [mage.id, warden.id, player.characterId] });
  const combat = state.encounters[mapId];
  assert.equal(combat.activeId, mage.id);
  assert.throws(() => act('cast', { actorId: warden.id, spellId: 'shield' }), /turn/);
  act('updateActor', { actorId: mage.id, hp: 10 });
  act('cast', { actorId: mage.id, targetId: mage.id, spellId: 'healing-word' });
  assert.equal(combat.bonus, false);
  assert.equal(combat.action, true);
  assert.equal(mage.slots[1], 1);
  assert.throws(() => act('cast', missile), /already expended a spell slot/);
  act('cast', { actorId: mage.id, targetId: mage.id, spellId: 'light' });
  assert.equal(combat.action, false);
  for (let turn = 0; turn < combat.order.length; turn++) act('endTurn', { mapId, actorId: combat.activeId });
  assert.equal(combat.activeId, mage.id);

  const oldHp = warden.hp;
  act('cast', missile);
  assert.equal(combat.reaction?.kind, 'shield');
  act('resolveReaction', { mapId, reactionId: combat.reaction.id, choice: 'use' });
  assert.equal(warden.hp, oldHp);
  assert.equal(warden.slots[1], 0);
  assert.equal(mage.slots[1], 0);
  assert.equal(combat.action, false);
  act('endCombat', { mapId });
  assert.throws(() => act('cast', missile), /no valid spell slot/);
});
