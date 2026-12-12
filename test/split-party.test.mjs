import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

test('a split party sees, moves, and fights in its own scenes', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const first = register(state, 'player', 'Scout').session;
  const second = register(state, 'player', 'Guard').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  act(dm, 'createMap', { name: 'Tavern', width: 10, height: 10 });
  act(dm, 'createMap', { name: 'Cellar', width: 10, height: 10 });
  const [, , tavern, cellar] = state.maps;
  assert.equal(tavern.name, 'Tavern');
  act(dm, 'activateMap', { mapId: tavern.id });
  act(first, 'createCharacter', { name: 'Aster', classId: 'fighter' });
  act(second, 'createCharacter', { name: 'Bram', classId: 'fighter' });
  const passage = { mapId: tavern.id, x: 5, y: 6 };
  act(dm, 'placeObject', { ...passage, objectType: 'stairs' });
  const objectId = tavern.objects.at(-1).id;
  act(dm, 'updateObject', { mapId: tavern.id, objectId, targetMapId: cellar.id, travelScope: 'actor' });
  act(dm, 'updateActor', { actorId: first.characterId, x: 5, y: 5 });
  act(first, 'interactObject', { objectId, action: 'use' });

  assert.equal(viewFor(state, first).mapId, cellar.id);
  assert.equal(viewFor(state, second).mapId, tavern.id);
  assert.deepEqual(viewFor(state, first).maps.map(({ id }) => id), [cellar.id]);
  assert.ok(!viewFor(state, first).actors.some(({ id }) => id === second.characterId));
  assert.throws(() => act(first, 'attack', { targetId: second.characterId }), /unavailable/);
  assert.throws(() => act(second, 'sendCharacters', { mapId: cellar.id, actorIds: [second.characterId] }), /Only the Dungeon Master/);

  act(dm, 'setSceneVision', { mapId: tavern.id, enabled: true });
  const beforeFog = viewFor(state, second).maps[0].visibility;
  assert.throws(() => act(second, 'setSceneWeather', { mapId: tavern.id, weather: 'fog' }), /Only the Dungeon Master/);
  assert.throws(() => act(dm, 'setSceneWeather', { mapId: tavern.id, weather: 'fog', intensity: 'impossible' }), /weather type and intensity/);
  act(dm, 'setSceneWeather', { mapId: tavern.id, weather: 'fog', intensity: 'heavy' });
  assert.deepEqual(viewFor(state, second).maps[0].weather, { type: 'fog', intensity: 'heavy' });
  assert.deepEqual(viewFor(state, second).maps[0].visibility, beforeFog);
  assert.equal(viewFor(state, first).maps[0].weather, undefined);

  act(dm, 'spawnActor', { name: 'Cellar bandit', mapId: cellar.id, kind: 'enemy', monsterId: 'bandit', x: 2, y: 2 });
  act(dm, 'startCombat', { mapId: cellar.id });
  assert.equal(viewFor(state, first).mode, 'combat');
  assert.equal(viewFor(state, second).mode, 'free');
  act(second, 'move', { x: 1, y: 1 });
  assert.ok(!viewFor(state, second).log.some(entry => entry.text.includes('Turn-based')));

  act(dm, 'setVisionPreview', { actorId: first.characterId });
  assert.equal(viewFor(state, dm).mapId, cellar.id);
  act(dm, 'setVisionPreview', { actorId: null });
  act(dm, 'endCombat', { mapId: cellar.id });
  act(dm, 'sendCharacters', { mapId: tavern.id, actorIds: [first.characterId] });
  assert.equal(viewFor(state, first).mapId, tavern.id);
  assert.equal(viewFor(state, second).mapId, tavern.id);
});
