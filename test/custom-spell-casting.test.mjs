import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customRitualDuration, normalizeCustomSpell } from '../public/custom-spells.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { newCampaign, perform, previewAreaSpell, previewSelectedSpell, register, viewFor } from '../src/game.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';

const id = n => 'custom-spell-' + n.toString(16).padStart(32, '0');
const base = {
  id: id(1), name: 'Amber Repair', level: 1, school: 'abjuration', castingTime: '1 Action',
  target: 'self', range: 60, type: 'heal', diceCount: 1, die: 4, modifier: 4, upcastDice: 1,
  addModifier: false, components: ['V', 'M'], concentration: false, animation: 'heal',
};
const component = { name: 'Amber Pearl', quantity: 2, costGp: 25, consumed: true };
const ritual = { ...base, ritual: true, materialRequirement: component };
const sting = {
  ...base, id: id(2), name: 'Resonant Sting', target: 'enemy', type: 'damage', damageType: 'thunder',
  castingTime: '1 Reaction', reactionTrigger: 'damaged', materialRequirement: component,
};
const ward = {
  ...base, id: id(3), name: 'Watcher’s Ward', level: 0, castingTime: '1 Reaction', triggerRange: 30,
  reactionTrigger: 'spell-cast', components: ['S'], type: 'manual', concentration: true,
};

function setup() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 20, height: 16 });
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const ash = register(state, 'player', 'Ash').session;
  const elm = register(state, 'player', 'Elm').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const actor = seat => state.actors.find(a => a.id === seat.characterId);
  for (const [index, seat] of [ash, elm].entries()) {
    act(seat, 'createCharacter', { name: seat.name, classId: 'wizard', buildSheet: true,
      maxHp: 100, hp: 60, maxSlots: { 1: 3, 2: 2, 3: 1 }, slots: { 1: 3, 2: 2, 3: 1 },
      inventory: ['component-pouch'], currencies: { gp: 500 } });
    Object.assign(actor(seat), { x: 3 + 2 * index, y: 4, heroicInspiration: false,
      sheetOverrides: { initiative: index === 0 ? 50 : 0 } });
  }
  const spells = (seat, definitions, prepared = definitions.map(spell => spell.id)) => act(seat, 'editCharacter', {
    sheet: { customSpellDefinitions: definitions, knownSpellIds: definitions.map(spell => spell.id), spellIds: prepared },
  });
  const addMaterials = (seat, entries = ['Amber Pearl ×3']) => act(seat, 'editCharacter', { sheet: { customItems: entries } });
  const combat = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [ash.characterId, elm.characterId] });
  const log = (seat, spell) => viewFor(state, seat).log.filter(row => row.animation?.spellId === spell.id);
  return { map, state, dm, ash, elm, act, actor, spells, addMaterials, combat, log };
}

test('validates ritual and reaction timing and structured components while preserving old material notes', () => {
  assert.equal(normalizeCustomSpell({ ...base, material: 'an amber pearl' }).materialRequirement, undefined);
  assert.equal(normalizeCustomSpell({ ...base, materialRequirement: { name: '', consumed: false } }).materialRequirement.quantity, 1);
  assert.deepEqual(normalizeCustomSpell(ritual).materialRequirement, component);
  assert.equal(normalizeCustomSpell(ward).triggerRange, 30);
  for (const invalid of [
    { ...ritual, level: 0 }, { ...ritual, ritual: 'true' },
    { ...sting, ritual: true }, { ...sting, reactionTrigger: 'on-anything' }, { ...sting, targetCount: 2 },
    { ...ward, triggerRange: 0 }, { ...base, components: ['S'], materialRequirement: component },
    { ...ritual, materialRequirement: { ...component, name: '' } },
    { ...ritual, materialRequirement: { ...component, costGp: -1 } },
    { ...ritual, materialRequirement: { ...component, quantity: 101 } },
    { ...ritual, materialRequirement: { ...component, consumed: 'false' } },
  ]) assert.throws(() => normalizeCustomSpell(invalid));
});

