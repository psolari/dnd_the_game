import assert from 'node:assert/strict';
import test from 'node:test';
import { createTravelPlayback, materializeRoute, travelDistance, travelFrame, travelScenery, travelSightLevels } from '../public/travel-route.mjs';
import { createPose, displayedPose } from '../public/world-motion.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap, isWalkable } from '../src/maps.mjs';
import { standardObject } from '../src/map-prefabs.mjs';
import { addTravelLeadingRow, createTravelMap, projectTravelMap, setTravelMotion, setTravelPace, travelActionBlocked } from '../src/travel.mjs';

function setup() {
  const state = { maps: [], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'The Green Road', blueprint: 'forest-road', pace: 1 });
  const map = state.maps[0];
  state.mapId = map.id;
  state.actors.push({ id: 'traveller', mapId: map.id, kind: 'player', ...map.spawn });
  return { state, map, current: () => state.maps.find(entry => entry.id === state.mapId) };
}

test('travel scrolls past a stationary party and pauses on a playable route window', () => {
  const { state, current } = setup();
  const startedAt = 1000;
  setTravelMotion(state, { moving: true }, { now: startedAt });
  const moving = current();
  const partyPosition = [state.actors[0].x, state.actors[0].y];
  const frame = travelFrame(moving, 4800);
  assert.equal(frame.moving, true);
  assert.ok(Math.abs(frame.shift - 0.8) < 1e-9);
  assert.deepEqual(frame.map.tiles, materializeRoute(moving, 3).tiles);
  assert.equal(travelFrame(moving, 4900, frame.window).map, null);
  assert.deepEqual([state.actors[0].x, state.actors[0].y], partyPosition);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'move', mapId: 'other' }), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'useItem', lightAction: 'drop' }), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'useItem', lightAction: 'light' }), false);
  assert.equal(travelActionBlocked(state, { role: 'dm' }, { type: 'startCombat', mapId: 'other' }), true);
  assert.equal(travelActionBlocked(state, { role: 'dm' }, { type: 'carveDungeon' }), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'chat' }), false);

  setTravelMotion(state, { moving: false }, { now: 4800 });
  const paused = current();
  assert.equal(paused.travel.startedAt, null);
  assert.equal(paused.travel.distance, 4);
  assert.deepEqual(paused.tiles, materializeRoute(moving, 4).tiles);
  assert.equal(isWalkable(paused, ...partyPosition), true);
  assert.equal(travelActionBlocked(state, { role: 'player', characterId: 'traveller' }, { type: 'move' }), false);
  assert.equal(travelFrame(paused, 9999).moving, false);
  assert.equal(setTravelMotion(state, { moving: false }), false);
});

test('starting and resuming keep the party on their selected tiles', () => {
  const { state, map, current } = setup();
  const first = state.actors[0];
  const offRoad = x => ({ x, y: map.tiles.findIndex((_, y) => isWalkable(map, x, y)) });
  Object.assign(first, offRoad(map.travel.pathX - 2));
  const second = { id: 'another', mapId: map.id, kind: 'player', ...offRoad(map.travel.pathX + 2) };
  state.actors.push(second);
  const tiles = () => state.actors.map(({ x, y }) => [x, y]);
  const chosen = tiles();
  setTravelMotion(state, { moving: true }, { now: 1000 });
  assert.deepEqual(tiles(), chosen);

  setTravelMotion(state, { moving: false }, { now: 9000 });
  assert.ok(state.actors.every(({ x, y }) => isWalkable(current(), x, y)));
  Object.assign(first, { ...current().spawn });
  Object.assign(second, { x: map.travel.pathX + 1, y: 2 });
  const regrouped = tiles();
  setTravelMotion(state, { moving: true }, { now: 10000 });
  assert.deepEqual(tiles(), regrouped);
});

