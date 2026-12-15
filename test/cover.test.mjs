import assert from 'node:assert/strict';
import test from 'node:test';
import { attackCover } from '../src/cover.mjs';
import { newCampaign, perform, previewAttackCover, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';
import { encounterAt } from '../src/encounters.mjs';

const point = (id, x, y, fields = {}) => ({ id, x, y, mapId: 'range', size: 'Medium', hp: 20, ...fields });
const fixture = (type, x, y, fields = {}) => ({ id: type, type, x, y, rotation: 0, ...fields });

test('doors, low obstacles and portcullises give different cover', () => {
  const map = createMap({ id: 'range', name: 'Firing range', width: 12, height: 10 });
  const source = point('source', 2, 4);
  const target = point('target', 8, 4);
  const cover = () => attackCover(map, source, target, [source, target]);
  assert.equal(cover(), 'none');
  map.objects = [fixture('dining-table', 5, 4)];
  assert.equal(cover(), 'none', 'unrecognised decorations are not solid');
  map.objects = [fixture('table', 5, 4)];
  assert.equal(cover(), 'half');
  map.objects = [fixture('iron-gate', 5, 4)];
  assert.equal(cover(), 'three-quarters');
  map.objects = [fixture('wood-door', 5, 4)];
  assert.equal(cover(), 'total');
  map.objects[0].open = true;
  assert.equal(cover(), 'none');
  map.tiles[4][5] = 'wall';
  assert.equal(cover(), 'total');
});

test('the best attacking tile is used and cover accounts for size and altitude', () => {
  const map = createMap({ id: 'range', name: 'Firing range', width: 12, height: 10 });
  const source = point('source', 2, 4);
  const target = point('target', 8, 4);
  const screen = point('guard', 5, 4, { size: 'Large' });
  assert.equal(attackCover(map, source, target, [screen]), 'half', 'a creature never gives total cover');
  assert.equal(attackCover(map, { ...source, altitude: 4 }, { ...target, altitude: 4 }, [screen]), 'none');
  map.tiles[4][5] = 'wall';
  assert.equal(attackCover(map, source, target, []), 'total');
  assert.equal(attackCover(map, { ...source, size: 'Large' }, { ...target, size: 'Large' }, []), 'none');
  assert.equal(attackCover(map, { ...source, altitude: 3 }, { ...target, altitude: 3 }, []), 'none');
  map.tiles[4][5] = 'stone';
  map.elevations = { '5,4': 2 };
  assert.equal(attackCover(map, source, target, []), 'total');
  map.roofOverrides = { '8,4': 'cover' };
  assert.equal(attackCover(map, point('flyer', 8, 4, { altitude: 3 }), target, []), 'total', 'a roof blocks attacks from above');
});

function table(classId = 'fighter') {
  const state = newCampaign();
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Archer').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(dm, 'createMap', { name: 'Firing range', width: 14, height: 12 });
  const map = state.maps.at(-1);
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { name: 'Archer', classId });
  const actor = state.actors.find(entry => entry.id === player.characterId);
  act(dm, 'updateActor', { actorId: actor.id, x: 3, y: 5 });
  act(dm, 'spawnActor', { kind: 'enemy', monsterId: 'guard', x: 9, y: 5 });
  const target = state.actors.at(-1);
  act(dm, 'updateActor', { actorId: target.id, hp: 100, maxHp: 100 });
  act(dm, 'giveItem', { actorId: actor.id, itemId: 'shortbow' });
  act(player, 'equip', { itemId: 'shortbow' });
  const cover = (seat = player, extra = {}) => previewAttackCover(state, seat, { actorId: actor.id, targetId: target.id, ...extra }).cover;
  const place = (objectType, hidden = false) => {
    act(dm, 'placeObject', { objectType, x: 6, y: 5 });
    if (hidden) act(dm, 'updateObject', { objectId: map.objects.at(-1).id, hidden });
  };
  return { state, dm, player, actor, target, map, act, cover, place };
}

test('weapon rolls use cover AC without altering the sheet and the DM can override', () => {
  const { state, dm, player, target, act, cover, place } = table();
  place('table');
  const ac = target.ac;
  assert.equal(cover(), 'half');
  act(player, 'attack', { targetId: target.id });
  assert.ok(state.log.some(entry => entry.text.includes(`vs AC ${ac + 2}`) && entry.text.includes('Half cover')));
  assert.equal(target.ac, ac);
  assert.throws(() => act(player, 'updateActor', { actorId: target.id, coverOverride: 'none' }), { status: 403 });
  act(dm, 'updateActor', { actorId: target.id, coverOverride: 'three-quarters' });
  assert.equal(cover(), 'three-quarters');
  assert.equal(viewFor(state, player).actors.find(entry => entry.id === target.id).coverOverride, undefined);
  act(player, 'attack', { targetId: target.id });
  assert.ok(state.log.some(entry => entry.text.includes(`vs AC ${ac + 5}`) && entry.text.includes('Three-quarters cover')));
  act(dm, 'updateActor', { actorId: target.id, coverOverride: 'auto' });
  assert.equal(cover(), 'half');
});

test('total cover rejects an attack before spending turn resources', () => {
  const { state, dm, player, actor, target, map, act, cover, place } = table();
  place('wood-door');
  assert.equal(cover(), 'total');
  act(dm, 'startCombat', { actorIds: [actor.id, target.id] });
  if (encounterAt(state, map.id).activeId !== actor.id) act(dm, 'endTurn');
  const resources = () => {
    const { action, bonus, attacksRemaining, spellSlotSpent, movementSpent, reactionsUsed } = encounterAt(state, map.id);
    return { action, bonus, attacksRemaining, spellSlotSpent, movementSpent, reactionsUsed: [...reactionsUsed] };
  };
  const before = resources();
  assert.throws(() => act(player, 'attack', { targetId: target.id }), /total cover/i);
  assert.deepEqual(resources(), before);
  const window = encounterAt(state, map.id).legendaryWindow;
  assert.ok(window);
  act(dm, 'updateActor', { actorId: target.id, coverOverride: 'half' });
  assert.equal(encounterAt(state, map.id).legendaryWindow, window, 'applying a DM override leaves the timing window open');
  act(player, 'attack', { targetId: target.id });
  assert.equal(encounterAt(state, map.id).legendaryWindow, undefined, 'committing the attack closes it');
});

test('spell attacks use cover, and player previews omit hidden blockers', () => {
  const { state, dm, player, actor, target, act, cover, place } = table('wizard');
  act(player, 'editCharacter', { sheet: { spellIds: ['fire-bolt'], knownSpellIds: ['fire-bolt'] } });
  place('iron-gate', true);
  assert.equal(cover(dm, { spellId: 'fire-bolt' }), 'three-quarters');
  assert.equal(cover(player, { spellId: 'fire-bolt' }), 'none');
  const baseAC = target.ac;
  act(player, 'cast', { spellId: 'fire-bolt', targetId: target.id });
  assert.ok(state.log.some(entry => entry.text.includes(`vs AC ${baseAC + 5}`) && entry.text.includes('Three-quarters cover')));
  assert.equal(actor.hp, actor.maxHp);
});
