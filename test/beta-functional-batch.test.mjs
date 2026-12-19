import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, previewGroupRelocation, register, viewFor } from '../src/game.mjs';
import { createMap, isWalkable } from '../src/maps.mjs';
import { propBlocks, propOccludes } from '../public/prop-catalog.mjs';
import { previewTrigger } from '../public/trigger-schema.mjs';

function table() {
  const map = createMap({ id: 'beta-room', name: 'Beta room', width: 14, height: 14 });
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Guide').session;
  const one = register(state, 'player', 'One').session;
  const two = register(state, 'player', 'Two').session;
  const act = (session, type, fields = {}) => perform(state, session, { type, ...fields });
  for (const seat of [one, two]) act(seat, 'createCharacter', { name: seat.name });
  act(dm, 'updateActor', { actorId: one.characterId, x: 3, y: 3 });
  act(dm, 'updateActor', { actorId: two.characterId, x: 10, y: 10 });
  const scene = () => state.maps.find(m => m.id === map.id);
  const actor = id => state.actors.find(a => a.id === id);
  const spawn = (name, x, y) => {
    act(dm, 'spawnActor', { mapId: map.id, name, kind: 'npc', x, y });
    return state.actors.find(a => a.name === name).id;
  };
  const prop = (objectType, x, y) => {
    const ids = new Set(scene().objects?.map(o => o.id));
    act(dm, 'placeObject', { mapId: map.id, objectType, x, y, rotation: 0 });
    return scene().objects.find(o => !ids.has(o.id)).id;
  };
  const object = id => scene().objects.find(o => o.id === id);
  return { state, dm, one, two, act, scene, actor, spawn, prop, object, mapId: map.id };
}

test('group relocation preserves formation and rejects the entire blocked move and player command', () => {
  const { dm, one, act, actor, spawn, mapId } = table();
  const a = spawn('Scout', 4, 4), b = spawn('Guard', 5, 4);
  const blocker = spawn('Blocker', 7, 4);
  const request = { mapId, actorIds: [a,b], dx: 1, dy: 0 };
  assert.throws(() => act(one, 'relocateGroup', request), { status: 403 });
  act(dm, 'relocateGroup', request);
  assert.deepEqual([actor(a).x, actor(b).x, actor(blocker).x], [5,6,7]);
  assert.throws(() => act(dm, 'relocateGroup', request), /Group not moved/);
  assert.deepEqual([actor(a).x, actor(b).x], [5,6]);
  assert.throws(() => act(dm, 'relocateGroup', { ...request, actorIds: [a,a] }));
});

test('group preview uses the first selected anchor and validates the entire mixed-size footprint', () => {
  const { state, dm, one, act, actor, spawn, mapId } = table();
  const guard = spawn('Guard', 3, 5);
  act(dm, 'spawnActor', { mapId, name: 'Ogre', monsterId: 'ogre', kind: 'enemy', hidden: true, x: 4, y: 5 });
  const ogre = state.actors.find(actor => actor.name === 'Ogre');
  const move = { mapId, actorIds: [ogre.id, guard], target: { x: 7, y: 7 } };
  act(dm, 'setTile', { mapId, x: 8, y: 8, tile: 'wall' });
  assert.throws(() => previewGroupRelocation(state, one, move), { status: 403 });
  act(dm, 'setVisionPreview', { actorId: one.characterId });
  assert.throws(() => previewGroupRelocation(state, dm, move), { status: 403 });
  act(dm, 'setVisionPreview', { actorId: null });
  const preview = previewGroupRelocation(state, dm, move);
  assert.deepEqual([preview.dx, preview.dy], [3, 2]);
  assert.deepEqual(preview.members.map(({ to, blocked }) => [to.x, to.y, to.size, blocked]), [
    [7, 7, 'Large', true], [6, 7, 'Medium', false],
  ]);
  assert.equal(actor(guard).x, 3);
  assert.equal(ogre.x, 4);
  assert.throws(() => act(dm, 'relocateGroup', { ...move, previewKey: preview.key }), /Blocked destinations: Ogre/);
  const edge = previewGroupRelocation(state, dm, { ...move, target: { x: 13, y: 7 } });
  assert.equal(edge.members[0].blocked, true);
  act(dm, 'setTile', { mapId, x: 8, y: 8, tile: 'grass' });
  assert.throws(() => act(dm, 'relocateGroup', { ...move, previewKey: preview.key }), /destinations changed/);
  const clear = previewGroupRelocation(state, dm, move);
  act(dm, 'relocateGroup', { ...move, previewKey: clear.key });
  assert.deepEqual([actor(ogre.id).x, actor(ogre.id).y, actor(guard).x, actor(guard).y], [7, 7, 6, 7]);
});