test('pausing only relocates characters whose tiles are now blocked', () => {
  const { state, map, current } = setup();
  const first = state.actors[0];
  const second = { id: 'another', mapId: map.id, kind: 'player', x: first.x + 1, y: first.y };
  state.actors.push(second);
  map.tiles[first.y - 1][first.x] = 'tree';
  const [x, y] = [first.x, first.y];
  const standing = { x: second.x, y: second.y };
  setTravelMotion(state, { moving: true }, { now: 1000 });
  assert.deepEqual([first.x, first.y], [x, y]);

  setTravelMotion(state, { moving: false }, { now: 2000 });
  assert.equal(current().tiles[y][x], 'tree');
  assert.equal(isWalkable(current(), first.x, first.y), true);
  assert.equal(Math.max(Math.abs(first.x - x), Math.abs(first.y - y)), 1);
  assert.deepEqual({ x: second.x, y: second.y }, standing);
  assert.notDeepEqual([first.x, first.y], [second.x, second.y]);
});

test('travellers walk in place until paused or opted out', () => {
  const { state, current } = setup();
  setTravelMotion(state, { moving: true }, { now: 1000 });
  const actor = { ...state.actors[0], hp: 10 };
  const pose = createPose(actor, 0);
  const frame = (now, fields = {}, reducedMotion = false) =>
    displayedPose(current(), pose, { actor: { ...actor, ...fields }, now, reducedMotion });
  const first = frame(1550);
  const later = frame(1825);
  assert.ok(first.gait > 0 && later.gait > 0);
  assert.notEqual(later.phase, first.phase);
  assert.deepEqual([later.x, later.z], [pose.x, pose.z]);
  assert.equal(pose.gait, 0);
  assert.equal(frame(1825, { travelWalking: false }).gait, 0);
  assert.equal(frame(1825, {}, true).gait, 0);
  assert.equal(frame(1825, { hp: 0 }).gait, 0);
  assert.equal(frame(1825, { kind: 'npc' }).gait, 0);
  setTravelMotion(state, { moving: false }, { now: 2000 });
  assert.equal(frame(2100).gait, 0);
});

test('players can change their own travel walk animation while the route keeps moving', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const walker = register(state, 'player', 'Walker').session;
  const rider = register(state, 'player', 'Rider').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(walker, 'createCharacter', { name: 'Linden' });
  act(rider, 'createCharacter', { name: 'Fern' });
  act(dm, 'createTravelMap', { name: 'Old Road' });
  const mapId = state.maps.at(-1).id;
  act(dm, 'activateMap', { mapId });
  act(dm, 'setTravelMotion', { mapId, moving: true });
  const actorIn = (view, id) => view.actors.find(actor => actor.id === id);
  const before = viewFor(state, walker);
  const original = actorIn(before, rider.characterId);
  assert.equal(original.travelWalking, true);
  assert.throws(() => act(walker, 'setTravelWalking', { actorId: rider.characterId, enabled: false }), { status: 403 });
  assert.throws(() => act(rider, 'setTravelWalking', { enabled: 'off' }), { status: 400 });
  act(rider, 'setTravelWalking', { enabled: false });
  const recovered = viewFor(structuredClone(state), walker);
  const horse = actorIn(recovered, rider.characterId);
  assert.equal(horse.travelWalking, false);
  assert.equal(actorIn(recovered, walker.characterId).travelWalking, true);
  assert.deepEqual([horse.x, horse.y], [original.x, original.y]);
  assert.equal(recovered.maps[0].travel.startedAt, before.maps[0].travel.startedAt);
  act(dm, 'setTravelWalking', { actorId: rider.characterId, enabled: true });
  assert.equal(actorIn(viewFor(state, walker), rider.characterId).travelWalking, true);
});

