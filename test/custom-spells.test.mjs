import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combatEffectFamily } from '../public/world-effects.mjs';
import { normalizeCustomSpells } from '../public/custom-spells.mjs';
import { newCampaign, perform, previewAttackCover, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';

const spellId = n => 'custom-spell-' + n.toString(16).padStart(32, '0');
const spark = {
  id: spellId(1), name: 'Amber Spark', level: 1, school: 'evocation', type: 'save',
  target: 'enemy', range: 30, castingTime: '1 Action', components: ['V', 'S'],
  concentration: false, animation: 'lightning', description: 'Private preparation notes',
  save: 'dex', fixedDc: 16, saveSuccess: 'half', diceCount: 1, die: 6, modifier: 8, upcastDice: 2, damageType: 'fire',
};
const mend = {
  ...spark, id: spellId(2), name: 'Mend Wounds', type: 'heal', target: 'self', range: 0, addModifier: true,
  modifier: 3, animation: 'heal', castingTime: '1 Bonus Action',
};

function table() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 20, height: 16 });
  map.spawn = { x: 3, y: 4 };
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const mage = register(state, 'player', 'Mage').session;
  const ally = register(state, 'player', 'Ally').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const actor = seat => state.actors.find(a => a.id === seat.characterId);
  act(mage, 'createCharacter', {
    name: 'Ash', buildSheet: true, classId: 'wizard',
    customSpells: ['Old ritual'], customSpellDefinitions: [spark, mend], knownSpellIds: [spark.id, mend.id], spellIds: [spark.id, mend.id],
    maxSlots: { 1: 2, 2: 2 }, maxHp: 50,
  });
  act(ally, 'createCharacter', { name: 'Elm', classId: 'wizard' });
  Object.assign(actor(mage), { x: 3, y: 4, sheetOverrides: { initiative: 60 }, heroicInspiration: false });
  Object.assign(actor(ally), { x: 5, y: 4, hp: 50, maxHp: 50, heroicInspiration: false });
  const cast = (fields = {}) => act(mage, 'cast', { spellId: spark.id, targetId: ally.characterId, confirmNonHostile: true, ...fields });
  const combat = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  return { state, dm, mage, ally, map, act, cast, actor, combat };
}

test('validates bounded definitions and discards unsupported mechanical fields', () => {
  const [spell] = normalizeCustomSpells([{ ...spark, area: { size: 250 }, classes: ['wizard'], ignoresPartialCover: true }]);
  assert.deepEqual(spell, spark);
  for (const patch of [
    { id: 'fireball' }, { level: 10 }, { range: 301 }, { castingTime: '1 Reaction' }, { type: 'area-save' },
    { components: ['X'] }, { save: 'luck' }, { fixedDc: 41 }, { diceCount: 13 },
    { die: 0 }, { upcastDice: 5 }, { modifier: '1d10000' }, { animation: '__proto__' }, { name: 'Bad\nName' },
  ]) assert.throws(() => normalizeCustomSpells([{ ...spark, ...patch }]));
  assert.throws(() => normalizeCustomSpells([spark, spark]), /unique/);
});

test('sheet creation and edits keep custom spells scoped, retain legacy notes, and survive a portable reload', () => {
  const { state, mage, ally, dm, actor, act } = table();
  const caster = actor(mage);
  assert.deepEqual(caster.knownSpellIds, [spark.id, mend.id]);
  assert.deepEqual(caster.customSpells, ['Old ritual']);
  assert.throws(() => act(ally, 'editCharacter', { actorId: caster.id, sheet: { customSpellDefinitions: [] } }), { status: 403 });
  assert.throws(() => act(ally, 'editCharacter', { sheet: { spellIds: [spark.id] } }), /valid prepared spells/);
  assert.throws(() => act(ally, 'cast', { spellId: spark.id, targetId: caster.id }), { status: 404 });
  act(dm, 'editCharacter', { actorId: caster.id, sheet: { customSpellDefinitions: [{ ...spark, name: 'Amber Thread' }] } });
  assert.deepEqual(caster.spellIds, [spark.id]);
  assert.deepEqual(caster.knownSpellIds, [spark.id]);
  const archive = portableState(state);
  const check = (value, message) => assert.ok(value, message);
  const loaded = validatePortableState(archive, TILE_TYPES, check);
  assert.equal(viewFor(loaded, mage).actors.find(a => a.id === caster.id).customSpellDefinitions[0].name, 'Amber Thread');
  assert.equal(viewFor(loaded, ally).actors.find(a => a.id === caster.id).customSpellDefinitions, undefined);
  assert.equal(viewFor(loaded, mage).actors.find(a => a.id === caster.id).customSpells[0], 'Old ritual');
  loaded.actors.find(a => a.id === caster.id).customSpellDefinitions = [];
  assert.throws(() => validatePortableState(loaded, TILE_TYPES, check), /unknown definition/);
});

