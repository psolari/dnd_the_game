import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { storeysOf } from '../public/storeys.mjs';

function setup() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Scout').session;
  const act = (type, data = {}) => perform(state, dm, { type, ...data });
  const addMap = (name, width = 12, height = 10) => {
    act('createMap', { name, width, height });
    return state.maps.at(-1);
  };
  const history = map => viewFor(state, dm).mapEditHistory[map.id];
  const replay = (direction, map) => act(direction === 'undo' ? 'undoMapEdit' : 'redoMapEdit', {
    mapId: map.id, historyId: history(map)?.[direction]?.id,
  });
  return { state, dm, player, act, addMap, history, replay };
}

test('resize preserves coordinates, keeps floors aligned, and can undo a confirmed crop', () => {
  const { state, act, addMap, replay } = setup();
  const map = addMap('Guildhall');
  act('setTile', { mapId: map.id, x: 9, y: 8, tile: 'wood' });
  act('paintElevation', { mapId: map.id, tiles: [{ x: 9, y: 8 }], height: 1 });
  act('setElevationLink', { mapId: map.id, from: { x: 8, y: 8 }, to: { x: 9, y: 8 }, connection: 'stairs' });
  act('paintRoof', { mapId: map.id, tiles: [{ x: 9, y: 8 }, { x: 2, y: 2 }], roof: 'cover' });
  act('addStorey', { mapId: map.id, direction: 1, at: { x: 3, y: 4 } });
  const [ground, upper] = storeysOf(state.maps, map);
  act('linkStoreys', { mapId: map.id, targetMapId: upper.id, x: 3, y: 4 });
  const stairs = [ground.objects[0], upper.objects[0]];
  const spawn = { ...map.spawn };

  act('resizeMap', { mapId: upper.id, width: 13, height: 12, fill: 'sand' });
  assert.deepEqual([ground.width, ground.height, upper.width, upper.height], [13, 12, 13, 12]);
  assert.equal(ground.tiles[11][12], 'sand');
  assert.equal(upper.tiles[11][12], 'void');
  assert.equal(ground.tiles[8][9], 'wood');
  assert.deepEqual(ground.spawn, spawn);
  assert.deepEqual([ground.objects[0], upper.objects[0]], stairs);
  replay('undo', ground);

  const crop = { mapId: ground.id, width: 8, height: 7 };
  assert.throws(() => act('resizeMap', crop), { status: 409, message: /Confirm/ });
  const expectedCropFloors = [ground, upper].map(({ id, width, height }) => ({ id, width, height }));
  assert.throws(() => act('resizeMap', { ...crop, confirmCrop: true, expectedCropFloors: expectedCropFloors.slice(0, 1) }),
    { status: 409, message: /Review the crop again/ });
  act('resizeMap', { ...crop, confirmCrop: true, expectedCropFloors });
  assert.deepEqual([ground.width, ground.height, upper.width, upper.height], [8, 7, 8, 7]);
  assert.deepEqual(ground.elevations, {});
  assert.deepEqual(ground.elevationLinks, {});
  assert.deepEqual(ground.roofOverrides, { '2,2': 'cover' });
  replay('undo', upper);
  assert.equal(ground.tiles[8][9], 'wood');
  assert.deepEqual(ground.elevations, { '9,8': 1 });
  assert.deepEqual(ground.elevationLinks, { '8,8:9,8': 'stairs' });
  assert.deepEqual(ground.roofOverrides, { '9,8': 'cover', '2,2': 'cover' });
  replay('redo', ground);
  assert.deepEqual([ground.width, upper.width], [8, 8]);
});