test('NPCs and dropped equipment stay at a saved stop while the terrain and authored props repeat', () => {
  const { state, current } = setup();
  setTravelMotion(state, { moving: true }, { now: 1000 });
  setTravelMotion(state, { moving: false }, { now: 3500 });
  const paused = current();
  const npc = { id: 'npc', mapId: paused.id, kind: 'enemy', x: 6, y: 10 };
  state.actors.push(npc);
  state.exploration = { traveller: { [`${paused.id}:${paused.travel.distance}`]: { '7,10': ['road', 0] } } };
  paused.elevations = { '2,10': 2 };
  paused.objects.push(standardObject('loot', 'chest', 7, 10, { items: ['rope'] }));
  paused.objects.push(standardObject('lantern', 'lantern', 7, 11, { light: { itemId: 'lantern-hooded' } }));
  state.combat = {};
  assert.throws(() => setTravelMotion(state, { moving: true }), /Finish the encounter/);
  state.combat = null;
  setTravelMotion(state, { moving: true }, { now: 5000 });

  assert.equal(state.maps.length, 2);
  const stop = state.maps.find(entry => !entry.travel);
  assert.equal(npc.mapId, stop.id);
  assert.equal(stop.elevations['2,10'], 2);
  assert.deepEqual(stop.objects.find(object => object.id === 'loot')?.items, ['rope']);
  assert.equal(stop.objects.find(object => object.id === 'lantern').light.itemId, 'lantern-hooded');
  assert.deepEqual(state.exploration.traveller[stop.id], { '7,10': ['road', 0] });
  assert.deepEqual(current().objects.find(object => object.id === 'loot')?.items, ['rope']);
  assert.equal(current().objects.some(object => object.id === 'lantern'), false);
  assert.equal(current().elevations['2,10'], 2);
  assert.equal(travelDistance(current().travel, 5500), 3.5);
});

test('a custom scenery pattern repeats and its restricted projection omits the source recipe', () => {
  const source = createMap({ id: 'custom', name: 'Road study', width: 10, height: 7 });
  source.tiles[0][1] = 'stone';
  source.elevations = { '1,0': 2 };
  source.objects.push(
    standardObject('tree', 'oak', 2, 1),
    standardObject('secret', 'secret-door', 1, 1, { hidden: true, text: 'Secret room' }),
  );
  const state = { maps: [source], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'Repeat Study', blueprint: 'map', sourceMapId: source.id, pace: 1 });
  const map = state.maps[1];
  state.mapId = map.id;
  assert.equal(map.tiles[0][1], 'stone');
  assert.equal(map.tiles[7][1], 'stone');
  assert.equal(map.elevations['1,7'], 2);
  assert.ok(map.objects.some(object => object.type === 'oak'));
  assert.ok(!JSON.stringify(map).includes('Secret room'));
  source.tiles[0][1] = 'wall';
  assert.equal(materializeRoute(map, 0).tiles[0][1], 'stone', 'editing the source does not rewrite a saved blueprint');

  setTravelMotion(state, { moving: true }, { now: 1000 });
  const projection = projectTravelMap(state.maps[1], { restricted: true, now: 2000 });
  assert.equal(projection.travel.recipe, undefined);
  assert.equal(projection.travel.projectedAt, 1);
  assert.equal(projection.travel.sampledAt, 2000);
  assert.equal(projectTravelMap(state.maps[1], { now: 2000 }).travel.sampledAt, 2000);
  assert.equal(state.maps[1].travel.sampledAt, undefined);
  projection.tiles = projection.tiles.map(row => row.map(() => 'unseen'));
  const frame = travelFrame(projection, 4750);
  assert.ok(frame.map.tiles.every(row => row.every(cell => cell === 'unseen')));
});

