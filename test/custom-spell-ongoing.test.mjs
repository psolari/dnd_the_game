import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeCustomSpell } from '../public/custom-spells.mjs';
import { newCampaign, perform, previewAreaSpell, previewMovement, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { withGameplayDice } from '../src/gameplay-dice.mjs';

const bind = {
  id: 'custom-spell-00000000000000000000000000000008', name: 'Frostbind', type: 'save', target: 'enemy', level: 1,
  school: 'evocation', range: 40, castingTime: '1 Action', save: 'con', fixedDc: 16, saveSuccess: 'none',
  diceCount: 0, die: 6, modifier: 0, upcastDice: 0, damageType: 'cold',
  concentration: true, components: ['V', 'S'], animation: 'cold', description: 'Hidden preparation notes.',
  ongoing: { kind: 'condition', rounds: 2, condition: 'restrained' },
};
const zone = {
  ...bind, target: 'area', area: { type: 'square', size: 10 },
  ongoing: { kind: 'zone', rounds: 2, difficult: true, condition: 'poisoned' },
};

function table(definition = bind) {
  const map = createMap({ id: 'yard', name: 'Yard', width: 16, height: 14 });
  const annex = createMap({ id: 'annex', name: 'Annex', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, annex], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'DM').session;
  const mage = register(state, 'player', 'Mage').session;
  const target = register(state, 'player', 'Target').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const actor = seat => state.actors.find(a => a.id === seat.characterId);
  act(mage, 'createCharacter', {
    name: 'Ash', classId: 'wizard', buildSheet: true, customSpellDefinitions: [definition],
    spellIds: [bind.id], knownSpellIds: [bind.id], maxSlots: { 1: 4, 2: 2, 4: 2 }, maxHp: 90,
  });
  act(target, 'createCharacter', { name: 'Elm', classId: 'wizard' });
  Object.assign(actor(mage), { x: 3, y: 5, heroicInspiration: false, sheetOverrides: { initiative: 60 } });
  Object.assign(actor(target), { x: 6, y: 5, hp: 80, maxHp: 80, heroicInspiration: false, saveBonuses: { con: -50 } });
  const cast = (fields = {}) => act(mage, 'cast', { spellId: bind.id,
    ...(definition.target === 'area' ? { point: { x: 6, y: 5 }, confirmArea: true, previewRevision: state.revision }
      : { targetId: target.characterId, confirmNonHostile: true }), ...fields });
  const preview = (fields = {}) => previewAreaSpell(state, mage, { spellId: bind.id, point: { x: 6, y: 5 }, ...fields });
  const combat = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, target.characterId] });
  const condition = seat => viewFor(state, seat).spellConditions;
  const areas = seat => viewFor(state, seat).spellAreas;
  return { state, map, annex, dm, mage, target, act, actor, cast, preview, combat, condition, areas };
}

test('ongoing effects validate the condition, bounds, shapes and legacy definitions', () => {
  assert.deepEqual(normalizeCustomSpell(bind).ongoing, bind.ongoing);
  assert.deepEqual(normalizeCustomSpell(zone).ongoing, zone.ongoing);
  assert.equal(normalizeCustomSpell(zone).diceCount, undefined);
  assert.equal(normalizeCustomSpell({ ...bind, diceCount: 1, ongoing: undefined }).ongoing, undefined);
  for (const ongoing of [
    { kind: 'condition', condition: 'grappled', rounds: 1 },
    { kind: 'condition', condition: 'prone', rounds: 601 },
    { kind: 'condition', condition: 'prone', rounds: 0 },
    { kind: 'zone', condition: 'prone', rounds: 5, difficult: false },
  ]) assert.throws(() => normalizeCustomSpell({ ...bind, ongoing }));
  assert.throws(() => normalizeCustomSpell({ ...zone, ongoing: { ...zone.ongoing, difficult: false, condition: '' } }), /difficult terrain/);
});

