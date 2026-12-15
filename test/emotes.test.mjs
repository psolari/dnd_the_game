import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';
import { EMOTES, EMOTE_COOLDOWN_MS } from '../public/emotes.mjs';
import { emotePose } from '../public/emote-motion.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { actorMesh } from '../public/world-terrain.mjs';

function table() {
  const state = newCampaign();
  const map = createMap({ id: 'stage', name: 'Stage', width: 15, height: 12 });
  map.spawn = { x: 2, y: 4 };
  const other = createMap({ id: 'elsewhere', name: 'Elsewhere', width: 15, height: 12 });
  Object.assign(state, { maps: [map, other], mapId: map.id, actors: [] });
  const player = register(state, 'player', 'Performer').session;
  const guest = register(state, 'player', 'Guest').session;
  const dm = register(state, 'dm', 'Director').session;
  const act = (session, type, data) => perform(state, session, { type, ...data });
  act(player, 'createCharacter', { name: 'Alder', ancestryId: 'human' });
  act(guest, 'createCharacter', { name: 'Birch', ancestryId: 'human' });
  const [actor, observer] = state.actors;
  Object.assign(observer, { x: 6, y: 4 });
  return { state, map, other, player, guest, dm, actor, observer, act };
}

test('an emote reaches visible viewers without changing the turn, sheet, or Chronicle', t => {
  t.mock.method(Date, 'now', () => 5000);
  const { state, map, player, guest, dm, actor, observer, act } = table();
  const combat = { order: [{ id: observer.id }, { id: actor.id }], index: 0, activeId: observer.id, action: true, movement: 30 };
  state.encounters[map.id] = combat;
  const before = structuredClone(combat);
  const logLength = state.log.length;
  const hp = actor.hp;
  act(player, 'playEmote', { emoteId: 'salute' });
  for (const session of [player, guest, dm]) {
    const seen = viewFor(state, session).actors.find(creature => creature.id === actor.id);
    assert.deepEqual(seen.emote, { id: 'salute', startedAt: 5000 });
  }
  assert.deepEqual(combat, before);
  assert.equal(actor.hp, hp);
  assert.equal(state.log.length, logLength);
  const expiry = 5000 + EMOTES.find(emote => emote.id === 'salute').duration;
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(viewFor(restored, player, { now: expiry }).actors.find(creature => creature.id === actor.id).emote, undefined);
  assert.equal(viewFor(restored, dm, { now: expiry }).actors.find(creature => creature.id === actor.id).emote, undefined);
});

test('the server validates actor control, posture, the emote ID and repeats', t => {
  let now = 5000;
  t.mock.method(Date, 'now', () => now);
  const { player, guest, actor, act } = table();
  assert.throws(() => act(guest, 'playEmote', { actorId: actor.id, emoteId: 'bow' }), { status: 403 });
  assert.throws(() => act(player, 'playEmote', { emoteId: 'unknown' }), { status: 400 });
  actor.seatedAt = 'seat';
  assert.throws(() => act(player, 'playEmote', { emoteId: 'dance' }), { status: 409 });
  act(player, 'playEmote', { emoteId: 'wave' });
  assert.throws(() => act(player, 'playEmote', { emoteId: 'laugh' }), { status: 409 });
  now += EMOTE_COOLDOWN_MS;
  act(player, 'playEmote', { emoteId: 'laugh' });
  assert.equal(actor.emote.id, 'laugh');
  actor.conditions = ['unconscious'];
  assert.throws(() => act(player, 'playEmote', { emoteId: 'cheer' }), { status: 409 });
});

test('emotes respect hidden actors, line of sight, player preview and split-storey views', t => {
  t.mock.method(Date, 'now', () => 5000);
  const { state, map, other, player, guest, dm, actor, observer, act } = table();
  const find = (session, id) => viewFor(state, session).actors.find(creature => creature.id === id);
  act(dm, 'spawnActor', { mapId: map.id, kind: 'npc', name: 'Hidden lookout', hidden: true, x: 4, y: 4 });
  const hidden = state.actors.at(-1);
  act(dm, 'playEmote', { actorId: hidden.id, emoteId: 'wave' });
  assert.equal(find(dm, hidden.id).emote.id, 'wave');
  assert.equal(find(guest, hidden.id), undefined);
  act(player, 'playEmote', { emoteId: 'point' });
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  act(dm, 'setTile', { mapId: map.id, x: 5, y: 4, tile: 'wall' });
  assert.equal(find(guest, actor.id), undefined);
  act(dm, 'setVisionPreview', { actorId: observer.id });
  assert.equal(find(dm, actor.id), undefined);
  assert.throws(() => act(dm, 'playEmote', { actorId: hidden.id, emoteId: 'bow' }), { status: 409 });
  act(dm, 'setVisionPreview', { actorId: null });
  act(dm, 'setSceneVision', { mapId: map.id, enabled: false });
  other.storey = { rootId: map.id, level: 1 };
  act(dm, 'sendCharacters', { mapId: other.id, actorIds: [observer.id] });
  assert.equal(find(guest, actor.id), undefined);
  assert.equal(find(player, actor.id).emote.id, 'point');
  act(player, 'move', { x: 3, y: 4 });
  assert.equal(find(player, actor.id).emote, undefined);
});

test('all eight gestures change the miniature and hold a distinct reduced-motion pose', () => {
  const actor = { kind: 'player', hp: 10, weaponId: 'longsword', shieldId: 'shield' };
  const state = { x: 0, z: 0, floor: 0, yaw: 0, phase: 0, gait: 0 };
  const render = emote => {
    const mesh = new Mesh();
    actorMesh(mesh, actor, state, { emote });
    assert.ok(mesh.values.every(Number.isFinite));
    return JSON.stringify(mesh.values);
  };
  const silhouettes = new Set([render()]);
  assert.equal(EMOTES.length, 8);
  for (const { id, duration } of EMOTES) {
    assert.notDeepEqual(emotePose(id, 320), emotePose(id, duration - 160));
    const holding = emotePose(id, 320, true);
    assert.deepEqual(holding, emotePose(id, duration - 160, true));
    const silhouette = render(holding);
    assert.ok(!silhouettes.has(silhouette), `${id} needs a separate pose`);
    silhouettes.add(silhouette);
    assert.equal(emotePose(id, duration), null);
  }
});