test('edits to a legacy route repeat from the edited stop with terrain and prop details intact', () => {
  const source = createMap({ id: 'legacy', name: 'Cliff trail', width: 12, height: 7 });
  source.objects.push(standardObject('flowers', 'flowers', 2, 4));
  const state = { maps: [source], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'Cliff journey', blueprint: 'map', sourceMapId: source.id, pace: 1 });
  const current = () => state.maps[1];
  state.mapId = current().id;
  setTravelMotion(state, { moving: true }, { now: 1000 });
  setTravelMotion(state, { moving: false }, { now: 4000 });
  const edited = current();
  assert.equal(edited.travel.distance, 3);
  assert.equal(edited.travel.recipe.windowStart, undefined);
  const removed = edited.objects.find(object => object.x === 2 && object.y === 7);
  assert.ok(removed);
  edited.objects = edited.objects.filter(object => object !== removed);
  edited.tiles[7][edited.travel.pathX] = 'sand';
  edited.elevations['4,7'] = 1;
  edited.roofOverrides['4,7'] = 'cover';
  edited.elevationLinks['4,7:4,8'] = 'stairs';
  edited.spawn = { x: 6, y: 7 };
  edited.objects.push(
    standardObject('bench', 'bench', 3, 7, { rotation: 1, name: 'Rest here' }),
    standardObject('door', 'wood-door', 7, 7, { open: true }),
    standardObject('lever', 'lever', 7, 8, { linkId: 'door' }),
    standardObject('plate', 'pressure-plate', 8, 8, {
      trigger: { event: 'enter', reset: 'auto', effects: [{ targetId: 'door', action: 'open' }] },
    }),
  );

  setTravelMotion(state, { moving: true }, { now: 5000 });
  assert.equal(state.maps.length, 2, 'scenery edits do not require another map');
  assert.deepEqual(current().tiles, edited.tiles);
  assert.deepEqual(current().objects, edited.objects);
  assert.deepEqual(current().spawn, edited.spawn);
  const saved = JSON.parse(JSON.stringify(current()));
  const next = travelFrame(saved, 6000).map;
  assert.equal(next.tiles[8][edited.travel.pathX], 'sand');
  assert.equal(next.objects.find(object => object.id === 'bench').y, 8);
  assert.equal(next.elevations['4,8'], 1);
  assert.equal(next.roofOverrides['4,8'], 'cover');
  assert.equal(next.elevationLinks['4,8:4,9'], 'stairs');

  const repeated = materializeRoute(saved, edited.travel.distance + edited.height);
  assert.deepEqual(repeated.tiles, edited.tiles);
  assert.equal(repeated.objects.some(object => object.x === 2 && object.y === 7), false);
  const [bench, door, lever, plate] = ['bench', 'wood-door', 'lever', 'pressure-plate']
    .map(type => repeated.objects.find(object => object.type === type));
  assert.notEqual(bench.id, 'bench');
  assert.deepEqual([bench.x, bench.y, bench.rotation, bench.name], [3, 7, 1, 'Rest here']);
  assert.equal(door.open, true);
  assert.equal(lever.linkId, door.id);
  assert.equal(plate.trigger.effects[0].targetId, door.id);
});

test('edited scenery never exposes hidden props or private object fields in player scenery', () => {
  const source = createMap({ id: 'meadow', name: 'Meadow', width: 12, height: 7 });
  const state = { maps: [source], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'Meadow path', blueprint: 'map', sourceMapId: source.id, pace: 1 });
  const map = state.maps[1];
  state.mapId = map.id;
  map.vision = { enabled: true, ambient: 'bright' };
  const viewer = { id: 'watcher', mapId: map.id, kind: 'player', ...map.spawn };
  state.actors.push(viewer);
  map.objects.push(
    standardObject('sign', 'signpost', 5, map.height - 1, { text: 'Read this after pausing.' }),
    standardObject('cache', 'chest', 6, map.height - 1, { hidden: true, items: ['rope'] }),
  );
  map.roofOverrides[`5,${map.height - 1}`] = 'cover';
  setTravelMotion(state, { moving: true }, { now: 1000 });
  const moving = state.maps[1];
  const open = travelFrame(projectTravelMap(moving, { player: true, now: 1000 }), 1000).map;
  assert.deepEqual(open.objects.map(({ id }) => id), ['sign']);
  assert.equal(open.objects[0].text, undefined);
  assert.equal(projectTravelMap(moving).travel.recipe.objects.length, 2);

  const projected = projectTravelMap(moving, { restricted: true, player: true, now: 1000 });
  assert.equal(projected.travel.recipe, undefined);
  const leading = addTravelLeadingRow(state, moving, projected, viewer).travel.leadingRow;
  assert.deepEqual(leading.objects.map(({ type }) => type), ['signpost']);
  assert.equal(leading.objects[0].text, undefined);
  assert.equal(leading.roofOverrides[5], 'cover');
});