test('crop rejects a footprint, spawn, active or stored creatures, journal pins, and passage landings', () => {
  const { state, player, act, addMap, history } = setup();
  const map = addMap('Workshop');
  const other = addMap('Depot');
  const data = { mapId: map.id, width: 8, height: 8, confirmCrop: true };
  const crop = () => act('resizeMap', data);
  assert.throws(() => perform(state, player, { type: 'resizeMap', ...data }), { status: 403 });
  assert.throws(() => act('resizeMap', { ...data, width: 49 }), { status: 400 });
  act('setSpawn', { mapId: map.id, x: 8, y: 6 });
  assert.throws(crop, { status: 409, message: /spawn/ });
  act('setSpawn', { mapId: map.id, x: 6, y: 6 });
  act('placeObject', { mapId: map.id, objectType: 'weapon-rack', x: 7, y: 2 });
  assert.throws(crop, { status: 409, message: /footprint/ });
  act('deleteObject', { mapId: map.id, objectId: map.objects[0].id });
  act('spawnActor', { mapId: map.id, kind: 'npc', name: 'Watchman', x: 9, y: 4 });
  const actor = state.actors.at(-1);
  assert.throws(crop, { status: 409, message: /Watchman/ });
  state.outOfPlay.push(state.actors.pop());
  assert.throws(crop, { status: 409, message: /Watchman/ });
  state.outOfPlay.pop();
  state.playerAccounts[player.id].inactiveCharacters.push(actor);
  assert.throws(crop, { status: 409, message: /Watchman/ });
  state.playerAccounts[player.id].inactiveCharacters.pop();

  act('saveJournalEntry', { title: 'The marker', body: 'Meet here.', category: 'location', location: { mapId: map.id, x: 9, y: 4 } });
  assert.throws(crop, { status: 409, message: /journal pin/ });
  state.journal[0].location = null;
  act('placeObject', { mapId: other.id, objectType: 'stairs', x: 2, y: 2 });
  const passage = other.objects[0];
  act('updateObject', { mapId: other.id, objectId: passage.id, targetMapId: map.id });
  passage.targetPoint = { x: 9, y: 4 };
  const before = history(map);
  assert.throws(crop, { status: 409, message: /destination/ });
  assert.deepEqual(history(map), before);
  assert.deepEqual([map.width, map.height], [12, 10]);
  assert.equal(passage.targetPoint.x, 9);
});

test('map history merges brush batches, survives a save, and rejects a stale control', () => {
  const { state, dm, player, act, addMap, history, replay } = setup();
  const map = addMap('Village');
  const other = addMap('Keep');
  const paint = (x, editId) => act('paintTiles', { mapId: map.id, tiles: [{ x, y: 2 }], tile: 'stone', editId });
  paint(1, 'stroke');
  const oldControl = history(map).undo;
  paint(2, 'stroke');
  assert.notEqual(history(map).undo.id, oldControl.id);
  act('renameMap', { mapId: other.id, name: 'High Keep' });
  assert.throws(() => act('undoMapEdit', { mapId: map.id, historyId: oldControl.id }), { status: 409 });
  assert.throws(() => perform(state, player, { type: 'undoMapEdit', mapId: map.id, historyId: history(map).undo.id }), { status: 403 });
  assert.equal(viewFor(state, player).mapEditHistory, undefined);

  const saved = JSON.parse(JSON.stringify(state));
  const loadedMap = saved.maps.find(entry => entry.id === map.id);
  perform(saved, dm, { type: 'undoMapEdit', mapId: map.id, historyId: history(map).undo.id });
  assert.deepEqual(loadedMap.tiles[2].slice(1, 3), ['grass', 'grass']);
  const loadedHistory = viewFor(saved, dm).mapEditHistory[map.id];
  assert.equal(loadedHistory.undo, null);
  perform(saved, dm, { type: 'redoMapEdit', mapId: map.id, historyId: loadedHistory.redo.id });
  assert.deepEqual(loadedMap.tiles[2].slice(1, 3), ['stone', 'stone']);

  replay('undo', map);
  assert.equal(other.name, 'High Keep');
  paint(3, 'another stroke');
  assert.equal(history(map).redo, null);
  replay('undo', other);
  assert.equal(other.name, 'Keep');
});

test('undo leaves play changes in place and refuses to remove an object changed during play', () => {
  const { state, player, act, addMap, history, replay } = setup();
  const map = addMap('Hall');
  perform(state, player, { type: 'createCharacter', name: 'Scout', classId: 'fighter' });
  act('activateMap', { mapId: map.id });
  act('updateActor', { actorId: player.characterId, x: 3, y: 4 });
  act('placeObject', { mapId: map.id, objectType: 'wood-door', x: 4, y: 4 });
  const objectId = map.objects[0].id;
  act('updateObject', { mapId: map.id, objectId, name: 'Oak door' });
  perform(state, player, { type: 'interactObject', objectId, action: 'use' });
  assert.equal(map.objects[0].open, true);
  act('giveItem', { actorId: player.characterId, itemId: 'potion-of-healing' });
  const liveActors = structuredClone(state.actors);

  replay('undo', map);
  assert.equal(map.objects[0].name, 'Wooden door');
  assert.equal(map.objects[0].open, true);
  assert.deepEqual(state.actors, liveActors);
  assert.throws(() => replay('undo', map), { status: 409, message: /later change/ });
  assert.equal(history(map).undo.label, 'object placement');
  assert.equal(map.objects[0].open, true);
  replay('redo', map);
  assert.equal(map.objects[0].name, 'Oak door');
  assert.equal(map.objects[0].open, true);
});

