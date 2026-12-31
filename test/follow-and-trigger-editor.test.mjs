import assert from 'node:assert/strict';
import test from 'node:test';
import { dryRunTrigger, newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';

function table() {
  const map = createMap({ id: 'workshop', name: 'Workshop', width: 14, height: 14 });
  const { id: mapId } = map;
  const state = { ...newCampaign(), maps: [map], mapId, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const follower = register(state, 'player', 'Follower').session;
  const leader = register(state, 'player', 'Leader').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const player = seat => state.actors.find(actor => actor.id === seat.characterId);
  const put = (seat, x, y = 5, fields = {}) => act(dm, 'updateActor', { actorId: seat.characterId, x, y, ...fields });
  for (const seat of [follower, leader]) act(seat, 'createCharacter', { name: seat.name, classId: 'fighter' });
  put(follower, 3);
  put(leader, 6);
  const place = (objectType, x, y, fields = {}) => {
    act(dm, 'placeObject', { mapId, objectType, x, y });
    const id = state.maps[0].objects.at(-1).id;
    act(dm, 'updateObject', { mapId, objectId: id, ...fields });
    return id;
  };
  const object = id => state.maps.find(map => map.id === mapId).objects.find(prop => prop.id === id);
  const startFollow = () => act(follower, 'setPartyFollow', { targetId: leader.characterId });
  return { state, dm, follower, leader, act, player, put, startFollow, place, object, mapId };
}

test('follow is private, persists on reconnect and uses a visible route without overlap or cycles', () => {
  const { state, dm, follower, leader, act, player, startFollow, mapId } = table();
  assert.throws(() => act(leader, 'setPartyFollow', { actorId: follower.characterId, targetId: leader.characterId }), { status: 403 });
  assert.throws(() => act(dm, 'setPartyFollow', { actorId: follower.characterId, targetId: leader.characterId }), { status: 403 });
  startFollow();
  assert.throws(() => act(leader, 'setPartyFollow', { targetId: follower.characterId }), /circular/);
  act(dm, 'setTile', { mapId, tile: 'wall', x: 4, y: 5 });
  act(leader, 'move', { x: 11, y: 5 });
  const character = player(follower);
  assert(character.lastMove.path.length > 2);
  assert(!character.lastMove.path.some(point => point.x === 4 && point.y === 5));
  assert(Math.max(Math.abs(11 - character.x), Math.abs(5 - character.y)) <= 3);
  assert.notDeepEqual([character.x, character.y], [11, 5]);
  assert.equal(viewFor(state, leader).actors.find(actor => actor.id === character.id).partyFollow, undefined);
  const loaded = JSON.parse(JSON.stringify(state));
  const reconnect = register(loaded, 'player', 'Follower').session;
  assert.equal(viewFor(loaded, reconnect).actors.find(actor => actor.id === character.id).partyFollow.leaderId, leader.characterId);
  act(dm, 'setGamePause', { paused: true });
  assert.equal(act(follower, 'cancelPartyFollow'), true);
  assert.equal(player(follower).partyFollow, undefined);
  act(dm, 'setGamePause', { paused: false });
  const before = character.lastMove.id;
  act(leader, 'step', { dx: 1, dy: 0 });
  assert.equal(player(follower).lastMove.id, before);
});

test('a follower closes up behind the leader over walking steps and a long route', () => {
  const { state, leader, follower, act, player, put, startFollow } = table();
  put(follower, 5);
  startFollow();
  act(leader, 'step', { dx: 1, dy: 0 });
  assert.equal(player(follower).x, 6);
  act(leader, 'step', { dx: 1, dy: 0 });
  assert.equal(player(follower).x, 7);
  act(leader, 'move', { x: 12, y: 7 });
  const active = player(follower);
  const trail = player(leader).lastMove.path.at(-2);
  assert.deepEqual([active.x, active.y], [trail.x, trail.y]);
  const journalled = viewFor(state, leader).actors.find(actor => actor.id === active.id);
  assert.deepEqual(journalled.lastMove.path, active.lastMove.path);
});

test('follow handles blocked paths, manual movement, encounters and separate scenes', () => {
  const { state, dm, follower, leader, act, player, startFollow, mapId } = table();
  startFollow();
  for (const [x, y] of [[2,4],[3,4],[4,4],[2,5],[4,5],[2,6],[3,6],[4,6]]) {
    act(dm, 'setTile', { mapId, x, y, tile: 'wall' });
  }
  act(leader, 'step', { dx: 1, dy: 0 });
  assert.equal(player(follower).partyFollow.status, 'blocked');
  assert.equal(player(follower).x, 3);
  act(dm, 'setTile', { mapId, x: 4, y: 5, tile: 'grass' });
  act(follower, 'step', { dx: 1, dy: 0 });
  assert.equal(player(follower).partyFollow, undefined);
  startFollow();
  act(dm, 'startCombat', { mapId, actorIds: [leader.characterId, follower.characterId] });
  assert.equal(player(follower).partyFollow, undefined);
  act(dm, 'endCombat', { mapId });
  startFollow();
  act(dm, 'createMap', { name: 'Separate room', width: 12, height: 12 });
  act(dm, 'updateActor', { actorId: leader.characterId, mapId: state.maps.at(-1).id, x: 3, y: 3 });
  assert.equal(player(follower).partyFollow, undefined);
  assert.equal(player(follower).mapId, mapId);
});

test('a follower waits when the leader disappears into darkness and resumes on visible movement', () => {
  const { dm, follower, leader, act, player, startFollow, mapId } = table();
  startFollow();
  act(dm, 'setSceneVision', { mapId, enabled: true, ambient: 'darkness' });
  // Simulate the DM piloting the leader so the leader's own path is available.
  act(dm, 'move', { actorId: leader.characterId, x: 8, y: 5 });
  assert.equal(player(follower).x, 3);
  assert.equal(player(follower).partyFollow.status, 'waiting');
  act(dm, 'setSceneVision', { mapId, enabled: true, ambient: 'bright' });
  act(leader, 'step', { dx: 1, dy: 0 });
  assert(player(follower).x > 3);
  assert.equal(player(follower).partyFollow.status, 'following');
});

test('a follower stops on an armed trap and may cancel while its staged saving throw is reviewed', () => {
  const { state, dm, follower, leader, act, player, startFollow, place, object, mapId } = table();
  for (const y of [4, 6]) for (let x = 1; x < 12; x++) act(dm, 'setTile', { mapId, x, y, tile: 'wall' });
  const trap = place('spike-trap', 5, 5, { hidden: true, armed: true, dc: 1 });
  startFollow();
  player(follower).heroicInspiration = true;
  act(follower, 'setGameplayReviewPreference', { enabled: true });
  act(leader, 'move', { x: 11, y: 5 });
  const pending = viewFor(state, follower).gameplayReview;
  assert(pending?.id);
  assert.deepEqual(viewFor(state, leader).gameplayReview, { waiting: true });
  assert.equal(player(follower).x, 3);
  assert.equal(object(trap).armed, true);
  act(follower, 'cancelPartyFollow');
  assert.equal(player(follower).partyFollow, undefined);
  act(follower, 'decideGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId, decision: 'keep' });
  assert.equal(player(leader).x, 11);
  assert.equal(player(follower).x, 5);
  assert.equal(player(follower).partyFollow, undefined);
  assert.equal(object(trap).armed, false);
  assert.equal(state.gameplayRollReview, undefined);
});

test('draft simulation executes ordered effects on a copy and respects conditions, queue and reset', () => {
  const { state, dm, follower, act, place, object, mapId } = table();
  const lever = place('lever', 3, 6);
  const door = place('wood-door', 8, 5);
  const condition = place('lever', 4, 6);
  const data = { mapId, objectId: lever, trigger: {
    event: 'use', reset: 'manual', condition: { targetId: condition, field: 'on', value: false },
    effects: [{ targetId: door, action: 'open' }, { targetId: door, action: 'close', delay: 2 }],
  } };
  assert.throws(() => dryRunTrigger(state, follower, data), { status: 403 });
  assert.throws(() => dryRunTrigger(state, { ...dm, previewActorId: follower.characterId }, data), { status: 403 });
  const before = structuredClone(state);
  const result = dryRunTrigger(state, dm, data);
  assert.equal(result.status, 'activated');
  assert.deepEqual(result.steps.map(row => [row.step, row.action, row.accepted]), [[0, 'open', true], [2, 'close', true]]);
  assert.deepEqual(state, before);
  act(dm, 'updateObject', data);
  act(follower, 'interactObject', { objectId: lever });
  assert.equal(object(door).open, true);
  assert.equal(dryRunTrigger(state, dm, data).status, 'fired');
  act(dm, 'advanceTriggers', { mapId });
  assert.equal(object(door).open, true);
  act(dm, 'advanceTriggers', { mapId });
  assert.equal(object(door).open, false);
  act(dm, 'resetObjectTrigger', { mapId, objectId: lever });
  act(follower, 'interactObject', { objectId: condition });
  assert.equal(dryRunTrigger(state, dm, data).status, 'condition-failed');
  assert.throws(() => dryRunTrigger(state, dm, { ...data, trigger: { ...data.trigger, effects: [{ targetId: door, action: 'ignite' }] } }), /valid target and effect/);
  act(dm, 'updateObject', { mapId, objectId: door, open: true });
  act(dm, 'updateActor', { actorId: follower.characterId, x: 8, y: 5 });
  const blocked = dryRunTrigger(state, dm, { ...data, trigger: {
    event: 'use', reset: 'auto', effects: [{ targetId: door, action: 'close' }],
  } });
  assert.equal(blocked.steps[0].accepted, false);
  assert.equal(object(door).open, true);
});

test('switch editor saves order with the trigger and tests correct and wrong pulls independently', () => {
  const { state, dm, follower, act, place, object, mapId } = table();
  const first = place('lever', 3, 6);
  const second = place('lever', 4, 6);
  const anchor = place('lever', 5, 8, { hidden: true, name: 'Secret puzzle control' });
  const door = place('wood-door', 8, 5);
  const data = {
    mapId, objectId: anchor,
    trigger: { event: 'sequence', reset: 'auto', effects: [{ targetId: door, action: 'open' }] },
    sequence: { order: [first, second], failureEffects: [{ targetId: door, action: 'lock' }] },
  };
  assert.throws(() => act(dm, 'updateObject', data), /valid target and effect/);
  assert.equal(object(anchor).trigger, undefined);
  data.sequence.failureEffects[0].action = 'close';
  const before = structuredClone(state);
  assert.deepEqual(dryRunTrigger(state, dm, data).switches, [{ id: first, status: 'progress' }, { id: second, status: 'success' }]);
  const wrong = dryRunTrigger(state, dm, { ...data, wrongSwitch: true });
  assert.equal(wrong.status, 'wrong-switch');
  assert.deepEqual(wrong.steps, [{ step: 0, targetId: door, action: 'close', accepted: true }]);
  assert.deepEqual(state, before);
  act(dm, 'updateObject', data);
  const serialized = JSON.stringify(viewFor(state, follower));
  assert(!serialized.includes('Secret puzzle control'));
  assert(!serialized.includes('failureEffects'));
  act(follower, 'interactObject', { objectId: second });
  assert.equal(object(anchor).switchPuzzle.progress, 0);
  act(follower, 'interactObject', { objectId: first });
  assert.equal(object(anchor).switchPuzzle.progress, 1);
  act(follower, 'interactObject', { objectId: second });
  assert.equal(object(anchor).switchPuzzle.completed, true);
  assert.equal(object(door).open, true);
  act(dm, 'resetPuzzle', { mapId, objectId: anchor });
  assert.equal(object(anchor).switchPuzzle.completed, false);
});
