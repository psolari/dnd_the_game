import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, previewAreaSpell, previewMovement, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';

function table() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 20, height: 16 });
  map.spawn = { x: 3, y: 4 };
  const away = createMap({ id: 'side', name: 'Side room', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, away], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const mage = register(state, 'player', 'Mage').session;
  const ally = register(state, 'player', 'Ally').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  for (const [seat, classId] of [[mage, 'wizard'], [ally, 'fighter']]) act(seat, 'createCharacter', { name: seat.name, classId });
  const who = seat => state.actors.find(a => a.id === seat.characterId);
  Object.assign(who(mage), { spellIds: ['grease'], slots: { 1: 4 }, maxSlots: { 1: 4 },
    heroicInspiration: false, sheetOverrides: { initiative: 100 }, concentration: 'Detect Magic', concentrationId: 'other-spell' });
  Object.assign(who(ally), { x: 4, y: 4, heroicInspiration: false, saveBonuses: { dex: -100 } });
  const aim = { mapId: map.id, actorId: mage.characterId, spellId: 'grease', point: { x: 5, y: 4 } };
  const preview = (fields = {}) => previewAreaSpell(state, mage, { ...aim, ...fields });
  const cast = (fields = {}) => act(mage, 'cast', { ...aim, confirmArea: true, ...fields });
  const status = seat => viewFor(state, seat).spellAreas;
  return { state, map, away, dm, mage, ally, act, who, preview, cast, status };
}

test('Grease commits a visible 10-foot square, persists across reload and does not interrupt concentration', () => {
  const { state, dm, mage, ally, act, who, preview, cast, status } = table();
  act(dm, 'updateActor', { actorId: ally.characterId, x: 5, y: 5 });
  const expected = [{ x: 5, y: 4 }, { x: 6, y: 4 }, { x: 5, y: 5 }, { x: 6, y: 5 }];
  const plan = preview();
  assert.deepEqual(plan.tiles, expected);
  assert.deepEqual(plan.targets.map(a => a.id), [ally.characterId]);
  assert.match(preview({ point: { x: 19, y: 15 } }).reason, /ground tile/);
  assert.throws(() => cast({ confirmArea: false }), /Preview and confirm/);
  assert.equal(who(mage).slots[1], 4);
  cast({ previewRevision: plan.revision });
  assert.equal(who(mage).slots[1], 3);
  assert.equal(who(mage).concentrationId, 'other-spell');
  assert(who(ally).conditions.includes('prone'));
  assert.deepEqual(status(ally)[0].cells.map(({ x, y }) => ({ x, y })), expected);
  assert.equal(status(ally)[0].sourceId, undefined);
  assert.equal(status(ally)[0].saveDc, undefined);
  assert.equal(status(dm)[0].remaining, 10);
  assert.deepEqual(viewFor(JSON.parse(JSON.stringify(state)), ally).spellAreas, status(ally));
  const archive = portableState(state);
  assert.deepEqual(archive.spellAreas, state.spellAreas);
  assert.equal(validatePortableState(archive, TILE_TYPES, assert), archive);
});

test('entering Grease costs difficult movement and ending a turn there forces a new save', () => {
  const { state, map, dm, mage, ally, act, who, cast } = table();
  who(ally).saveBonuses.dex = 100;
  act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  cast();
  act(mage, 'endTurn');
  const step = { x: 5, y: 4 };
  const movement = previewMovement(state, ally, { actorId: ally.characterId, ...step });
  assert.equal(movement.cost, 10);
  assert.equal(movement.difficult, 5);
  act(ally, 'move', step);
  assert.equal(viewFor(state, dm).combat.movement, who(ally).speed - 10);
  assert(!who(ally).conditions.includes('prone'));
  assert.match(state.log.at(-1).text, /keeps their footing/);
  who(ally).saveBonuses.dex = -100;
  act(ally, 'endTurn');
  assert(who(ally).conditions.includes('prone'));
  assert.equal(state.spellAreas[0].remaining, 9);
});

