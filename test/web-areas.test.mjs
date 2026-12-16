import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, previewAreaSpell, previewMovement, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { planWeb } from '../src/web-area.mjs';
import { catalog } from '../src/rules.mjs';

function table() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 20, height: 16 });
  map.spawn = { x: 3, y: 4 };
  const annex = createMap({ id:'annex', name:'Annex', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, annex], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const mage = register(state, 'player', 'Mage').session;
  const ally = register(state, 'player', 'Ally').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  for (const seat of [mage, ally]) act(seat, 'createCharacter', { name: seat.name, classId: 'wizard' });
  const who = seat => state.actors.find(a => a.id === seat.characterId);
  Object.assign(who(mage), { spellIds: ['web', 'detect-magic', 'fireball'], slots: { 1: 1, 2: 4, 3: 2, 4: 1 }, maxSlots: { 1: 1, 2: 4, 3: 2, 4: 1 },
    heroicInspiration: false, sheetOverrides: { initiative: 100 } });
  Object.assign(who(ally), { x: 5, y: 4, heroicInspiration: false,
    spellIds: ['dispel-magic'], slots: { 3: 4, 4: 1 }, maxSlots: { 3: 4, 4: 1 },
    saveBonuses: { dex: -100 }, skillBonuses: { athletics: -100 } });
  const aim = { mapId: map.id, spellId: 'web', point: { x: 5, y: 4 } };
  const cast = (fields = {}, seat = mage) => act(seat, 'cast', { ...aim, actorId: seat.characterId, confirmArea: true, ...fields });
  const preview = (fields = {}, seat = mage) => previewAreaSpell(state, seat, { ...aim, actorId: seat.characterId, ...fields });
  const areas = (seat = dm) => viewFor(state, seat).spellAreas;
  const start = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  return { state, map, annex, dm, mage, ally, act, who, cast, preview, areas, start };
}

test('Web coats 16 floor cells and restrained creatures can spend an action to escape', () => {
  const { state, mage, ally, dm, cast, preview, areas, who, start, act } = table();
  assert.equal(preview().tiles.length, 16);
  start();
  cast();
  assert.equal(who(mage).slots[2], 3);
  assert.equal(areas()[0].remaining, 600);
  assert(!who(ally).conditions.includes('restrained'));
  act(mage, 'endTurn');
  const areaId = areas()[0].id;
  assert(who(ally).conditions.includes('restrained'));
  assert.deepEqual(viewFor(state, ally).webRestraints, [{ areaId, actorId: ally.characterId }]);
  assert.deepEqual(viewFor(state, mage).webRestraints, []);
  assert.equal(viewFor(state, dm).combat.movement, 0);
  act(ally, 'escapeWeb', { areaId });
  assert.equal(viewFor(state, dm).combat.action, false);
  assert(who(ally).conditions.includes('restrained'));
  assert.throws(() => act(ally, 'escapeWeb', { areaId }), { status: 409 });
  act(ally, 'endTurn');
  act(mage, 'endTurn');
  who(ally).skillBonuses.athletics = 100;
  act(ally, 'escapeWeb', { areaId });
  assert(!who(ally).conditions.includes('restrained'));
  assert(viewFor(state, dm).combat.movement > 0);
});

test('entry once per turn and difficult movement, followed by release on forced exit', () => {
  const { state, map, dm, mage, ally, cast, who, start, act } = table();
  Object.assign(who(ally), { x: 4, y: 4, saveBonuses: { dex: 100 } });
  start();
  cast();
  act(mage, 'endTurn');
  assert.equal(previewMovement(state, ally, { actorId: ally.characterId, x: 5, y: 4 }).cost, 10);
  act(ally, 'step', { dx: 1, dy: 0 });
  assert.equal(state.log.filter(entry => /avoids the strands/.test(entry.text)).length, 1);
  act(ally, 'step', { dx: -1, dy: 0 });
  who(ally).saveBonuses.dex = -100;
  act(ally, 'step', { dx: 1, dy: 0 });
  assert(!who(ally).conditions.includes('restrained'));
  act(ally, 'endTurn');
  act(mage, 'endTurn');
  assert(who(ally).conditions.includes('restrained'));
  act(dm, 'updateActor', { actorId: ally.characterId, mapId: map.id, x: 4, y: 4 });
  assert(!who(ally).conditions.includes('restrained'));
});

test('ending, replacing and breaking concentration preserve manual restraint and unrelated areas', () => {
  const { state, dm, mage, ally, act, cast, who, areas, start } = table();
  who(ally).conditions = ['restrained'];
  start();
  cast();
  act(mage, 'endTurn');
  assert.equal(viewFor(state, ally).webRestraints.length, 1);
  assert.throws(() => act(ally, 'endConcentration', { actorId: mage.characterId }), { status: 403 });
  act(mage, 'endConcentration');
  assert.equal(areas().length, 0);
  assert.equal(viewFor(state, ally).webRestraints.length, 0);
  assert(who(ally).conditions.includes('restrained'));

  act(dm, 'endCombat', { mapId: 'yard' });
  cast();
  who(mage).spellIds.push('grease');
  cast({ spellId: 'grease' });
  assert.deepEqual(areas().map(a => a.spellId), ['web', 'grease']);
  act(mage, 'cast', { spellId: 'detect-magic' });
  assert.deepEqual(areas().map(a => a.spellId), ['grease']);
  cast();
  who(mage).saveBonuses = { con: -100 };
  who(mage).temporaryHp = 6;
  act(dm, 'applyHazard', { actorId: mage.characterId, hazardId: 'fall', confirm: true });
  assert.deepEqual(areas().map(a => a.spellId), ['grease']);
  assert.equal(who(mage).concentration, undefined);
});

