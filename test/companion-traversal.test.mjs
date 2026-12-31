import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { expireCompanions, newCampaign, perform, previewMovement, previewMovementRange, register, viewFor } from '../src/game.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';
import { createPose, updatePose, advancePose, displayedPose } from '../public/world-motion.mjs';

function table() {
  const map = createMap({ id: 'yard', name: 'Yard', width: 18, height: 14 });
  const annex = createMap({ id: 'annex', name: 'Annex', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, annex], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Player').session;
  const other = register(state, 'player', 'Other').session;
  const act = (seat, type, data = {}) => perform(state, seat, { type, ...data });
  for (const seat of [player, other]) act(seat, 'createCharacter', { name: seat.name, classId: 'fighter' });
  const who = seat => state.actors.find(actor => actor.id === seat.characterId);
  Object.assign(who(player), { x: 2, y: 4, abilities: { ...who(player).abilities, str: 20 },
    heroicInspiration: false, sheetOverrides: { initiative: 90 } });
  Object.assign(who(other), { x: 12, y: 8, heroicInspiration: false, sheetOverrides: { initiative: 0 } });
  const view = seat => viewFor(state, seat);
  const combat = actorIds => act(dm, 'startCombat', { mapId: map.id, ...(actorIds ? { actorIds } : {}) });
  const spawn = (monsterId, x, y, kind = 'npc') => {
    act(dm, 'spawnActor', { mapId: map.id, monsterId, x, y, kind });
    return state.actors.at(-1);
  };
  return { map, annex, state, dm, player, other, act, view, who, combat, spawn };
}

test('a companion takes its own initiative turn, moves and attacks with owner authority without switching characters', () => {
  const { state, dm, player, other, act, view, who, combat, spawn } = table();
  const pet = spawn('wolf', 5, 5);
  const enemy = spawn('bandit', 7, 5, 'enemy');
  pet.sheetOverrides = { initiative: 65 };
  pet.notes = 'DM-only';
  act(dm, 'assignCompanion', { actorId: pet.id, ownerId: player.characterId });
  assert.equal(view(player).actors.find(actor => actor.id === pet.id).notes, undefined);
  assert.equal(view(other).actors.find(actor => actor.id === pet.id).attacks, undefined);
  assert.throws(() => act(other, 'move', { actorId: pet.id, x: 6, y: 5 }), { status: 403 });
  assert.throws(() => act(player, 'equip', { actorId: pet.id, itemId: 'longsword' }), { status: 403 });
  combat();
  assert(view(player).combat.order.some(turn => turn.id === pet.id));
  assert.throws(() => act(player, 'move', { actorId: pet.id, x: 6, y: 5 }), /Wait for your turn/);
  act(player, 'endTurn');
  act(player, 'move', { actorId: pet.id, x: 6, y: 5 });
  act(player, 'attack', { actorId: pet.id, targetId: enemy.id });
  assert(view(player).log.some(row => row.animation?.actorId === pet.id && row.animation.targetId === enemy.id));
  act(player, 'endTurn', { actorId: pet.id });
  assert.equal(view(player).characterId, who(player).id);
  assert.deepEqual(view(player).companionIds, [pet.id]);
  assert(viewFor(structuredClone(state), player).companionIds.includes(pet.id));
});

test('opted-in companions follow through ordinary movement and scene travel, and timed summons expire or dismiss', () => {
  const { state, map, annex, dm, player, other, act, view, spawn } = table();
  const pet = spawn('wolf', 3, 4);
  act(dm, 'assignCompanion', { actorId: pet.id, ownerId: player.characterId });
  act(player, 'setCompanionFollow', { actorId: pet.id, follow: true });
  act(player, 'move', { x: 8, y: 4 });
  assert(pet.lastMove?.path.length > 0);
  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [player.characterId] });
  assert.equal(pet.mapId, annex.id);
  assert.deepEqual(view(other).companionIds, []);
  act(player, 'dismissCompanion', { actorId: pet.id });
  assert(state.actors.includes(pet));
  assert.deepEqual(view(player).companionIds, []);
  act(dm, 'summonCompanion', { ownerId: other.characterId, monsterId: 'owl', minutes: 2 });
  const first = state.actors.at(-1);
  assert.equal(first.mapId, map.id);
  assert.equal(expireCompanions(state, first.companionExpiresAt - 1), false);
  assert.equal(expireCompanions(state, first.companionExpiresAt), true);
  assert(!state.actors.includes(first));
  act(dm, 'summonCompanion', { ownerId: player.characterId, monsterId: 'owl', minutes: 2 });
  const second = state.actors.at(-1);
  const restored = validatePortableState(portableState(state), TILE_TYPES, (ok, message) => assert.ok(ok, message));
  assert.deepEqual(viewFor(restored, player).companionIds, [second.id]);
  act(player, 'dismissCompanion', { actorId: second.id });
  assert(!state.actors.includes(second));
});