test('undo of an expansion protects a creature that entered the new terrain', () => {
  const { state, act, addMap, replay } = setup();
  const map = addMap('Woods');
  act('resizeMap', { mapId: map.id, width: 15, height: 10 });
  act('spawnActor', { mapId: map.id, kind: 'enemy', name: 'Wolf', x: 14, y: 4 });
  const wolf = state.actors.at(-1);
  assert.throws(() => replay('undo', map), { status: 409, message: /Wolf/ });
  assert.deepEqual([map.width, wolf.x, wolf.y], [15, 14, 4]);
  act('updateActor', { actorId: wolf.id, x: 11, y: 4 });
  replay('undo', map);
  assert.deepEqual([map.width, wolf.x, wolf.y], [12, 11, 4]);
});

test('a building and its floors replay atomically without recovering manually deleted floors', () => {
  const { state, act, addMap, history, replay } = setup();
  const map = addMap('Village', 22, 20);
  const other = addMap('Watchtower');
  act('renameMap', { mapId: other.id, name: 'Old Watchtower' });
  act('placeBuilding', { mapId: map.id, buildingId: 'merchant-townhouse', x: 1, y: 1 });
  const floors = storeysOf(state.maps, map);
  assert.equal(floors.length, 3);
  const before = JSON.parse(JSON.stringify(floors));
  replay('undo', floors[2]);
  assert.equal(storeysOf(state.maps, map).length, 1);
  assert.equal(map.objects.length, 0);
  replay('redo', map);
  assert.deepEqual(JSON.parse(JSON.stringify(storeysOf(state.maps, map))), before);
  act('deleteMap', { mapId: floors[2].id });
  assert.equal(history(map), undefined);
  assert.equal(history(other).undo.label, 'rename');
});

test('prefab placement replays its tiles and internal object links', () => {
  const { state, act, addMap, replay } = setup();
  const source = addMap('Foundry');
  const map = addMap('Ruins');
  act('setTile', { mapId: source.id, x: 2, y: 2, tile: 'stone' });
  act('placeObject', { mapId: source.id, objectType: 'lever', x: 2, y: 2 });
  act('placeObject', { mapId: source.id, objectType: 'iron-gate', x: 3, y: 2 });
  act('updateObject', { mapId: source.id, objectId: source.objects[0].id, linkId: source.objects[1].id });
  act('saveDungeonPiece', { mapId: source.id, x1: 2, y1: 2, x2: 3, y2: 2, name: 'Gate controls' });
  const [prefab] = state.dungeonPieces;
  act('stampDungeonPiece', { mapId: map.id, presetId: prefab.id, x: 2, y: 2 });
  const initial = JSON.parse(JSON.stringify(map.objects));
  replay('undo', map);
  assert.equal(map.tiles[2][2], 'grass');
  assert.deepEqual(map.objects, []);
  replay('redo', map);
  assert.equal(map.tiles[2][2], 'stone');
  assert.equal(map.objects[0].linkId, map.objects[1].id);
  assert.deepEqual(JSON.parse(JSON.stringify(map.objects)), initial);
});

test('journey windows can be edited when paused and reset edit history when travel resumes', () => {
  const { state, act, history, replay } = setup();
  act('createTravelMap', { name: 'Forest road' });
  const map = state.maps.at(-1);
  act('activateMap', { mapId: map.id });
  const x = map.travel.pathX;
  const before = map.tiles[2][x];
  act('setTile', { mapId: map.id, x, y: 2, tile: 'wood' });
  replay('undo', map);
  assert.equal(map.tiles[2][x], before);
  replay('redo', map);
  assert.equal(map.tiles[2][x], 'wood');
  act('resizeMap', { mapId: map.id, width: 20, height: 26 });
  replay('undo', map);
  assert.equal(map.width, 17);
  replay('redo', map);
  assert.equal(map.width, 20);
  act('setTravelMotion', { mapId: map.id, moving: true });
  assert.equal(history(map), undefined);
  const journey = () => state.maps.find(scene => scene.id === map.id);
  assert(journey().travel.recipe.tiles.every(row => row.length === 20));
  assert.throws(() => act('resizeMap', { mapId: map.id, width: 23, height: 26 }), { status: 409, message: /pause/i });
  act('setTravelMotion', { mapId: map.id, moving: false });
  assert.equal(history(map), undefined);
  for (const object of journey().objects.filter(object => object.y >= 24)) {
    act('deleteObject', { mapId: map.id, objectId: object.id });
  }
  act('resizeMap', { mapId: map.id, width: 20, height: 25, confirmCrop: true });
  act('setTravelMotion', { mapId: map.id, moving: true });
  assert.equal(journey().travel.recipe.tiles.length, 25);
});
