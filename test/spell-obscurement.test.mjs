import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, previewAreaSpell, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { difficultSpellTiles } from '../src/persistent-spell-areas.mjs';
import { SIGHT, visibleTo } from '../src/vision.mjs';

function table() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 24, height: 16 });
  const annex = createMap({ id: 'annex', name: 'Annex', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, annex], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const mage = register(state, 'player', 'Mage').session;
  const ally = register(state, 'player', 'Ally').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  for (const seat of [mage, ally]) act(seat, 'createCharacter', { name: seat.name, classId: 'wizard' });
  const who = seat => state.actors.find(actor => actor.id === seat.characterId);
  const fields = { spellIds: ['darkness', 'fog-cloud', 'dispel-magic'], slots: { 1: 3, 2: 3, 3: 3, 4: 3 }, heroicInspiration: false };
  Object.assign(who(mage), fields, { x: 3, y: 4, slots: { ...fields.slots }, sheetOverrides: { initiative: 60 } });
  Object.assign(who(ally), fields, { x: 10, y: 4, slots: { ...fields.slots }, ancestryId: 'dwarf' });
  const position = (seat, x, y) => act(dm, 'updateActor', { actorId: seat.characterId, x, y });
  const senses = (seat, senses) => act(seat, 'editCharacter', { sheet: { senses } });
  const request = (spellId, options) => ({ mapId: map.id, spellId, point: { x: 8, y: 4 }, ...options });
  const preview = (spellId, options, seat = mage) => previewAreaSpell(state, seat, request(spellId, options));
  const cast = (spellId, options, seat = mage) => act(seat, 'cast', {
    ...request(spellId, options), confirmArea: true, previewRevision: state.revision,
  });
  const view = seat => viewFor(state, seat);
  const actorSeen = (seat, other) => view(seat).actors.some(actor => actor.id === other.characterId);
  const start = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  const beginVision = () => act(dm, 'setSceneVision', { enabled: true, ambient: 'bright', remember: false });
  return { state, map, annex, dm, mage, ally, act, who, position, senses, preview, cast, view, actorSeen, start, beginVision };
}

test('magical Darkness blocks ordinary light and darkvision, including a line through the area with both creatures outside', () => {
  const { state, map, dm, mage, ally, act, who, position, senses, preview, cast, view, actorSeen } = table();
  const lamp = { id: 'ordinary-lamp', type: 'lantern', x: 8, y: 3, lit: true };
  map.objects.push(lamp);
  assert(actorSeen(mage, ally));
  assert.equal(preview('darkness').radius, 15);
  assert.equal(preview('darkness', { slotLevel: 4 }).radius, 15);
  cast('darkness');
  assert.equal(who(mage).concentration, 'Darkness');
  assert.equal(view(ally).maps[0].obscuredBy, 'darkness');
  assert.equal(view(mage).maps[0].vision.enabled, false, 'spell obscuration applies with ordinary scene line of sight off');
  assert(!actorSeen(mage, ally));
  assert(!actorSeen(ally, mage));
  assert(!view(mage).maps[0].objects.some(object => object.id === lamp.id));
  assert.equal(difficultSpellTiles(state, map).size, 0);
  assert.equal(view(dm).spellAreas[0].remaining, 100);
  assert.equal(view(dm).spellAreas[0].radius, 15);
  assert(view(mage).spellAreas[0].cells.every(cell => cell.x < 8));
  assert(view(dm).spellAreas[0].cells.some(cell => cell.x >= 8));
  for (const key of ['obscurement', 'radius', 'sourceId', 'remaining']) assert.equal(view(mage).spellAreas[0][key], undefined);

  position(ally, 13, 4);
  assert(!actorSeen(mage, ally), 'the sphere blocks a line that continues past it');
  senses(ally, "Devil’s Sight 60 ft");
  assert(actorSeen(ally, mage));
  assert(!actorSeen(mage, ally));
  senses(mage, 'Truesight 60 ft.');
  assert(actorSeen(mage, ally));
  senses(mage, 'Truesight 30 ft.');
  assert(!actorSeen(mage, ally));
  act(mage, 'endConcentration');
  assert(actorSeen(mage, ally));
  assert.equal(view(mage).maps[0].visibility, undefined);
});

test('upcast Fog Cloud blocks truesight, allows nearby blindsight, and conceals airborne creatures inside its volume', () => {
  const { state, map, dm, mage, ally, act, who, position, senses, preview, cast, view, actorSeen, beginVision } = table();
  beginVision();
  assert.equal(preview('fog-cloud').radius, 20);
  const upcast = preview('fog-cloud', { slotLevel: 2 });
  assert.equal(upcast.radius, 40);
  assert.deepEqual(upcast.targets, []);
  assert(upcast.tiles.some(point => point.x === 16));
  position(ally, 9, 4);
  cast('fog-cloud', { slotLevel: 2 });
  assert.equal(who(mage).slots[2], 2);
  assert.equal(view(dm).spellAreas[0].remaining, 600);
  senses(ally, "Truesight 120 ft., Devil's Sight 120 ft.");
  assert(!actorSeen(ally, mage));
  senses(ally, 'Blindsight 40 ft.');
  assert(actorSeen(ally, mage));
  position(mage, 3, 15);
  const mageSight = visibleTo(state, map, who(mage));
  assert.equal(mageSight.canSee({ x: 10, y: 4, altitude: 3 }), false);
  assert.equal(mageSight.canSee({ x: 10, y: 4, altitude: 18 }), true);
  assert.equal(mageSight.at(10, 4), SIGHT.unseen);
  assert.deepEqual(who(ally).conditions, []);
  act(dm, 'resolveSpellArea', { mapId: map.id, areaId: view(dm).spellAreas[0].id, choice: 'end' });
  assert(actorSeen(mage, ally));
});