test('running long jumps cross a gap, charge distance and animate automatically on observers’ clients', () => {
  const { map, dm, player, other, act, view, who, combat } = table();
  const mover = who(player);
  const pose = createPose(mover, 0);
  map.tiles[4][5] = 'pit';
  map.tiles[4][6] = 'pit';
  combat([player.characterId, other.characterId]);
  assert.throws(() => act(player, 'jump', { x: 5, y: 4 }), /standing long jump/);
  act(player, 'move', { x: 4, y: 4 });
  assert.throws(() => act(player, 'jump', { x: 7, y: 4, override: true }), { status: 403 });
  act(player, 'jump', { x: 7, y: 4 });
  assert.equal(mover.x, 7);
  assert(mover.lastMove.jump);
  assert.equal(view(player).combat.movement, 5);
  const seen = view(other).actors.find(actor => actor.id === mover.id);
  assert(seen.lastMove.jump);
  updatePose(pose, { ...seen, x: 4, y: 4, lastMove: undefined }, 0, map);
  updatePose(pose, seen, 20, map);
  advancePose(pose, 200);
  const mid = displayedPose(map, pose);
  assert(mid.x > 4.5 && mid.x < 7.5 && mid.floor > 0);
  advancePose(pose, 850);
  assert.equal(pose.x, 7.5);
  assert.equal(displayedPose(map, pose).floor, 0);
  assert.throws(() => act(player, 'jump', { x: 9, y: 4 }), /movement left/);
  act(player, 'endTurn');
  assert.throws(() => act(player, 'jump', { x: 8, y: 4 }), /Wait for your turn/);
  act(dm, 'endCombat', { mapId: map.id });
  map.tiles[4][8] = 'wall';
  assert.throws(() => act(dm, 'jump', { actorId: mover.id, x: 9, y: 4, override: true }), /obstacle/);
});

test('a high jump reaches a higher tile and difficult landing can leave the jumper prone', () => {
  const { map, player, act, who } = table();
  map.elevations = { '5,4': 1 };
  map.tiles[4][5] = 'rubble';
  assert.throws(() => act(player, 'jump', { x: 5, y: 4, kind: 'high' }), /adjacent/);
  act(player, 'move', { x: 4, y: 4 });
  who(player).skillBonuses = { acrobatics: -50 };
  act(player, 'jump', { x: 5, y: 4, kind: 'high' });
  assert.equal(who(player).x, 5);
  assert(who(player).conditions.includes('prone'));
});