test('validates targets and cover before spending a slot, then rolls upcast damage using the saved DC and damage type', () => {
  const { state, dm, mage, ally, map, actor, act, cast } = table();
  const caster = actor(mage);
  const target = actor(ally);
  assert.throws(() => cast({ targetId: undefined }), /Choose a creature/);
  assert.throws(() => cast({ confirmNonHostile: undefined }), /Confirm/);
  target.x = 15;
  assert.throws(() => cast(), /out of range/);
  target.x = 5;
  map.tiles[4][4] = 'wall';
  assert.throws(() => cast(), /Total cover/);
  assert.equal(previewAttackCover(state, mage, { spellId: spark.id, targetId: target.id }).cover, 'total');
  map.tiles[4][4] = 'grass';
  target.saveBonuses = { dex: 60 };
  target.resistances = ['fire'];
  assert.equal(caster.slots[2], 2);
  cast({ slotLevel: 2, fixedDc: 40, damageType: 'force', diceCount: 99 });
  const entry = viewFor(state, dm).log.find(row => row.animation?.spellId === spark.id);
  assert.equal(caster.slots[2], 1);
  assert.equal(entry.dice.outcome, 'success');
  assert.match(entry.dice.summary, /DC 16/);
  const damage = entry.dice.groups.find(group => group.label === 'Damage · fire');
  assert.equal(damage.faces.length, 3);
  assert.equal(50 - target.hp, Math.floor((damage.faces.reduce((total, face) => total + face, 8)) / 4));
  assert.equal(combatEffectFamily(entry.animation), 'lightning');
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  map.tiles[4][4] = 'wall';
  assert.throws(() => cast(), { status: 404 });
  assert.equal(caster.slots[2], 1);
});

test('a custom bonus spell uses Pact Magic, heals with upcasting, and leaves the action available', () => {
  const { dm, mage, ally, map, state, actor, act, cast, combat } = table();
  const caster = actor(mage);
  caster.hp = 20;
  act(dm, 'editCharacter', { actorId: caster.id, sheet: { pactMagic: { level: 2, current: 1, max: 1 } } });
  combat();
  assert.throws(() => cast({ spellId: mend.id, slotLevel: 'pact' }), /only the caster/);
  cast({ spellId: mend.id, targetId: undefined, slotLevel: 'pact' });
  const view = viewFor(state, mage);
  assert.equal(caster.pactMagic.current, 0);
  assert.equal(caster.slots[2], 2);
  assert.equal(view.combat.bonus, false);
  assert.equal(view.combat.action, true);
  const entry = view.log.find(row => row.animation?.spellId === mend.id);
  assert.equal(entry.dice.groups[0].faces.length, 3);
  assert(caster.hp > 20);
  assert.throws(() => cast(), /already expended a spell slot/);
  act(dm, 'endCombat', { mapId: map.id });
  act(mage, 'editCharacter', { sheet: { spellIds: [mend.id] } });
  assert.throws(() => cast({ targetId: ally.characterId }), /not available/);
});