test('a condition-only save respects success and immunity, lasts two caster rounds, and spends its slot once', () => {
  const { state, dm, mage, target, act, actor, cast, combat, condition } = table();
  actor(target).saveBonuses = { con: 50 };
  cast();
  assert.deepEqual(condition(target), []);
  assert.equal(actor(mage).concentration, undefined);
  actor(target).saveBonuses = { con: -50 };
  actor(target).conditionImmunities = ['restrained'];
  cast();
  assert.deepEqual(condition(target), []);
  delete actor(target).conditionImmunities;
  combat();
  cast();
  assert.equal(actor(target).hp, 80);
  assert(actor(target).conditions.includes('restrained'));
  assert.equal(actor(mage).slots[1], 1);
  assert.equal(actor(mage).concentration, bind.name);
  assert.deepEqual(condition(mage), []);
  assert.deepEqual(condition(target), [{ targetId: target.characterId, condition: 'restrained', remaining: 2 }]);
  assert.throws(() => act(target, 'advanceSpellCondition', { effectId: state.timedConditions[0].id }), { status: 403 });
  assert.throws(() => act(dm, 'advanceSpellCondition', { effectId: state.timedConditions[0].id }), { status: 409 });
  for (let remaining = 1; remaining >= 0; remaining--) {
    act(mage, 'endTurn');
    act(target, 'endTurn');
    assert.equal(condition(target)[0]?.remaining ?? 0, remaining);
  }
  assert.equal(actor(mage).concentration, undefined);
  assert(!actor(target).conditions.includes('restrained'));
});

test('an attack applies a condition on hit, survives an export, and concentration loss preserves a manual condition', () => {
  const { state, mage, target, dm, actor, act, cast } = table({ ...bind, type: 'attack', attackMode: 'ranged', diceCount: 1 });
  function shot(natural) {
    withGameplayDice((_actor, label, signature, roll) => {
      if (label !== 'Attack') return roll();
      const [, modifier] = signature;
      return { natural, total: natural + modifier, modifier, rolls: [natural],
        diceGroups: [{ sides: 20, faces: [natural], kept: 0, modifier, label }] };
    }, Date.now(), () => cast());
  }
  shot(1);
  assert.deepEqual(state.timedConditions ?? [], []);
  actor(target).conditions = ['restrained'];
  shot(20);
  assert.equal(state.timedConditions[0].manualBefore, true);
  const saved = validatePortableState(portableState(state), TILE_TYPES, assert.ok);
  assert.equal(saved.timedConditions[0].spellEffect.name, bind.name);
  assert.equal(saved.timedConditions[0].remaining, 2);
  act(dm, 'updateActor', { actorId: mage.characterId, conditions: ['incapacitated'] });
  assert.deepEqual(state.timedConditions, []);
  assert(actor(target).conditions.includes('restrained'));
  assert.equal(actor(mage).concentration, undefined);
});

test('mixed results in a condition-only instantaneous area leave only the failed saves affected', () => {
  const instant = { ...bind, target: 'area', area: zone.area };
  const { state, mage, target, dm, map, actor, act, cast, condition } = table(instant);
  act(dm, 'spawnActor', { mapId: map.id, kind: 'enemy', x: 7, y: 5, name: 'Hidden Wolf', hidden: true });
  const wolf = state.actors.at(-1);
  wolf.saveBonuses = { con: 50 };
  cast();
  assert(actor(target).conditions.includes('restrained'));
  assert(!wolf.conditions.includes('restrained'));
  assert(!JSON.stringify(viewFor(state, mage).log).includes('Hidden Wolf'));
  const offMap = { x: 11, y: 9 };
  cast({ point: offMap });
  const entry = viewFor(state, mage).log.filter(row => row.animation?.spellId === bind.id).at(-1);
  assert(entry);
  assert.equal(entry.dice, undefined);
  assert.equal(condition(target).length, 1);
});

test('persistent terrain applies saves on cast and entry, clears on exit, and appears only in the same scene', () => {
  const { state, mage, target, dm, map, annex, actor, act, cast, preview, areas, condition } = table(zone);
  assert.equal(preview().tiles.length, 4);
  cast();
  assert.equal(areas(dm).length, 1);
  const publicArea = areas(target)[0];
  assert.equal(publicArea.name, bind.name);
  assert.equal(publicArea.sourceId, undefined);
  assert.equal(publicArea.saveDc, undefined);
  assert(!JSON.stringify(publicArea).includes(bind.description));
  assert(actor(target).conditions.includes('poisoned'));
  assert.equal(condition(target)[0].remaining, null);
  assert.deepEqual(viewFor(state, target).webRestraints, []);
  act(target, 'move', { x: 8, y: 5 });
  assert(!actor(target).conditions.includes('poisoned'));
  act(target, 'step', { dx: -1, dy: 0 });
  assert(actor(target).conditions.includes('poisoned'));
  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [target.characterId] });
  assert.deepEqual(areas(target), []);
  assert.deepEqual(condition(target), []);
  assert.equal(areas(mage)[0].cells.length, 4);
});