test('paced journeys can change speed while paused or moving without changing their progress', () => {
  const { state, map, current } = setup();
  setTravelPace(state, { mapId: map.id, pace: 1.5 }, { now: 500 });
  assert.equal(travelDistance(current().travel, 1500), 0);
  assert.equal(setTravelPace(state, { pace: 1.5 }), false);
  for (const pace of [undefined, '2', -1, 5, Infinity]) {
    assert.throws(() => setTravelPace(state, { pace }), { status: 400 });
  }
  assert.throws(() => setTravelPace(state, { mapId: 'wrong-map', pace: 2 }), { status: 404 });

  setTravelMotion(state, { moving: true }, { now: 1000 });
  const old = travelFrame(current(), 1900);
  setTravelPace(state, { pace: 3 }, { now: 1900 });
  assert.equal(current().travel.startedAt, 1000);
  assert.equal(travelFrame(current(), 1900, old.window).shift, old.shift);
  assert.ok(Math.abs(travelDistance(current().travel, 2400) - 2.85) < 1e-9);
  setTravelPace(state, { pace: 0.5 }, { now: 2400 });
  assert.ok(Math.abs(travelDistance(current().travel, 2500) - 2.9) < 1e-9);

  setTravelMotion(state, { moving: false }, { now: 2500 });
  assert.equal(current().travel.distance, 3);
  assert.equal(current().travel.pace, 0.5);
  setTravelMotion(state, { moving: true }, { now: 4000 });
  assert.equal(travelDistance(current().travel, 5000), 3.5);
});

test('the DM can change the pace of a journey and share the new speed with its players', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Traveller').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(player, 'createCharacter', { name: 'Wayfarer' });
  act(dm, 'createTravelMap', { name: 'Winding road' });
  const mapId = state.maps.at(-1).id;
  act(dm, 'activateMap', { mapId });
  act(dm, 'setTravelMotion', { mapId, moving: true });
  const startedAt = viewFor(state, player).maps[0].travel.startedAt;

  assert.throws(() => act(player, 'setTravelPace', { mapId, pace: 3 }), { status: 403 });
  act(dm, 'setTravelPace', { mapId, pace: 3 });
  const updated = viewFor(JSON.parse(JSON.stringify(state)), player).maps[0].travel;
  assert.equal(updated.pace, 3);
  assert.equal(updated.startedAt, startedAt);
});

test('restricted playback advances at an even pace across irregularly received snapshots', () => {
  const { state, current } = setup();
  setTravelMotion(state, { moving: true }, { now: 1000 });
  const playback = createTravelPlayback();
  const receive = (sampledAt, receivedAt) => playback.receive(projectTravelMap(current(), { restricted: true, now: sampledAt }), receivedAt);
  const checkFrame = (localTime, slice, shift) => {
    const frame = playback.frame(localTime);
    assert.equal(frame.map.travel.projectedAt, slice);
    assert.ok(Math.abs(frame.shift - shift) < 1e-9, `expected shift ${shift}, got ${frame.shift}`);
  };

  receive(1000, 5000);
  checkFrame(6110, 0, .81);
  receive(2070, 6120);
  checkFrame(6120, 0, .82);
  checkFrame(6290, 0, .99);
  checkFrame(6310, 1, .01);

  checkFrame(7400, 1, 1);
  receive(3250, 7450);
  checkFrame(7450, 2, .05);
  checkFrame(7500, 2, .1);
});

test('restricted playback keeps its playhead when a faster pace arrives', () => {
  const { state, current } = setup();
  setTravelMotion(state, { moving: true }, { now: 1000 });
  const playback = createTravelPlayback();
  const receive = (sampledAt, receivedAt) => playback.receive(projectTravelMap(current(), { restricted: true, now: sampledAt }), receivedAt);
  receive(1000, 5000);
  assert.ok(Math.abs(playback.frame(5500).shift - .2) < 1e-9);
  setTravelPace(state, { pace: 2 }, { now: 1600 });
  receive(1600, 5600);
  assert.ok(Math.abs(playback.frame(5600).shift - .3) < 1e-9);
  assert.ok(Math.abs(playback.frame(5700).shift - .5) < 1e-9);
});