test('partial relocation explicitly preserves stationary footprints, including cascading blockers', () => {
  const { state, dm, one, act, actor, spawn, mapId } = table();
  const trail = [spawn('Scout', 4, 5), spawn('Guard', 5, 5), spawn('Captain', 6, 5)];
  const free = spawn('Runner', 4, 7);
  act(dm, 'setTile', { mapId, x: 7, y: 5, tile: 'wall' });
  const move = { mapId, actorIds: [...trail, free], dx: 1, dy: 0 };
  const preview = previewGroupRelocation(state, dm, move);
  assert.deepEqual(preview.members.map(member => [member.blocked, member.canMove]), [
    [false, false], [false, false], [true, false], [false, true],
  ]);
  assert.throws(() => act(dm, 'relocateGroup', { ...move, partial: true }), /Review the new preview/);
  assert.throws(() => act(dm, 'relocateGroup', { ...move, previewKey: preview.key }), /Group not moved/);
  assert.deepEqual(trail.map(id => actor(id).x), [4, 5, 6]);
  act(dm, 'relocateGroup', { ...move, previewKey: preview.key, partial: true });
  assert.deepEqual([...trail, free].map(id => actor(id).x), [4, 5, 6, 5]);
  assert.throws(() => previewGroupRelocation(state, dm, { ...move, actorIds: [one.characterId, free] }), /non-player creatures/);
  act(dm, 'startCombat', { mapId, actorIds: [free, ...trail] });
  assert.throws(() => previewGroupRelocation(state, dm, move), /outside combat/);
  assert.throws(() => act(dm, 'relocateGroup', move), /outside combat/);
});

test('group placement rejects cross-scene and airborne members and travel scenes', () => {
  const { state, dm, act, actor, spawn, mapId } = table();
  const scout = spawn('Scout', 4, 4), guard = spawn('Guard', 6, 4);
  const move = { mapId, actorIds: [scout, guard], dx: 0, dy: 2 };
  act(dm, 'createMap', { name: 'Upper Hall', width: 12, height: 12 });
  const other = state.maps.at(-1).id;
  act(dm, 'updateActor', { actorId: guard, mapId: other, x: 6, y: 4 });
  assert.throws(() => previewGroupRelocation(state, dm, move), /on this scene/);
  act(dm, 'updateActor', { actorId: guard, mapId, x: 6, y: 4 });
  actor(guard).altitude = 3;
  assert.throws(() => previewGroupRelocation(state, dm, move), /grounded/);
  act(dm, 'createTravelMap', { name: 'The Road' });
  const travelMap = state.maps.at(-1);
  assert(travelMap.travel);
  assert.throws(() => previewGroupRelocation(state, dm, { ...move, mapId: travelMap.id }), /static maps/);
});

test('only an assigned player may move a visible companion and cannot take over unrelated creatures', () => {
  const { state, dm, one, two, act, actor, spawn } = table();
  const pet = spawn('Familiar', 4, 4);
  const move = { actorId: pet, x: 5, y: 4 };
  assert.throws(() => act(one, 'assignCompanion', { actorId: pet, ownerId: one.characterId }), { status: 403 });
  act(dm, 'assignCompanion', { actorId: pet, ownerId: one.characterId });
  assert.deepEqual(viewFor(state, one).companionIds, [pet]);
  assert.deepEqual(viewFor(state, two).companionIds, []);
  assert.throws(() => act(two, 'moveCompanion', move));
  act(one, 'moveCompanion', move);
  assert.deepEqual([actor(pet).x, actor(pet).y], [5,4]);
  act(one, 'move', { actorId: pet, x: 6, y: 4 });
  assert.equal(actor(pet).x, 6);
  assert.throws(() => act(two, 'move', { actorId: pet, x: 7, y: 4 }), { status: 403 });
  act(dm, 'assignCompanion', { actorId: pet, ownerId: '' });
  assert.throws(() => act(one, 'moveCompanion', { actorId: pet, x: 6, y: 4 }));
});