test('the persisted area keeps its cast configuration after editing and can be dispelled from its footprint', () => {
  const { state, mage, target, actor, act, areas, cast, dm, map } = table(zone);
  cast({ slotLevel: 2 });
  act(mage, 'editCharacter', { sheet: { customSpellDefinitions: [] } });
  const record = validatePortableState(portableState(state), TILE_TYPES, assert.ok);
  assert.equal(record.spellAreas[0].custom.name, bind.name);
  assert.equal(record.spellAreas[0].custom.condition, 'poisoned');
  assert.equal(record.spellAreas[0].slot, 2);
  act(target, 'editCharacter', { sheet: { spellIds: ['dispel-magic'], maxSlots: { 3: 1 }, slots: { 3: 1 } } });
  const point = { x: 6, y: 5 };
  const selection = previewAreaSpell(state, target, { spellId: 'dispel-magic', point });
  assert.equal(selection.choices[0].name, bind.name);
  act(target, 'cast', { spellId: 'dispel-magic', point, areaId: selection.choices[0].id, confirmArea: true });
  assert.deepEqual(areas(dm), []);
  assert.deepEqual(state.timedConditions, []);
  assert(!actor(target).conditions.includes('poisoned'));
  assert.equal(actor(mage).concentration, undefined);
});

test('terrain-only areas change movement costs and age together with timed conditions under DM control', () => {
  const { state, mage, target, dm, actor, act, areas, combat, cast, map } = table({
    ...zone, concentration: false, ongoing: { ...zone.ongoing, condition: '' },
  });
  cast();
  assert.equal(areas(dm)[0].remaining, 2);
  assert.deepEqual(state.timedConditions ?? [], []);
  combat();
  const path = previewMovement(state, mage, { x: 6, y: 6 });
  assert.equal(path.difficult, 5);
  assert.equal(path.cost, 20);
  act(mage, 'endTurn');
  act(target, 'endTurn');
  assert.equal(areas(dm)[0].remaining, 1);
  act(dm, 'endCombat', { mapId: map.id });
  const id = areas(dm)[0].id;
  act(dm, 'resolveSpellArea', { areaId: id, mapId: map.id, choice: 'advance' });
  assert.deepEqual(areas(dm), []);
});

test('creature dispelling uses the original slot and free-roam DM duration advance clears the last condition', () => {
  const { state, mage, target, dm, actor, act, cast, condition } = table();
  cast({ slotLevel: 4 });
  act(target, 'editCharacter', { sheet: { spellIds: ['dispel-magic'], maxSlots: { 3: 2 }, slots: { 3: 2 } } });
  const dispel = () => act(target, 'cast', { spellId: 'dispel-magic', targetId: target.characterId });
  const forced = (natural, action) => withGameplayDice((_actor, _label, signature, generate) => {
    if (signature[0] !== 'd20') return generate();
    const [, modifier] = signature;
    return { natural, total: natural + modifier, modifier, rolls: [natural], diceGroups: [{ sides: 20, faces: [natural], kept: 0, modifier }] };
  }, Date.now(), action);
  forced(1, dispel);
  assert.equal(condition(target).length, 1);
  forced(20, dispel);
  assert.equal(condition(target).length, 0);
  assert.equal(actor(mage).concentration, undefined);
  cast();
  const effectId = state.timedConditions[0].id;
  act(dm, 'advanceSpellCondition', { effectId });
  assert.equal(condition(target)[0].remaining, 1);
  act(dm, 'advanceSpellCondition', { effectId });
  assert.deepEqual(condition(target), []);
  assert.equal(actor(mage).concentration, undefined);
});