test('a held spell spends its slot once and prevents the definition changing before release', () => {
  const { mage, ally, state, actor, act, combat } = table();
  combat();
  act(mage, 'readyAction', { kind: 'spell', spellId: spark.id, slotLevel: 1, trigger: 'Elm speaks' });
  const ready = viewFor(state, mage).combat.readyActions[mage.characterId];
  assert.equal(actor(mage).slots[1], 1);
  assert.throws(() => act(mage, 'editCharacter', { sheet: { customSpellDefinitions: [mend] } }), /pending action/);
  act(mage, 'resolveReady', { readyId: ready.id, choice: 'use', confirmTrigger: true, targetId: ally.characterId, confirmNonHostile: true });
  assert.equal(actor(mage).slots[1], 1);
  assert(viewFor(state, mage).log.some(row => row.animation?.spellId === spark.id));
  act(mage, 'editCharacter', { sheet: { customSpellDefinitions: [mend] } });
  assert.deepEqual(actor(mage).spellIds, [mend.id]);
});

test('authorized seats receive one committed cast animation; hidden or separate scenes receive no cast details', () => {
  const { state, map, mage, ally, dm, actor, act, cast } = table();
  cast();
  const events = seat => viewFor(state, seat).log.filter(row => row.animation?.spellId === spark.id);
  assert.equal(events(mage).length, 1);
  assert.deepEqual(events(ally), events(mage));
  assert(!JSON.stringify(events(ally)).includes(spark.description));
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  map.tiles[4][4] = 'wall';
  assert.equal(events(ally).length, 0);
  assert(!JSON.stringify(viewFor(state, ally).log).includes(spark.name));
  assert.equal(events(dm).length, 1);
  const annex = createMap({ id: 'annex', name: 'Annex', width: 12, height: 12 });
  state.maps.push(annex);
  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [ally.characterId] });
  assert.equal(events(ally).length, 0);
  assert.equal(viewFor(state, mage).mapId, map.id);
});

test('Counterspell can interrupt a custom cast before any damage or animation and return its slot', () => {
  const { state, mage, ally, dm, actor, act, combat, cast } = table();
  actor(mage).saveBonuses = { con: -30 };
  act(dm, 'editCharacter', { actorId: ally.characterId, sheet: { spellIds: ['counterspell'], maxSlots: { 3: 1 }, slots: { 3: 1 } } });
  combat();
  cast({ slotLevel: 1 });
  const pending = viewFor(state, ally).combat.reaction;
  assert.equal(pending.kind, 'counterspell');
  assert.equal(actor(mage).slots[1], 1);
  assert.equal(actor(ally).hp, 50);
  assert.throws(() => act(mage, 'editCharacter', { sheet: { customSpellDefinitions: [{ ...spark, name: 'Changed' }, mend] } }), /pending action/);
  act(ally, 'resolveReaction', { reactionId: pending.id, choice: 'use' });
  const view = viewFor(state, mage);
  assert.equal(actor(mage).slots[1], 2);
  assert.equal(view.combat.action, false);
  assert.equal(actor(ally).hp, 50);
  assert(!view.log.some(row => row.animation?.spellId === spark.id));
});

test('a custom attack uses the engine hit roll and critical dice, and a manual cast tracks concentration', () => {
  const { state, mage, ally, actor, act, cast } = table();
  const attack = { ...spark, level: 0, type: 'attack', attackMode: 'ranged' };
  const manual = { ...spark, id: spellId(3), name: 'Read the Air', type: 'manual', target: 'self', concentration: true };
  act(mage, 'editCharacter', { sheet: { customSpellDefinitions: [attack, manual], spellIds: [attack.id, manual.id] } });
  cast();
  const entry = viewFor(state, mage).log.find(row => row.animation?.spellId === attack.id);
  const check = entry.dice.groups.find(group => group.label === 'Attack');
  const damage = entry.dice.groups.find(group => group.label === 'Damage · fire');
  assert.equal(entry.dice.attack.checkTotal, check.faces[0] + (check.modifier ?? 0));
  assert.equal(Boolean(damage), entry.dice.attack.hit);
  if (damage) assert.equal(damage.faces.length, entry.animation.critical ? 2 : 1);
  assert.equal(actor(mage).slots[1], 2);
  cast({ spellId: manual.id, targetId: undefined });
  assert.equal(actor(mage).slots[1], 1);
  assert.equal(actor(mage).concentration, manual.name);
  assert(viewFor(state, mage).log.some(row => row.animation?.spellId === manual.id && /DM resolves/.test(row.text)));
});
