import assert from 'node:assert/strict';
import test from 'node:test';
import { dryRunTrigger, newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap, isWalkable, TILE_TYPES } from '../src/maps.mjs';
import { propOccludes } from '../public/prop-catalog.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { withGameplayDice } from '../src/gameplay-dice.mjs';

function table() {
  const map = createMap({ id: 'workshop', name: 'Workshop', width: 14, height: 14 });
  const mapId = map.id;
  const state = { ...newCampaign(), maps: [map], mapId, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const hero = register(state, 'player', 'Smith').session;
  const other = register(state, 'player', 'Scout').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const character = seat => state.actors.find(actor => actor.id === seat.characterId);
  for (const seat of [hero, other]) act(seat, 'createCharacter', { name: seat.name, classId: 'fighter' });
  act(dm, 'updateActor', { actorId: hero.characterId, x: 5, y: 5 });
  act(dm, 'updateActor', { actorId: other.characterId, x: 10, y: 10 });
  const scene = () => state.maps.find(entry => entry.id === mapId);
  const fixture = id => scene().objects.find(entry => entry.id === id);
  const edit = (objectId, fields) => act(dm, 'updateObject', { mapId, objectId, ...fields });
  const place = (objectType, x, y, fields = {}) => {
    act(dm, 'placeObject', { mapId, objectType, x, y });
    const id = scene().objects.at(-1).id;
    edit(id, fields);
    return id;
  };
  const spawn = (x, y, fields = {}) => {
    act(dm, 'spawnActor', { mapId, x, y, name: 'Bandit', kind: 'enemy', monsterId: 'bandit' });
    const actor = state.actors.at(-1);
    act(dm, 'updateActor', { actorId: actor.id, ...fields });
    return actor;
  };
  return { mapId, state, dm, hero, other, act, character, scene, fixture, edit, place, spawn };
}

const withNatural = (face, fn) => withGameplayDice((_actor, label, [type, modifier], generate) => type === 'd20'
  ? { natural: face, total: face + modifier, modifier, rolls: [face], diceGroups: [{ label, sides: 20, faces: [face], modifier }] }
  : generate(), Date.now(), fn);
const check = (valid, message) => { if (!valid) throw new Error(message); };
const point = ({ x, y }) => [x, y];

test('weapon attack respects opt-in, ownership and defenses, and uses encounter attack resources', () => {
  const { mapId, state, dm, hero, other, act, character, fixture, edit, place } = table();
  const objectId = place('barrel', 6, 5);
  const attack = { method: 'attack', objectId };
  assert.throws(() => act(hero, 'attackObject', attack), /not enabled/);
  edit(objectId, { durability: { ac: 12, hp: 100, maxHp: 100, immunities: ['slashing'] }, hidden: true });
  assert.throws(() => act(hero, 'attackObject', attack), { status: 404 });
  edit(objectId, { hidden: false });
  assert.throws(() => act(other, 'attackObject', { ...attack, actorId: hero.characterId }), { status: 403 });
  const smith = character(hero);
  smith.weaponId = 'longsword';
  smith.attacksPerAction = 2;
  smith.sheetOverrides = { initiative: 60 };
  act(dm, 'startCombat', { mapId, actorIds: [hero.characterId, other.characterId] });
  withNatural(20, () => act(hero, 'attackObject', attack));
  assert.equal(fixture(objectId).durability.hp, 100);
  assert.equal(viewFor(state, hero).combat.attacksRemaining, 1);
  assert.equal(state.log.at(-1).dice.attack.hit, true);
  edit(objectId, { durability: { ac: 12, hp: 100, maxHp: 100 } });
  withNatural(20, () => act(hero, 'attackObject', attack));
  assert(fixture(objectId).durability.hp < 100);
  assert.equal(viewFor(state, hero).combat.attacksRemaining, 0);
  assert.throws(() => act(hero, 'attackObject', attack), /action/);
  const projection = viewFor(state, other).maps[0].objects.find(prop => prop.id === objectId);
  assert.equal(projection.durability, undefined);
  assert.notEqual(projection.damageStage, 'intact');
});

test('breaking doors and locked containers preserves links and loot, and repair checks occupancy', () => {
  const { mapId, state, dm, hero, act, fixture, edit, place, scene } = table();
  const door = place('wood-door', 6, 5);
  const chest = place('chest', 5, 6, { locked: true, items: ['torch'], coins: 8 });
  const source = place('lever', 4, 5);
  const marker = place('lever', 5, 4, { hidden: true });
  const durability = { ac: 15, hp: 6, maxHp: 6, breakDc: 10 };
  const trigger = { event: 'destroy', reset: 'auto', effects: [{ targetId: marker, action: 'reveal' }] };
  edit(door, { durability, trigger });
  edit(chest, { durability });
  edit(source, { trigger: { event: 'use', reset: 'auto', effects: [{ targetId: door, action: 'close' }] } });
  assert.equal(isWalkable(scene(), 6, 5), false);
  assert.equal(propOccludes(fixture(door)), true);
  assert.equal(dryRunTrigger(state, dm, { mapId, objectId: door, trigger }).steps[0].accepted, true);
  assert.equal(fixture(marker).hidden, true);
  withNatural(15, () => act(hero, 'attackObject', { objectId: door, method: 'break' }));
  assert.equal(isWalkable(scene(), 6, 5), true);
  assert.equal(propOccludes(fixture(door)), false);
  assert.equal(fixture(marker).hidden, false);
  assert.equal(fixture(source).trigger.effects[0].targetId, door);
  act(hero, 'step', { dx: 1, dy: 0 });
  assert.throws(() => edit(door, { durability }), /occupied/);
  act(hero, 'step', { dx: -1, dy: 0 });
  edit(door, { durability });
  assert.equal(propOccludes(fixture(door)), true);
  edit(chest, { durability: { ...durability, hp: 0 } });
  assert.equal(fixture(chest).locked, true);
  const shown = viewFor(state, hero).maps[0].objects.find(prop => prop.id === chest);
  assert.equal(shown.locked, false);
  assert.deepEqual(shown.items, ['torch']);
  act(hero, 'interactObject', { objectId: chest, action: 'take-all' });
  assert.equal(fixture(chest).items.length, 0);
  assert.equal(fixture(chest).coins, 0);
});

test('push and drag translate furniture and supported items together while respecting occupied terrain', () => {
  const { mapId, state, dm, hero, other, act, character, fixture, edit, place } = table();
  const objectId = place('table', 6, 5, { movable: true, moveWeight: 50 });
  const mug = place('mug', 6, 5);
  const lever = place('lever', 5, 6, { trigger: { event: 'use', reset: 'auto', effects: [{ targetId: mug, action: 'hide' }] } });
  const push = { objectId, mode: 'push', x: 7, y: 5 };
  act(dm, 'updateActor', { actorId: other.characterId, x: 7, y: 5 });
  assert.throws(() => act(hero, 'shiftObject', push), /occupied/);
  assert.deepEqual(point(fixture(mug)), [6, 5]);
  act(dm, 'updateActor', { actorId: other.characterId, x: 10, y: 10 });
  edit(objectId, { moveWeight: 2000 });
  assert.throws(() => act(hero, 'shiftObject', push), /heavy/);
  edit(objectId, { moveWeight: 50 });
  act(hero, 'shiftObject', push);
  assert.deepEqual(point(fixture(objectId)), [7, 5]);
  assert.deepEqual(point(fixture(mug)), [7, 5]);
  assert.deepEqual(point(character(hero)), [5, 5]);
  assert(fixture(mug).slideId);
  assert.throws(() => act(hero, 'shiftObject', { ...push, from: { x: 6, y: 5 } }), /target has moved/);
  act(hero, 'step', { dx: 1, dy: 0 });
  act(hero, 'shiftObject', { objectId, mode: 'drag', direction: 'west' });
  assert.deepEqual(point(character(hero)), [5, 5]);
  assert.deepEqual(point(fixture(mug)), [6, 5]);
  act(hero, 'interactObject', { objectId: lever });
  assert.equal(fixture(mug).hidden, true);
  const reloaded = JSON.parse(JSON.stringify(state));
  assert.deepEqual(point(reloaded.maps[0].objects.find(prop => prop.id === objectId)), [6, 5]);
  assert.doesNotThrow(() => validatePortableState(portableState(state), TILE_TYPES, check));
  fixture(objectId).moveWeight = -1;
  assert.throws(() => validatePortableState(portableState(state), TILE_TYPES, check), /weight/);
});

test('dragging a downed body spends action and movement and waits on opportunity reactions', () => {
  const { mapId, state, dm, hero, other, act, character, spawn } = table();
  const body = spawn(6, 5, { hp: 0, bodyMovable: true, bodyWeight: 155 });
  const guard = spawn(6, 4);
  const drag = { bodyId: body.id, mode: 'drag', direction: 'west' };
  assert.throws(() => act(other, 'shiftObject', drag), /5 ft/);
  character(hero).sheetOverrides = { initiative: 60 };
  act(dm, 'startCombat', { mapId, actorIds: [hero.characterId, guard.id] });
  const start = viewFor(state, hero).combat.movement;
  act(hero, 'shiftObject', drag);
  assert.deepEqual(point(character(hero)), [5, 5]);
  assert.deepEqual(point(body), [6, 5]);
  assert.equal(viewFor(state, hero).combat.action, false);
  const reaction = viewFor(state, dm).combat.reaction;
  assert.equal(reaction.kind, 'opportunity');
  act(dm, 'resolveReaction', { mapId, reactionId: reaction.id, choice: 'pass' });
  assert.deepEqual(point(character(hero)), [4, 5]);
  assert.deepEqual(point(body), [5, 5]);
  assert.equal(body.lastMove.draggedBody, true);
  assert(viewFor(state, hero).combat.movement <= start - 5);
  assert.throws(() => act(hero, 'shiftObject', drag), /action/);
});