test('a known ritual takes ten minutes, persists privately, casts at base level without a slot, and consumes once', () => {
  const { state, dm, ash, elm, act, actor, spells, addMaterials, log } = setup();
  spells(ash, [ritual], []);
  const caster = actor(ash);
  caster.slots[1] = 0;
  assert.throws(() => act(ash, 'beginSpellRitual', { spellId: ritual.id }), /Missing material/);
  addMaterials(ash);
  assert.throws(() => act(elm, 'beginSpellRitual', { actorId: caster.id, spellId: ritual.id }), { status: 403 });
  act(ash, 'beginSpellRitual', { spellId: ritual.id });
  const pending = caster.spellRitual;
  assert.equal(pending.readyAt - pending.startedAt, customRitualDuration);
  assert.deepEqual(caster.customItems, ['Amber Pearl ×3']);
  assert.equal(viewFor(state, elm).actors.find(a => a.id === caster.id).spellRitual, undefined);
  assert.throws(() => act(elm, 'advanceSpellRitual', { actorId: caster.id, ritualId: pending.id }), { status: 403 });
  assert.throws(() => act(ash, 'cast', { spellId: ritual.id, ritualId: pending.id }), /ten minutes/);
  assert.throws(() => act(ash, 'cast', { spellId: ritual.id }), /cancel your ritual/);
  assert.throws(() => spells(ash, [{ ...ritual, name: 'Changed' }]), /pending action/);
  const check = (ok, message) => assert.ok(ok, message);
  const restored = validatePortableState(portableState(state), TILE_TYPES, check);
  assert.deepEqual(restored.actors.find(a => a.id === caster.id).spellRitual, pending);
  const invalid = portableState(state);
  invalid.actors.find(a => a.id === caster.id).spellRitual.readyAt += 1;
  assert.throws(() => validatePortableState(invalid, TILE_TYPES, check), /pending ritual/);
  act(dm, 'advanceSpellRitual', { actorId: caster.id, ritualId: pending.id });
  assert.throws(() => act(ash, 'cast', { spellId: ritual.id, ritualId: pending.id, slotLevel: 2 }), /base level/);
  act(ash, 'cast', { spellId: ritual.id, ritualId: pending.id });
  assert.equal(caster.spellRitual, undefined);
  assert.equal(caster.concentration, undefined);
  assert.equal(caster.slots[2], 2);
  assert.equal(caster.gold, 500);
  assert.deepEqual(caster.customItems, ['Amber Pearl ×1']);
  assert.match(log(elm, ritual).at(-1).text, /\(ritual\)/);
  assert.equal(log(dm, ritual).at(-1).dice.groups[0].faces.length, 1);
  assert.throws(() => act(ash, 'cast', { spellId: ritual.id, ritualId: pending.id }), /unavailable/);
});

