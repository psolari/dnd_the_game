import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, previewMovement, register } from '../src/game.mjs';

function scene() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Player').session;
  const act = (type, data) => perform(state, dm, { type, ...data });
  act('createMap', { name: 'Ladder hall', width: 12, height: 10, theme: 'stone' });
  const map = state.maps.at(-1);
  const mapId = map.id;
  act('activateMap', { mapId });
  perform(state, player, { type: 'createCharacter', name: 'Mira', classId: 'fighter' });
  const actor = state.actors.find(({ id }) => id === player.characterId);
  act('updateActor', { actorId: actor.id, x: 2, y: 3 });
  act('spawnActor', { mapId, x: 9, y: 7, kind: 'enemy', monsterId: 'bandit' });
  const enemy = state.actors.at(-1);
  act('startCombat', { mapId });
  const combat = state.encounters[mapId];
  if (combat.activeId !== actor.id) act('endTurn', { mapId });
  return { state, player, act, map, actor, enemy, combat };
}

test('a combat preview matches the route and movement charged for difficult terrain and a ladder', () => {
  const { state, player, act, map, actor, combat } = scene();
  map.tiles[2].fill('wall');
  map.tiles[4].fill('wall');
  map.tiles[3][3] = 'rubble';
  map.elevations = { '4,3': 1, '5,3': 1, '6,3': 1 };
  act('setElevationLink', { mapId: map.id, from: { x: 3, y: 3 }, to: { x: 4, y: 3 }, connection: 'ladder' });
  const before = structuredClone(state);
  const short = previewMovement(state, player, { x: 5, y: 3 });
  assert.equal(short.status, 'ready');
  assert.deepEqual(short.path, [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }]);
  assert.equal(short.cost, 30);
  assert.equal(short.remaining, 30);
  assert.equal(short.difficult, 5);
  assert.equal(short.climbing, 10);
  assert.equal(previewMovement(state, player, { x: 6, y: 3 }).cost, 35);
  assert.deepEqual(state, before);
  perform(state, player, { type: 'move', x: 5, y: 3 });
  assert.deepEqual(actor.lastMove.path, short.path);
  assert.equal(combat.movement, 0);
});

test('preview respects turn order, crawling, blocked routes and what the player can see', () => {
  const { state, player, act, map, actor, enemy } = scene();
  const target = { x: 5, y: 3 };
  assert.throws(() => previewMovement(state, player, { ...target, actorId: enemy.id }), { status: 403 });
  act('updateActor', { actorId: actor.id, conditions: ['prone'] });
  const crawl = previewMovement(state, player, target);
  assert.equal(crawl.cost, 30);
  assert.equal(crawl.crawling, 15);
  act('endTurn', { mapId: map.id });
  assert.equal(previewMovement(state, player, target).remaining, null);

  act('spawnActor', { mapId: map.id, x: target.x, y: target.y, kind: 'enemy', monsterId: 'wolf', hidden: true });
  const obscured = previewMovement(state, player, target);
  assert.equal(obscured.status, 'uncertain');
  assert.equal(obscured.path, undefined);
  act('setSceneVision', { mapId: map.id, enabled: true, ambient: 'darkness' });
  const unseen = previewMovement(state, player, target);
  assert.equal(unseen.status, 'unseen');
  assert.equal(unseen.cost, undefined);
  act('endCombat', { mapId: map.id });
  assert.throws(() => previewMovement(state, player, target), { status: 409 });
});