test('swimming costs extra without a Swim Speed and follows the same preview and range as the committed move', () => {
  const { state, map, dm, player, other, who, act, combat, view } = table();
  map.tiles[4][3] = 'water';
  map.tiles[4][4] = 'water';
  combat([player.characterId, other.characterId]);
  const result = previewMovement(state, player, { plan: true, waypoints: [{ x: 3, y: 4 }, { x: 4, y: 4 }] });
  assert.equal(result.cost, 20);
  assert.equal(result.swimming, 10);
  assert(previewMovementRange(state, player, {}).tiles.some(tile => tile.x === 3 && tile.y === 4 && tile.cost === 10));
  act(player, 'move', { waypoints: [{ x: 3, y: 4 }, { x: 4, y: 4 }], previewRevision: state.revision, turnId: result.turnId });
  assert.equal(view(player).combat.movement, 10);
  assert.equal(who(player).x, 4);
  const swimming = displayedPose(map, createPose(who(player), 0), { actor: who(player) });
  assert.equal(swimming.swimming, true);
  assert(swimming.floor < swimming.groundFloor);
  act(player, 'step', { dx: 1, dy: 0 });
  assert.equal(view(player).combat.movement, 5);
  assert.equal(who(player).x, 5);
  act(dm, 'endCombat', { mapId: map.id });
});

test('native swimming uses its separate allowance and a bridge remains ordinary ground', () => {
  const { state, map, dm, player, other, who, act, combat, view } = table();
  const swimmer = who(player);
  swimmer.sheetOverrides.swimSpeed = 50;
  for (let x = 3; x <= 12; x++) map.tiles[4][x] = 'water';
  combat([player.characterId, other.characterId]);
  const route = previewMovement(state, player, { plan: true, waypoints: [{ x: 10, y: 4 }] });
  assert.equal(route.cost, 40);
  assert.equal(route.remaining, 50);
  assert.equal(route.fitsBudget, true);
  act(player, 'move', { x: 10, y: 4 });
  assert.equal(view(player).combat.movement, 10);
  assert.equal(previewMovement(state, player, { plan: true, waypoints: [{ x: 10, y: 3 }] }).fitsBudget, false);
  act(dm, 'endCombat', { mapId: map.id });
  map.objects.push({ id: 'bridge', type: 'bridge', x: 11, y: 4, rotation: 0 });
  act(player, 'step', { dx: 1, dy: 0 });
  assert.equal(displayedPose(map, createPose(swimmer, 0), { actor: swimmer }).swimming, false);
});

test('an opportunity attack pauses a jump before takeoff and passing resumes the same landing', () => {
  const { player, dm, who, combat, spawn, view, act } = table();
  const enemy = spawn('bandit', 1, 4, 'enemy');
  combat([player.characterId, enemy.id]);
  act(player, 'jump', { x: 4, y: 4 });
  const reaction = view(dm).combat.reaction;
  assert.equal(reaction.kind, 'opportunity');
  assert.equal(who(player).x, 2);
  assert.equal(view(player).combat.movement, 30);
  act(dm, 'resolveReaction', { reactionId: reaction.id, choice: 'pass' });
  assert.equal(who(player).x, 4);
  assert(who(player).lastMove.jump);
  assert.equal(view(player).combat.movement, 20);
});

test('companions catch up over an entire route and both seats receive their walkable path', () => {
  const { map, annex, dm, player, other, act, view, spawn } = table();
  const pet = spawn('wolf', 1, 4);
  act(dm, 'assignCompanion', { actorId: pet.id, ownerId: player.characterId });
  assert.throws(() => act(other, 'setCompanionFollow', { actorId: pet.id, follow: true }), { status: 403 });
  act(player, 'setCompanionFollow', { actorId: pet.id, follow: true });
  act(dm, 'setTile', { mapId: map.id, tile: 'wall', x: 5, y: 4 });
  act(player, 'move', { x: 15, y: 4 });

  assert(pet.lastMove.path.length > 8, 'the pet travels farther than one round of speed');
  assert(pet.lastMove.path.every(({ x, y }) => map.tiles[y][x] !== 'wall'));
  assert.equal(Math.max(Math.abs(15 - pet.x), Math.abs(4 - pet.y)), 1);
  for (const seat of [player, other]) {
    const projected = view(seat).actors.find(actor => actor.id === pet.id);
    assert.deepEqual(projected.lastMove.path, pet.lastMove.path);
  }

  act(dm, 'sendCharacters', { mapId: annex.id, actorIds: [player.characterId] });
  assert.equal(pet.mapId, annex.id);
  assert.equal(pet.lastMove, undefined);
});