test('area and selected-target rituals use the usual previews and end when concentration or the scene is lost', () => {
  const { state, map, dm, ash, elm, act, actor, spells, combat } = setup();
  const area = { ...base, id: id(4), ritual: true, type: 'save', save: 'dex', saveSuccess: 'none',
    damageType: 'force', target: 'area', area: { type: 'sphere', size: 10 } };
  const selected = { ...base, id: id(5), ritual: true, target: 'ally', targetCount: 2 };
  spells(ash, [area, selected], []);
  const begin = spellId => {
    act(ash, 'beginSpellRitual', { spellId });
    return { spellId, ritualId: actor(ash).spellRitual.id };
  };
  let payload = { ...begin(area.id), point: { x: 5, y: 4 } };
  assert.throws(() => previewAreaSpell(state, ash, payload), /ten minutes/);
  act(dm, 'advanceSpellRitual', { actorId: ash.characterId, ritualId: payload.ritualId });
  const preview = previewAreaSpell(state, ash, payload);
  assert.ok(preview.tiles.length);
  act(ash, 'cast', { ...payload, confirmArea: true, previewRevision: preview.revision });
  payload = begin(selected.id);
  act(dm, 'advanceSpellRitual', { actorId: ash.characterId, ritualId: payload.ritualId });
  const chosen = previewSelectedSpell(state, ash, payload);
  act(ash, 'cast', { ...payload, previewRevision: chosen.revision, targetIds: [elm.characterId, ash.characterId] });
  assert.equal(actor(ash).slots[1], 3);
  begin(area.id);
  act(ash, 'endConcentration');
  assert.equal(actor(ash).spellRitual, undefined);
  begin(area.id);
  const annex = createMap({ id: 'annex', name: 'Annex', width: 12, height: 12 });
  state.maps.push(annex);
  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [ash.characterId] });
  assert.equal(actor(ash).spellRitual, undefined);
  act(dm, 'sendCharacters', { mapId: map.id, actorIds: [ash.characterId] });
  begin(area.id);
  combat();
  assert.equal(actor(ash).spellRitual, undefined);
  assert.throws(() => begin(area.id), /outside combat/);
});

test('enforced materials distinguish substitutes, catalog value, required inventory and consumption', () => {
  const { ash, act, actor, spells, addMaterials } = setup();
  const caster = actor(ash);
  const ordinary = { ...base, materialRequirement: { name: 'Vial', consumed: false } };
  const cast = () => act(ash, 'cast', { spellId: base.id, slotLevel: 1 });
  spells(ash, [ordinary]);
  cast();
  caster.inventory = ['crystal'];
  cast();
  caster.inventory = [];
  assert.throws(cast, /Missing material/);
  assert.equal(caster.slots[1], 1);
  caster.inventory = ['component-pouch', 'crystal'];
  spells(ash, [{ ...base, materialRequirement: { name: 'Crystal', costGp: 15, consumed: false } }]);
  assert.throws(cast, /worth 15 gp/);
  spells(ash, [{ ...base, materialRequirement: { name: 'Crystal', costGp: 10, consumed: true } }]);
  cast();
  assert.deepEqual(caster.inventory, ['component-pouch']);
  spells(ash, [ritual]);
  addMaterials(ash, ['Amber Pearl', 'amber pearl ×2']);
  assert.throws(cast, /no valid spell slot/);
  assert.deepEqual(caster.customItems, ['Amber Pearl', 'amber pearl ×2']);
});

test('a material cost commits once on Ready and is not charged again on release', () => {
  const { ash, act, actor, spells, addMaterials, combat, state } = setup();
  spells(ash, [ritual]);
  combat();
  assert.throws(() => act(ash, 'readyAction', { kind: 'spell', spellId: ritual.id, trigger: 'A light goes out' }), /Missing material/);
  assert.equal(viewFor(state, ash).combat.action, true);
  assert.equal(actor(ash).slots[1], 3);
  addMaterials(ash);
  act(ash, 'readyAction', { kind: 'spell', spellId: ritual.id, trigger: 'A light goes out' });
  const ready = viewFor(state, ash).combat.readyActions[ash.characterId];
  assert.deepEqual(actor(ash).customItems, ['Amber Pearl ×1']);
  act(ash, 'resolveReady', { choice: 'use', readyId: ready.id, confirmTrigger: true });
  assert.deepEqual(actor(ash).customItems, ['Amber Pearl ×1']);
  assert.equal(actor(ash).slots[1], 2);
});