test('travel sight transitions align past and upcoming views to the same terrain', () => {
  const map = (row, visibility, leading) => ({
    width: 1, height: 3, spawn: { x: 0, y: 1 }, visibility: visibility.map(sight => [sight]),
    tiles: [['grass'], ['grass'], ['grass']], travelRowOffset: -row,
    travel: { projected: true, projectedAt: row, startedAt: 1000, sampledAt: 1000 + row * 1000,
      pace: 1, leadingRow: { tiles: ['grass'], visibility: [leading] } },
  });
  const first = map(0, [4, 3, 0], 2);
  const second = map(1, [2, 0, 4], 0);
  const third = map(2, [0, 0, 3], 4);
  const playback = createTravelPlayback();
  playback.receive(first, 0);
  playback.receive(second, 1000);
  assert.equal(playback.frame(1250).next, second);
  playback.receive(third, 2010);
  const frame = playback.frame(2250);
  assert.equal(frame.map, second);
  assert.equal(frame.previous, first);
  assert.equal(frame.next, third);

  const scenery = travelScenery(second);
  const values = travelSightLevels(scenery, frame.previous, frame.next);
  const row = y => [...values.slice((y + 2) * 3, (y + 3) * 3)];
  assert.deepEqual(row(0), [128, 128, 0], 'the former leading row stays aligned after moving onto the board');
  assert.deepEqual(row(1), [0, 255, 191], 'the current mask remains authoritative even if adjacent views see this tile');
  assert.deepEqual(row(2), [255, 191, 255], 'the departing row keeps its current sight as it leaves the board');
});

test('the entering route row carries only scenery within the restricted viewer’s sight', () => {
  const source = createMap({ id: 'striped', name: 'Striped road', width: 17, height: 7 });
  source.vision = { enabled: true, ambient: 'darkness' };
  source.tiles[6][6] = 'sand';
  source.tiles[6][1] = 'stone';
  source.elevations = { '6,6': 1, '1,6': 2 };
  source.objects.push(standardObject('flowers', 'flowers', 6, 6), standardObject('tree', 'oak', 1, 6));
  const state = { maps: [source], actors: [], mapId: null, combat: null };
  createTravelMap(state, { name: 'The sandbank', blueprint: 'map', sourceMapId: source.id, pace: 1 });
  const route = state.maps[1];
  state.mapId = route.id;
  const viewer = { id: 'watcher', mapId: route.id, kind: 'player', darkvision: 67, ...route.spawn };
  state.actors.push(viewer);
  setTravelMotion(state, { moving: true }, { now: 1000 });
  const moving = state.maps[1];
  const earlier = travelScenery(travelFrame(moving, 1750).map);
  const later = travelScenery(travelFrame(moving, 2000).map);
  const padding = (earlier.height - moving.height) / 2;

  assert.equal(earlier.tiles[padding - 1][6], 'sand', 'the row enters before the one-tile rollover');
  assert.equal(later.tiles[padding][6], 'sand', 'the same row occupies the first board tile after rollover');
  assert.equal(earlier.elevations[`6,${padding - 1}`], 1);
  assert.equal(later.elevations[`6,${padding}`], 1);
  const flowers = earlier.objects.find(object => object.x === 6 && object.y === padding - 1);
  assert.ok(flowers);
  assert.equal(later.objects.find(object => object.id === flowers.id).y, padding);

  const projected = projectTravelMap(moving, { restricted: true, now: 1750 });
  const restricted = travelScenery(addTravelLeadingRow(state, moving, projected, viewer));
  assert.equal(restricted.tiles[padding - 1][6], 'sand');
  assert.equal(restricted.elevations[`6,${padding - 1}`], 1);
  assert.equal(restricted.tiles[padding - 1][1], 'unseen');
  assert.equal(restricted.visibility[padding - 1][1], 0);
  assert.equal(restricted.elevations[`1,${padding - 1}`], undefined);
  assert.deepEqual(restricted.objects.filter(object => object.y === padding - 1).map(({ id }) => id), [flowers.id]);
  assert.deepEqual(restricted.tiles[0], Array(route.width).fill('unseen'));
});
