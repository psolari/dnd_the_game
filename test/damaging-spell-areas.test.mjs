import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { newCampaign, perform, previewAreaSpell, previewMovementRange, register, viewFor } from '../src/game.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';

function setup() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 24, height: 16 });
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const mage = register(state, 'player', 'Mage').session;
  const ally = register(state, 'player', 'Ally').session;
  const spare = register(state, 'player', 'Spare').session;
  const act = (seat, type, data = {}) => perform(state, seat, { type, ...data });
  for (const seat of [mage, ally, spare]) act(seat, 'createCharacter', { name: seat.name, classId: 'wizard' });
  const who = seat => state.actors.find(actor => actor.id === seat.characterId);
  Object.assign(who(mage), { x: 3, y: 4, spellIds: ['wall-of-fire', 'spirit-guardians', 'dispel-magic'],
    slots: { 3: 3, 4: 3, 5: 3 }, sheetOverrides: { initiative: 90 }, heroicInspiration: false });
  Object.assign(who(ally), { x: 6, y: 5, hp: 140, maxHp: 140, saveBonuses: { dex: -100, wis: -100 },
    sheetOverrides: { initiative: 50 }, heroicInspiration: false });
  Object.assign(who(spare), { x: 7, y: 6, hp: 140, maxHp: 140, spellIds: ['dispel-magic'], slots: { 5: 1 }, heroicInspiration: false });
  const preview = (seat, spellId, data) => previewAreaSpell(state, seat, { spellId, ...data });
  const cast = (spellId, data = {}, seat = mage) => act(seat, 'cast', { spellId, confirmArea: true, previewRevision: state.revision, ...data });
  const combat = () => act(dm, 'startCombat', { actorIds: [mage.characterId, ally.characterId, spare.characterId] });
  const hits = (name, seat) => state.log.filter(row => row.text.startsWith(who(seat).name + ' takes ') && row.text.includes(name));
  return { map, state, dm, mage, ally, spare, who, act, preview, cast, combat, hits };
}

test('a straight fire wall checks placement, scales initial saves and blocks sight without blocking movement', () => {
  const { state, map, dm, mage, ally, spare, who, act, preview, cast, hits } = setup();
  const wall = { point: { x: 5, y: 5 }, wall: { form: 'line', direction: 'east', side: 'right', length: 20 }, slotLevel: 5 };
  const placement = preview(mage, 'wall-of-fire', wall);
  assert.equal(placement.tiles.length, 4);
  assert(placement.hotTiles.length > 0 && placement.hotTiles.every(tile => tile.y > 5));
  assert.throws(() => cast('wall-of-fire', { ...wall, wall: { ...wall.wall, length: 65 } }), /valid wall/);
  assert.equal(who(mage).slots[5], 3);
  cast('wall-of-fire', wall);
  const [initial] = hits('Wall of Fire', ally);
  assert.match(initial.dice.summary, /Save failed/);
  assert.equal(initial.dice.groups.find(group => group.label === 'Damage').faces.length, 6);
  assert.equal(who(mage).slots[5], 2);
  assert(!viewFor(state, mage).actors.some(actor => actor.id === spare.characterId));
  assert(viewFor(state, dm).spellAreas[0].cells.length === 4);
  assert.equal(viewFor(state, mage).spellAreas[0].wall, undefined);
  act(ally, 'step', { dx: 0, dy: -1 });
  act(ally, 'step', { dx: 0, dy: 1 });
  assert.equal(who(ally).y, 5);
  assert.equal(hits('Wall of Fire', ally).length, 2);
  act(mage, 'endConcentration');
  assert.deepEqual(state.spellAreas, []);
  assert(viewFor(state, mage).actors.some(actor => actor.id === spare.characterId));
  assert.equal(map.tiles[5][6], 'grass');
});

test('the wall harms only its chosen side at turn end and can be dispelled at an exposed edge', () => {
  const { state, mage, ally, spare, who, act, preview, cast, combat, hits } = setup();
  who(ally).y = 4;
  combat();
  cast('wall-of-fire', { point: { x: 5, y: 5 }, wall: { form: 'line', direction: 'east', side: 'right', length: 20 } });
  act(mage, 'endTurn');
  act(ally, 'endTurn');
  act(spare, 'endTurn');
  assert.equal(hits('Wall of Fire', ally).length, 0);
  assert.equal(hits('Wall of Fire', spare).length, 1);
  assert.match(hits('Wall of Fire', spare)[0].dice.summary, /^\d+ damage$/);
  const point = { x: 5, y: 5 };
  assert.equal(preview(mage, 'dispel-magic', { point }).choices[0].id, state.spellAreas[0].id);
  cast('dispel-magic', { point, areaId: state.spellAreas[0].id, slotLevel: 4 });
  assert.deepEqual(state.spellAreas, []);
});

test('Spirit Guardians follows its caster, protects designated creatures and saves only once per turn', () => {
  const { state, mage, ally, spare, who, act, preview, cast, combat, hits } = setup();
  who(spare).x = 4; who(spare).y = 5;
  who(ally).x = 8;
  combat();
  assert(preview(mage, 'spirit-guardians', {}).tiles.length);
  cast('spirit-guardians', { guardianExempt: [spare.characterId], guardianDamage: 'necrotic', slotLevel: 4 });
  assert.equal(hits('Spirit Guardians', ally).length, 0);
  act(mage, 'step', { dx: 1, dy: 0 });
  act(mage, 'step', { dx: 1, dy: 0 });
  assert.equal(hits('Spirit Guardians', ally).length, 1);
  assert.match(hits('Spirit Guardians', ally)[0].text, /necrotic/);
  assert.equal(hits('Spirit Guardians', spare).length, 0);
  assert.equal(who(ally).guardianSlow, true);
  assert.equal(who(spare).guardianSlow, undefined);
  assert.equal(previewMovementRange(state, ally, {}).remaining, 15);
  assert.equal(viewFor(state, ally).spellAreas[0].guardians, undefined);
  act(mage, 'endTurn');
  act(ally, 'endTurn');
  assert.equal(hits('Spirit Guardians', ally).length, 2);
  act(mage, 'endConcentration');
  assert.equal(who(ally).guardianSlow, undefined);
});

test('ring placement and both damage-area schemas survive portable saves', () => {
  const { state, dm, mage, ally, cast, act } = setup();
  const check = (test, message) => assert.ok(test, message);
  cast('wall-of-fire', { point: { x: 8, y: 4 }, wall: { form: 'ring', side: 'inside', length: 20 } });
  assert(state.spellAreas[0].cells.length > 8);
  assert(!state.spellAreas[0].cells.some(p => p.x === 8 && p.y === 4));
  validatePortableState(portableState(state), TILE_TYPES, check);
  act(mage, 'endConcentration');
  cast('spirit-guardians', { guardianExempt: [ally.characterId] });
  const save = validatePortableState(portableState(state), TILE_TYPES, check);
  assert.equal(viewFor(save, dm).spellAreas[0].spellId, 'spirit-guardians');
  const broken = portableState(state);
  broken.spellAreas[0].guardians.damageType = 'force';
  assert.throws(() => validatePortableState(broken, TILE_TYPES, check), /Invalid Spirit Guardians/);
});