test('Web survives split scenes, reload and export, but does not disclose the caster or unseen cells', () => {
  const { state, dm, mage, ally, annex, map, cast, act, areas, who } = table();
  act(dm, 'setSceneVision', { mapId:map.id, enabled:true, ambient:'bright' });
  act(dm, 'updateActor', { actorId:ally.characterId, x:11, y:4 });
  for (let y = 0; y < map.height; y++) map.tiles[y][9] = 'wall';
  cast();
  assert.equal(areas(ally).length, 0);
  assert.equal(areas(mage)[0].sourceId, undefined);
  const previous = areas(mage);
  assert.deepEqual(viewFor(JSON.parse(JSON.stringify(state)), mage).spellAreas, previous);
  const archive = portableState(state);
  assert.equal(validatePortableState(archive, TILE_TYPES, assert), archive);
  act(dm, 'sendCharacters', { mapId:annex.id, actorIds:[mage.characterId] });
  assert.equal(who(mage).concentration, 'Web');
  assert.equal(areas(mage).length, 0);
  assert.equal(areas().length, 1);
  act(mage, 'endConcentration');
  assert.equal(areas().length, 0);
});

test('Dispel Magic targets the selected area and uses its original casting slot', () => {
  const { state, mage, ally, act, who, cast, preview, areas } = table();
  who(ally).abilities.int = 1;
  who(ally).exhaustion = 5;
  cast({ slotLevel: 4 });
  const areaId = areas()[0].id;
  const dispel = { spellId:'dispel-magic', areaId, slotLevel:3 };
  assert.deepEqual(preview(dispel, ally).choices.map(area => area.id), [areaId]);
  assert.throws(() => cast({ ...dispel, areaId: 'bogus' }, ally), /Choose a spell area to dispel/);
  assert.equal(who(ally).slots[3], 4);
  cast(dispel, ally);
  assert.equal(who(ally).slots[3], 3);
  assert.equal(areas().length, 1);
  assert.match(state.log.at(-1).text, /fails to dispel Web/);
  act(ally, 'cast', { spellId: 'dispel-magic', targetId: mage.characterId });
  assert.equal(areas().length, 1);
  assert.match(state.log.at(-1).text, /DM resolves its effect/);
  cast({ ...dispel, slotLevel:4 }, ally);
  assert.equal(areas().length, 0);
  assert.equal(who(mage).concentration, undefined);
  assert.equal(who(ally).slots[4], 0);
});

test('suspended Web has altitude, anchors on opposing walls and collapses at the next caster turn without them', () => {
  const { map, who, mage, ally, dm, preview, cast, areas, act, start } = table();
  const web = catalog.spells.find(spell => spell.id === 'web');
  const point = { x: 5, y: 4 };
  const data = { webPlacement: 'cube', webHeight: 1 };
  assert(preview(data).collapse);
  assert(preview(data).tiles.every(cell => cell.elevation >= 1));
  for (let x = 5; x < 9; x++) { map.tiles[3][x] = 'wall'; map.tiles[8][x] = 'wall'; }
  assert.equal(planWeb(map, who(mage), web, point, { placement: 'cube', height: 1 }).collapse, false);
  for (let x = 5; x < 9; x++) { map.tiles[3][x] = 'grass'; map.tiles[8][x] = 'grass'; }
  start();
  cast(data);
  assert.equal(areas()[0].remaining, 1);
  act(mage, 'endTurn');
  assert(!who(ally).conditions.includes('restrained'));
  act(ally, 'endTurn');
  assert.equal(areas(dm).length, 0);
  assert.equal(who(mage).concentration, undefined);
});

test('ignited Web deals damage at turn start and burns away one cell after a round', () => {
  const { dm, mage, ally, act, cast, start, areas, who } = table();
  start();
  cast();
  const { id: areaId } = areas()[0];
  const fields = { mapId:'yard', areaId, cell:{x:5,y:4,elevation:0} };
  assert.throws(() => act(ally, 'igniteWebCell', fields), { status: 403 });
  act(dm, 'igniteWebCell', fields);
  assert(areas(ally)[0].cells[0].burning);
  assert.equal(areas(ally)[0].cells[0].fire, undefined);
  const previousHp = who(ally).hp;
  act(mage,'endTurn');
  assert(previousHp - who(ally).hp >= 2 && previousHp - who(ally).hp <= 8);
  assert(who(ally).conditions.includes('restrained'));
  act(ally,'endTurn');
  assert.equal(areas()[0].cells.length, 15);
  assert(!who(ally).conditions.includes('restrained'));
});

test('Web is lightly obscured for sight-based detection and does not block normal vision', () => {
  const { state, mage, ally, who, cast } = table();
  who(ally).stealth = { mapId: 'yard', dc: 8 };
  who(mage).abilities.wis = 10;
  assert(viewFor(state, mage).actors.some(actor => actor.id === ally.characterId));
  cast();
  assert(!viewFor(state, mage).actors.some(actor => actor.id === ally.characterId));
  who(mage).senses = 'Blindsight 30 ft.';
  assert(viewFor(state, mage).actors.some(actor => actor.id === ally.characterId));
  who(mage).senses = '';
  delete who(ally).stealth;
  assert(viewFor(state, mage).actors.some(actor => actor.id === ally.characterId));
});

test('fire area spells ignite Web and incapacitating the caster removes the remaining cells', () => {
  const { dm, mage, ally, act, cast, areas } = table();
  act(dm, 'updateActor', { actorId: ally.characterId, x: 1, y: 1 });
  cast();
  cast({ spellId: 'fireball', point: { x: 9, y: 7 } });
  assert(areas()[0].cells.some(cell => cell.burning));
  act(dm, 'updateActor', { actorId: mage.characterId, conditions: ['incapacitated'] });
  assert.deepEqual(areas(), []);
});