test('a failed entry save is applied during movement and prone costs are charged on later steps', () => {
  const { state, map, dm, mage, ally, act, who, cast } = table();
  act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  cast();
  act(mage, 'endTurn');
  act(ally, 'step', { dx: 1, dy: 0 });
  assert(who(ally).conditions.includes('prone'));
  assert.equal(viewFor(state, dm).combat.movement, who(ally).speed - 10);
  act(ally, 'step', { dx: 1, dy: 0 });
  assert.equal(viewFor(state, dm).combat.movement, who(ally).speed - 25);
  assert.equal(state.log.filter(entry => entry.text.includes('falls prone in Grease')).length, 1);
});

test('spell areas age on their scene’s initiative, and the DM can advance or end them in free roam', () => {
  const { state, map, away, dm, mage, ally, act, cast, status } = table();
  act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  cast();
  const areaId = status(dm)[0].id;
  const resolve = (choice, seat = dm, mapId = map.id) => act(seat, 'resolveSpellArea', { areaId, mapId, choice });
  assert.throws(() => resolve('end', mage), { status: 403 });
  assert.throws(() => resolve('end', dm, away.id), { status: 404 });
  assert.throws(() => resolve('advance'), /Combat rounds already advance/);
  for (let round = 1; round <= 10; round++) {
    assert.equal(state.spellAreas[0].remaining, 11 - round);
    act(mage, 'endTurn');
    act(ally, 'endTurn');
  }
  assert.deepEqual(status(dm), []);
  act(dm, 'endCombat', { mapId: map.id });
  cast();
  const freshId = status(dm)[0].id;
  act(dm, 'resolveSpellArea', { areaId: freshId, mapId: map.id, choice: 'advance' });
  assert.equal(status(dm)[0].remaining, 9);
  act(dm, 'resolveSpellArea', { areaId: freshId, mapId: map.id, choice: 'end' });
  assert.deepEqual(status(mage), []);
});

test('unseen or separate scenes reveal no spell footprint or caster details', () => {
  const { state, map, away, dm, mage, ally, act, who, cast, status } = table();
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  act(dm, 'updateActor', { actorId: ally.characterId, x: 9, y: 4 });
  for (let y = 0; y < map.height; y++) map.tiles[y][7] = 'wall';
  cast();
  assert.equal(status(mage).length, 1);
  assert.deepEqual(status(ally), []);
  act(dm, 'sendCharacters', { mapId: away.id, actorIds: [ally.characterId] });
  assert.deepEqual(status(ally), []);
  assert.equal(status(dm)[0].sourceId, who(mage).id);
  assert.equal(state.spellAreas[0].mapId, map.id);
});

test('inspiration review holds the area and slot in a draft and cancellation leaves no effect', () => {
  const { state, dm, mage, ally, act, who, cast, status } = table();
  act(dm, 'updateActor', { actorId: ally.characterId, x: 5, y: 4 });
  Object.assign(who(ally), { heroicInspiration: true, reviewGameplayDice: true });
  cast();
  const pending = viewFor(state, dm).gameplayReview;
  assert(pending.waiting);
  assert.deepEqual(status(dm), []);
  assert.equal(who(mage).slots[1], 4);
  act(dm, 'cancelGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId });
  assert.deepEqual(status(dm), []);
  cast();
  const choice = viewFor(state, ally).gameplayReview;
  act(ally, 'decideGameplayRoll', { transactionId: choice.id, decisionId: choice.decisionId, decision: 'keep' });
  assert.equal(status(dm).length, 1);
  assert.equal(who(mage).slots[1], 3);
  assert(who(ally).conditions.includes('prone'));
});

test('a successful Counterspell prevents Grease placement and refunds its spell slot', () => {
  const { state, map, dm, mage, ally, act, who, cast, status } = table();
  Object.assign(who(ally), { spellIds: ['counterspell'], slots: { 3: 1 }, maxSlots: { 3: 1 } });
  who(mage).saveBonuses = { con: -100 };
  act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  cast();
  const reaction = viewFor(state, dm).combat.reaction;
  assert.equal(reaction.kind, 'counterspell');
  assert.deepEqual(status(dm), []);
  assert.equal(viewFor(state, mage).visualEvents.length, 0);
  act(ally, 'resolveReaction', { reactionId: reaction.id, choice: 'use' });
  assert.deepEqual(status(dm), []);
  assert.equal(who(mage).slots[1], 4);
  assert.equal(who(ally).slots[3], 0);
  assert.equal(viewFor(state, mage).visualEvents.at(-1).cue, 'counterspell');
});
