import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOUND_RANGE_FT, spatialMix } from '../public/spatial-audio.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

test('spatial mix follows listener distance, elevation, camera orientation and scene', () => {
  const point = { mapId: 'road', x: 2.5, y: .6, z: 4.5 };
  const near = { ...point, x: 1.5, rightX: 1, rightZ: 0 };
  const far = { ...near, x: 10.5 };
  assert.deepEqual(spatialMix(near, point), { gain: 1, pan: 1 });
  const farMix = spatialMix(far, point);
  assert.ok(farMix.gain > 0 && farMix.gain < .5);
  assert.equal(farMix.pan, -1);
  assert.equal(spatialMix({ ...near, rightX: -1 }, point).pan, -1);
  assert.equal(spatialMix({ ...near, rightX: 0, rightZ: 1 }, point).pan, 0);
  assert.ok(spatialMix({ ...near, y: 4.6 }, point).gain < 1);
  assert.equal(spatialMix({ ...near, x: point.x + SOUND_RANGE_FT / 5 }, point).gain, 0);
  assert.deepEqual(spatialMix({ ...near, mapId: 'cellar' }, point), { gain: 0, pan: 0 });
  assert.deepEqual(spatialMix(undefined, point), { gain: 0, pan: 0 });
  assert.deepEqual(spatialMix(undefined, undefined), { gain: 1, pan: 0 });
});

test('ringing an inventory bell sends a positional cue to the appropriate scene and audience', () => {
  const state = newCampaign();
  const { session: dm } = register(state, 'dm', 'Director');
  const { session: player } = register(state, 'player', 'Bell keeper');
  const { session: guest } = register(state, 'player', 'Listener');
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(dm, 'createMap', { name: 'Listening field', width: 18, height: 12 });
  act(dm, 'activateMap', { mapId: state.maps.find(map => map.name === 'Listening field').id });
  act(player, 'createCharacter', { name: 'Ash', ancestryId: 'human' });
  act(guest, 'createCharacter', { name: 'Wren', ancestryId: 'human' });
  const actor = state.actors.find(entry => entry.id === player.characterId);
  const mapId = actor.mapId;
  act(dm, 'giveItem', { actorId: actor.id, itemId: 'bell' });
  act(player, 'useItem', { itemId: 'bell' });
  const { id, audioCue } = viewFor(state, guest).log.at(-1);
  assert.deepEqual(audioCue, {
    kind: 'bell', startedAt: state.log.at(-1).audioCue.startedAt, mapId, x: actor.x + .5, y: .6, z: actor.y + .5,
  });
  assert.ok(Number.isFinite(audioCue.startedAt));

  act(dm, 'setSceneVision', { mapId, enabled: true, ambient: 'darkness' });
  act(player, 'useItem', { itemId: 'bell' });
  const second = viewFor(state, player).log.at(-1);
  assert.notEqual(second.id, id);
  assert.equal(second.audioCue.kind, 'bell');
  assert.ok(!viewFor(state, guest).log.some(entry => entry.id === second.id));

  const otherMap = state.maps.find(map => map.id !== mapId);
  act(dm, 'sendCharacters', { mapId: otherMap.id, actorIds: [guest.characterId] });
  assert.ok(!viewFor(state, guest).log.some(entry => entry.audioCue));
});
