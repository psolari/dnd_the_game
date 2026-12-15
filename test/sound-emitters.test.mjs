import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { spatialMix } from '../public/spatial-audio.mjs';

function setup({ travel = false } = {}) {
  const state = newCampaign();
  const { session: dm } = register(state, 'dm', 'Director');
  const { session: player } = register(state, 'player', 'Listener');
  const act = (session, type, data) => perform(state, session, { type, ...data });
  const name = 'Emitter test';
  act(dm, travel ? 'createTravelMap' : 'createMap', { name, width: 20, height: 12 });
  const mapId = state.maps.find(map => map.name === name).id;
  act(dm, 'activateMap', { mapId });
  act(player, 'createCharacter', { name: 'Alder', ancestryId: 'human' });
  return {
    state, dm, player, act, mapId,
    admin: (type, data) => act(dm, type, { mapId, ...data }),
    map: () => state.maps.find(map => map.id === mapId),
    projected: (session, from = state) => viewFor(from, session).maps.find(map => map.id === mapId)?.soundscape.emitters,
  };
}

test('emitters support independent controls, map-local targets and persistent configuration', () => {
  const { state, dm, player, act, mapId, admin, map, projected } = setup();
  const target = { x: 17, y: 4 };
  const soundId = 'waterfall';
  assert.deepEqual(projected(dm), []);
  assert.throws(() => act(player, 'saveSoundEmitter', { mapId, target, soundId }), { status: 403 });
  assert.throws(() => admin('saveSoundEmitter', { target: { objectId: 'other-map' }, soundId }), { status: 404 });
  assert.throws(() => admin('saveSoundEmitter', { target: { x: 20, y: 0 }, soundId }), { status: 400 });
  assert.throws(() => admin('saveSoundEmitter', { target, soundId: 'missing' }), { status: 400 });
  assert.throws(() => admin('saveSoundEmitter', { target, soundId, range: 5 }), { status: 400 });
  assert.throws(() => admin('saveSoundEmitter', { target, soundId, volume: null }), { status: 400 });
  assert.deepEqual(projected(dm), []);

  admin('saveSoundEmitter', { target, soundId, range: 30, volume: 50 });
  admin('saveSoundEmitter', { target: { x: 2, y: 2 }, soundId, range: 120, volume: 70 });
  const [first, second] = map().soundscape.emitters;
  assert.notEqual(first.id, second.id);
  assert.deepEqual(projected(player), []);
  assert.throws(() => act(player, 'setSoundEmitterPlaying', { mapId, emitterId: first.id, playing: true }), { status: 403 });
  admin('setSoundEmitterPlaying', { emitterId: first.id, playing: true });
  admin('setSoundEmitterPlaying', { emitterId: second.id, playing: true });
  const startedAt = first.startedAt;
  assert.ok(Number.isFinite(startedAt));
  admin('saveSoundEmitter', { emitterId: first.id, volume: 20, range: 25 });
  assert.equal(first.startedAt, startedAt);
  assert.deepEqual(projected(player)[0], {
    id: first.id, soundId, name: 'Waterfall', startedAt, volume: 20, range: 25, position: target,
  });
  assert.throws(() => admin('resizeMap', { width: 15, height: 12, confirmCrop: true }), { status: 409, message: /sound emitter/ });
  assert.deepEqual(projected(player, JSON.parse(JSON.stringify(state))), projected(player));
  admin('setSoundEmitterPlaying', { emitterId: first.id, playing: false });
  assert.equal(projected(dm)[0].startedAt, null);
  assert.deepEqual(projected(player).map(emitter => emitter.id), [second.id]);
  admin('removeSoundEmitter', { emitterId: first.id });
  assert.deepEqual(projected(dm).map(emitter => emitter.id), [second.id]);
  admin('sendCharacters', { mapId: state.maps[0].id, actorIds: [player.characterId] });
  assert.equal(projected(player), undefined);
});

test('prop emitters follow their target and stay out of views when hidden, private, unseen or missing', () => {
  const { dm, player, admin, map, projected } = setup();
  admin('placeObject', { x: 1, y: 1, objectType: 'portal' });
  const [object] = map().objects;
  admin('saveSoundEmitter', { target: { objectId: object.id }, soundId: 'portal' });
  const [emitter] = map().soundscape.emitters;
  admin('setSoundEmitterPlaying', { emitterId: emitter.id, playing: true });
  const startedAt = projected(player)[0].startedAt;
  admin('updateObject', { objectId: object.id, x: 3, y: 5 });
  assert.deepEqual(projected(player)[0].position, { x: 3, y: 5, width: 1, height: 1 });
  assert.equal(projected(player)[0].startedAt, startedAt);
  assert.equal(projected(player)[0].target, undefined);

  admin('updateObject', { objectId: object.id, hidden: true });
  assert.deepEqual(projected(player), []);
  assert.equal(projected(dm)[0].propHidden, true);
  admin('setVisionPreview', { actorId: player.characterId });
  assert.deepEqual(projected(dm), []);
  assert.throws(() => admin('removeSoundEmitter', { emitterId: emitter.id }), { status: 409 });
  admin('setVisionPreview', { actorId: null });
  admin('updateObject', { objectId: object.id, hidden: false });
  admin('saveSoundEmitter', { emitterId: emitter.id, hidden: true });
  assert.deepEqual(projected(player), []);
  admin('saveSoundEmitter', { emitterId: emitter.id, hidden: false });
  admin('setSceneVision', { enabled: true, ambient: 'darkness' });
  assert.deepEqual(projected(player), []);
  admin('setSceneVision', { enabled: true, ambient: 'bright' });
  assert.equal(projected(player).length, 1);
  admin('deleteObject', { objectId: object.id });
  assert.deepEqual(projected(player), []);
  assert.equal(projected(dm)[0].unavailable, 'Prop unavailable');
  assert.equal(projected(dm)[0].position, null);
  admin('saveSoundEmitter', { emitterId: emitter.id, target: { x: 3, y: 5 } });
  assert.equal(projected(player)[0].startedAt, startedAt);
});

test('travelling keeps tile emitters anchored and silences prop emitters while scenery moves', () => {
  const { admin, map, projected, player } = setup({ travel: true });
  admin('placeObject', { x: map().spawn.x, y: map().spawn.y - 1, objectType: 'lantern' });
  const object = map().objects.at(-1);
  const tile = { x: object.x, y: object.y };
  admin('saveSoundEmitter', { target: { objectId: object.id }, soundId: 'hearth' });
  admin('saveSoundEmitter', { target: tile, soundId: 'river' });
  const [prop, location] = map().soundscape.emitters;
  admin('setSoundEmitterPlaying', { emitterId: prop.id, playing: true });
  admin('setSoundEmitterPlaying', { emitterId: location.id, playing: true });
  assert.equal(projected(player).length, 2);
  admin('setTravelMotion', { moving: true });
  assert.deepEqual(projected(player).map(({ id, position }) => [id, position]), [[location.id, tile]]);
});

test('emitter range adjusts the fade without changing default positioned layers', () => {
  const listener = { mapId: 'lane', x: .5, y: .6, z: .5, rightX: 1, rightZ: 0 };
  const source = { mapId: 'lane', x: 6.5, y: .6, z: .5 };
  assert.equal(spatialMix(listener, { ...source, range: 30 }).gain, 0);
  assert.ok(spatialMix(listener, { ...source, range: 120 }).gain > spatialMix(listener, source).gain);
  assert.equal(spatialMix(listener, source).pan, 1);
});