test('explicit party approach uses ordinary pathing and stops beside the selected player', () => {
  const { dm, one, two, act, actor } = table();
  act(dm, 'updateActor', { actorId: two.characterId, x: 7, y: 4 });
  assert.throws(() => act(one, 'approachPartyMember', { actorId: one.characterId, targetId: one.characterId }));
  act(one, 'approachPartyMember', { actorId: one.characterId, targetId: two.characterId });
  const a = actor(one.characterId), b = actor(two.characterId);
  assert.equal(Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y)), 1);
  assert.equal(actor(two.characterId).x, 7);
});

test('DM opt-in scenery shifting is bounded, nearby, and checks ownership', () => {
  const { dm, one, two, act, prop, object, mapId } = table();
  const barrel = prop('barrel', 4, 3);
  const shift = { actorId: one.characterId, objectId: barrel, direction: 'east' };
  assert.throws(() => act(one, 'shiftObject', shift));
  act(dm, 'updateObject', { mapId, objectId: barrel, movable: true });
  assert.throws(() => act(two, 'shiftObject', shift), { status: 403 });
  act(one, 'shiftObject', shift);
  assert.equal(object(barrel).x, 5);
  assert.throws(() => act(one, 'shiftObject', shift));
  assert.equal(object(barrel).x, 5);
});

test('destructible scenery retains identity, stops blocking, hides exact HP from players, and cannot be restored into an occupied square', () => {
  const { state, dm, one, act, prop, object, scene, mapId } = table();
  const pillar = prop('pillar', 8, 8);
  act(dm, 'updateObject', { mapId, objectId: pillar, durability: { maxHp: 10, hp: 0, ac: 12 } });
  assert.equal(object(pillar).destroyed, true);
  assert.equal(propBlocks(object(pillar)), false);
  assert.equal(propOccludes(object(pillar)), false);
  assert.equal(isWalkable(scene(), 8, 8), true);
  const visible = viewFor(state, one).maps[0].objects.find(o => o.id === pillar);
  assert.equal(visible.destroyed, true);
  assert.equal(visible.durability, undefined);
  act(dm, 'updateActor', { actorId: one.characterId, x: 8, y: 8 });
  assert.throws(() => act(dm, 'updateObject', { mapId, objectId: pillar, durability: null }));
  assert.equal(object(pillar).destroyed, true);
  act(dm, 'updateActor', { actorId: one.characterId, x: 3, y: 3 });
  act(dm, 'updateObject', { mapId, objectId: pillar, durability: null });
  assert.equal(object(pillar).durability, undefined);
  assert.equal(propBlocks(object(pillar)), true);
});

test('trigger preview validates against shared schema, sums delays and never mutates a scene', () => {
  const source = { id: 'lever', type: 'lever', name: 'Switch' };
  const door = { id: 'door', type: 'wood-door', name: 'Door', open: false };
  const map = { id: 'room', objects: [source, door] };
  const draft = { event: 'use', reset: 'manual', condition: { targetId: 'door', field: 'open', value: false },
    effects: [{ targetId: 'door', action: 'open', delay: 2 }, { targetId: 'door', action: 'close', delay: 3 }] };
  const before = structuredClone(map);
  const result = previewTrigger(map, source, draft);
  assert.equal(result.condition, true);
  assert(result.lines.some(line => line.includes('DM step 5')));
  assert.deepEqual(map, before);
  assert.throws(() => previewTrigger(map, source, { ...draft, effects: [{ targetId: 'door', action: 'ignite' }] }));
});