test('walls contain spell volumes and invalid placement never spends the slot', () => {
  const { state, map, mage, ally, act, dm, who, position, preview, cast, view, beginVision } = table();
  beginVision();
  act(dm, 'paintTiles', { mapId: map.id, tile: 'wall', tiles: map.tiles.map((row, y) => ({ x: 9, y })) });
  assert(/see|path/.test(preview('fog-cloud', { point: { x: 11, y: 4 } }).reason));
  assert.throws(() => cast('fog-cloud', { point: { x: 11, y: 4 } }), { status: 409 });
  assert.equal(who(mage).slots[1], 3);
  assert.throws(() => act(mage, 'cast', { spellId: 'fog-cloud', point: { x: 8, y: 4 }, confirmArea: true,
    previewRevision: state.revision - 1 }), /Review the updated spell area/);
  position(ally, 10, 4);
  cast('fog-cloud');
  assert.equal(who(mage).slots[1], 2);
  assert(!view(dm).spellAreas[0].cells.some(point => point.x >= 9));
  assert.equal(view(ally).maps[0].obscuredBy, undefined);
  assert.equal(view(ally).maps[0].visibility[4][12], SIGHT.bright);
  assert.equal(view(ally).spellAreas.length, 0);
  act(dm, 'setTile', { mapId: map.id, x: 9, y: 4, tile: 'grass' });
  assert.equal(view(ally).maps[0].obscuredBy, 'fog-cloud');
});

test('an observed edge is a legal Dispel Magic target and split scenes and saved state preserve authorization', () => {
  const { state, map, annex, dm, mage, ally, cast, view, position, preview, who, act } = table();
  position(ally, 3, 5);
  cast('fog-cloud');
  const area = view(dm).spellAreas[0];
  const near = view(ally).spellAreas[0].cells.find(cell => cell.x === 4 && cell.y === 4);
  assert(near);
  assert.equal(view(ally).maps[0].tiles[4][4], 'unseen');
  const dispel = { point: { x: near.x, y: near.y } };
  assert.equal(preview('dispel-magic', dispel, ally).choices[0].id, area.id);
  assert.equal(preview('dispel-magic', { point: { x: 8, y: 4 } }, ally).choices.length, 0);
  const assertValid = (condition, issue) => assert.ok(condition, issue);
  const restored = validatePortableState(portableState(state), TILE_TYPES, assertValid);
  assert.deepEqual(viewFor(restored, ally).spellAreas, view(ally).spellAreas);
  const malformed = portableState(state);
  malformed.spellAreas[0].obscurement.radius += 5;
  assert.throws(() => validatePortableState(malformed, TILE_TYPES, assertValid), /obscuring spell/);
  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [ally.characterId] });
  assert.deepEqual(view(ally).spellAreas, []);
  act(dm, 'sendCharacters', { mapId: map.id, actorIds: [ally.characterId] });
  position(ally, 3, 5);
  assert.throws(() => act(ally, 'resolveSpellArea', { mapId: map.id, areaId: area.id, choice: 'end' }), { status: 403 });
  cast('dispel-magic', { ...dispel, areaId: area.id }, ally);
  assert.equal(who(ally).slots[3], 2);
  assert.equal(who(mage).concentration, undefined);
  assert.deepEqual(view(dm).spellAreas, []);
});

test('combat rounds and DM story time expire the spell and blind movement still costs its normal amount', () => {
  const { map, dm, mage, ally, act, who, cast, view, position, start, actorSeen } = table();
  position(ally, 10, 4);
  start();
  cast('darkness');
  const areaId = view(dm).spellAreas[0].id;
  act(mage, 'endTurn');
  assert.equal(view(ally).combat.movement, who(ally).speed);
  act(ally, 'step', { dx: 1, dy: 0 });
  assert.equal(who(ally).x, 11);
  assert.equal(view(ally).combat.movement, who(ally).speed - 5);
  act(ally, 'endTurn');
  assert.equal(view(dm).spellAreas[0].remaining, 99);
  assert.throws(() => act(dm, 'resolveSpellArea', { mapId: map.id, areaId, choice: 'advance', rounds: 10 }), /Combat rounds/);
  act(dm, 'endCombat', { mapId: map.id });
  act(dm, 'resolveSpellArea', { mapId: map.id, areaId, choice: 'advance', rounds: 10 });
  assert.equal(view(dm).spellAreas[0].remaining, 89);
  act(dm, 'resolveSpellArea', { mapId: map.id, areaId, choice: 'advance', rounds: 89 });
  assert.equal(who(mage).concentration, undefined);
  assert(actorSeen(ally, mage));
});