test('damage opens a private reaction, revalidates costs and confirmation, and consumes the turn’s reaction exactly once', () => {
  const { state, dm, ash, elm, act, actor, spells, addMaterials, combat, log } = setup();
  const harm = { ...sting, id: id(6), castingTime: '1 Action', level: 0, components: ['S'], materialRequirement: undefined };
  spells(ash, [harm]);
  spells(elm, [sting]);
  addMaterials(elm, ['Amber Pearl ×2']);
  assert.throws(() => act(elm, 'cast', { spellId: sting.id, targetId: ash.characterId }), /reaction prompt/);
  combat();
  act(ash, 'cast', { spellId: harm.id, targetId: elm.characterId, confirmNonHostile: true });
  const prompt = viewFor(state, elm).combat.reaction;
  assert.deepEqual(prompt.options, [{ id: sting.id, level: 1, name: sting.name, targetName: 'Ash', warn: true }]);
  assert.equal(viewFor(state, ash).combat.reaction.options, undefined);
  const react = (seat, extra = {}) => act(seat, 'resolveReaction', { choice: 'use', reactionId: prompt.id, spellId: sting.id, ...extra });
  assert.throws(() => react(ash), { status: 403 });
  assert.throws(() => react(elm, { spellId: harm.id }), /from this reaction prompt/);
  assert.throws(() => react(elm), /Confirm before/);
  addMaterials(elm, []);
  assert.throws(() => react(elm, { confirmNonHostile: true }), /unavailable/);
  assert.equal(actor(elm).slots[1], 3);
  assert.equal(viewFor(state, dm).combat.reaction.id, prompt.id);
  addMaterials(elm, ['Amber Pearl ×2']);
  act(elm, 'editCharacter', { sheet: { pactMagic: { level: 2, current: 1, max: 1 } } });
  react(elm, { confirmNonHostile: true, slotLevel: 'pact' });
  assert.deepEqual(actor(elm).customItems, []);
  assert.equal(actor(elm).slots[1], 3);
  assert.equal(actor(elm).pactMagic.current, 0);
  assert.equal(viewFor(state, elm).combat.reaction, null);
  assert.equal(log(ash, sting).length, 1);
  assert.throws(() => react(elm, { confirmNonHostile: true }), /no longer pending/);
  act(ash, 'endTurn');
  act(elm, 'endTurn');
  act(ash, 'cast', { spellId: harm.id, targetId: elm.characterId, confirmNonHostile: true });
  assert.equal(viewFor(state, elm).combat.reaction, null);
});

test('a visible casting trigger allows a cantrip reaction, keeps Counterspell in the chain, and protects hidden casts', () => {
  const { state, dm, ash, elm, act, actor, spells, combat, log } = setup();
  const original = { ...base, type: 'manual' };
  spells(ash, [original]);
  spells(elm, [ward], [ward.id, 'counterspell']);
  combat();
  actor(ash).saveBonuses = { con: -40 };
  act(ash, 'cast', { spellId: original.id });
  const prompt = viewFor(state, elm).combat.reaction;
  assert.equal(prompt.trigger, 'spell-cast');
  assert.equal(prompt.spellId, undefined);
  assert.equal(log(elm, original).length, 0);
  act(elm, 'resolveReaction', { reactionId: prompt.id, choice: 'pass' });
  const counter = viewFor(state, elm).combat.reaction;
  assert.equal(counter.kind, 'counterspell');
  act(elm, 'resolveReaction', { reactionId: counter.id, choice: 'use' });
  assert.equal(actor(ash).slots[1], 3);
  act(ash, 'endTurn');
  act(elm, 'endTurn');
  actor(ash).hidden = true;
  act(ash, 'cast', { spellId: original.id });
  assert.equal(viewFor(state, elm).combat.reaction, null);
  act(dm, 'endCombat', { mapId: actor(ash).mapId });
  actor(ash).hidden = false;
  combat();
  act(ash, 'cast', { spellId: original.id });
  const next = viewFor(state, elm).combat.reaction;
  act(elm, 'resolveReaction', { reactionId: next.id, choice: 'use', spellId: ward.id });
  assert.equal(actor(elm).concentration, ward.name);
  assert.equal(actor(elm).slots[1], 3);
  assert.equal(viewFor(state, elm).combat.reaction, null);
  assert.equal(log(elm, ward).length, 1);
  assert.equal(log(elm, original).length, 1);
});
