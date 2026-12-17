import assert from 'node:assert/strict';
import test from 'node:test';
import { movementBoundary, MAX_MOVEMENT_WAYPOINTS } from '../public/movement-planning.mjs';
import { movementPreviewQuery } from '../public/combat-movement.mjs';
import { newCampaign, perform, previewMovement, previewMovementRange, register, viewFor } from '../src/game.mjs';

function table({ enemyAt = [10, 8], hidden = false } = {}) {
  const state = newCampaign();
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Player').session;
  const observer = register(state, 'player', 'Observer').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  act(dm, 'createMap', { name: 'Courtyard', width: 15, height: 12, theme: 'stone' });
  const map = state.maps.at(-1);
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { name: 'Mira', classId: 'fighter' });
  act(observer, 'createCharacter', { name: 'Bren', classId: 'wizard' });
  const actor = () => state.actors.find(a => a.id === player.characterId);
  Object.assign(actor(), { x: 2, y: 3, heroicInspiration: false, sheetOverrides: { initiative: 60 } });
  act(dm, 'updateActor', { actorId: observer.characterId, x: 12, y: 10 });
  act(dm, 'spawnActor', { mapId: map.id, kind: 'enemy', monsterId: 'bandit', x: enemyAt[0], y: enemyAt[1], hidden });
  const enemyId = state.actors.at(-1).id;
  act(dm, 'startCombat', { mapId: map.id, actorIds: [player.characterId, observer.characterId, enemyId] });
  const combat = () => state.encounters[map.id];
  const plan = (waypoints, fields = {}, seat = player) => previewMovement(state, seat, { plan: true, waypoints, ...fields });
  const range = (seat = player, fields = {}) => previewMovementRange(state, seat, fields);
  const move = (waypoints, fields = {}) => act(player, 'move', {
    waypoints, previewRevision: state.revision, turnId: combat().turnId, ...fields,
  });
  return { state, dm, player, observer, actor, enemyId, map, combat, act, plan, range, move };
}

test('waypoints take their ordered route and combine terrain and ladder costs without spending during previews', () => {
  const { state, map, actor, combat, act, dm, plan, range, move } = table();
  map.tiles[2].fill('wall');
  map.tiles[4].fill('wall');
  map.tiles[3][3] = 'rubble';
  map.elevations = { '4,3': 1, '5,3': 1, '6,3': 1 };
  act(dm, 'setElevationLink', { mapId: map.id, from: { x: 3, y: 3 }, to: { x: 4, y: 3 }, connection: 'ladder' });
  const before = structuredClone(state);
  const start = { x: 3, y: 3 }, top = { x: 4, y: 3 }, end = { x: 5, y: 3 };
  const route = plan([start, top], end);
  assert.equal(route.status, 'ready');
  assert.deepEqual(route.path, [start, top, end]);
  assert.deepEqual(route.segments.map(segment => segment.cumulative), [10, 25, 30]);
  assert.equal(route.climbing, 10);
  assert.equal(route.difficult, 5);
  assert.equal(plan([start, top], { x: 6, y: 3 }).cost, 35);
  assert(range().tiles.some(tile => tile.x === 5 && tile.y === 3 && tile.cost === 30));
  assert(!range().tiles.some(tile => tile.x === 6 && tile.y === 3));
  assert.deepEqual(state, before);
  move([start, top, end], { previewRevision: route.revision, turnId: route.turnId });
  assert.deepEqual(actor().lastMove.path, route.path);
  assert.equal(combat().movement, 0);
});

test('a planned detour is kept and trap effects run only on execution', () => {
  const { state, map, actor, combat, act, dm, plan, move } = table();
  const detour = { x: 3, y: 2 }, end = { x: 4, y: 3 };
  map.objects = [{ id: 'pressure', type: 'spike-trap', name: 'Pressure trap', ...detour, armed: true, hidden: true, dc: 30 }];
  actor().saveBonuses = { dex: -30 };
  const initialHp = actor().hp;
  const route = plan([detour, end]);
  assert.equal(route.status, 'ready');
  assert(map.objects[0].armed);
  assert.equal(actor().hp, initialHp);
  assert(!JSON.stringify(route).includes('Pressure trap'));
  move([detour, end]);
  assert(!map.objects[0].armed);
  assert(actor().hp < initialHp);
  assert.deepEqual(actor().lastMove.path[0], detour);
  assert(combat().movement < 30);
  assert(state.log.some(row => row.text.includes('triggers Pressure trap')));
});

test('stale, blocked, out of budget and unauthorized routes never start', () => {
  const { state, dm, player, observer, actor, plan, move, act, map, combat } = table();
  const point = { x: 4, y: 3 };
  assert.throws(() => plan([point], { actorId: observer.characterId }), { status: 403 });
  assert.equal(plan([point], {}, observer).ownTurn, false);
  assert.throws(() => plan(Array(MAX_MOVEMENT_WAYPOINTS + 1).fill(point)), /up to/);
  assert.throws(() => move([point], { turnId: 'prior' }), /turn or map changed/);
  assert.throws(() => move([point], { previewRevision: -1 }), /turn or map changed/);
  assert.throws(() => move([{ x: 12, y: 3 }]), /remaining movement/);
  map.tiles[3][4] = 'wall';
  const invalid = plan([{ x: 3, y: 3 }, point]);
  assert.equal(invalid.status, 'blocked');
  assert.equal(invalid.invalidSegment, 2);
  assert.deepEqual(invalid.path, [{ x: 3, y: 3 }]);
  assert.throws(() => move([{ x: 3, y: 3 }, point]), /reachable route/);
  assert.equal(actor().x, 2);
  assert.equal(combat().movement, 30);
  act(dm, 'setGamePause', { paused: true });
  assert.throws(() => previewMovementRange(state, player, {}), /paused/);
  assert.throws(() => move([point]), /paused/);
});

test('opportunity attacks suspend a planned route, then its remaining waypoints resume after Pass', () => {
  const { state, dm, player, actor, combat, act, move, map } = table({ enemyAt: [2, 4] });
  const path = [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }];
  move(path);
  assert.equal(actor().x, 3);
  assert.equal(combat().movement, 25);
  const pending = viewFor(state, dm).combat.reaction;
  assert.equal(pending.kind, 'opportunity');
  assert.equal(viewFor(state, player).combat.reaction.canChoose, false);
  act(dm, 'resolveReaction', { mapId: map.id, reactionId: pending.id, choice: 'pass' });
  assert.equal(actor().x, 5);
  assert.deepEqual(actor().lastMove.path, path.slice(1));
  assert.equal(combat().movement, 15);
});

test('the outline matches each authorized endpoint and updates after Dash, crawling, movement and turn changes', () => {
  const { dm, player, actor, range, plan, move, act, map } = table();
  map.tiles[3][3] = 'rubble';
  const initial = range();
  assert.equal(initial.remaining, 30);
  assert(initial.tiles.length > 20);
  for (const { x, y, cost } of initial.tiles) {
    if (x === actor().x && y === actor().y) continue;
    assert.equal(plan([{ x, y }]).cost, cost);
  }
  act(dm, 'updateActor', { actorId: actor().id, conditions: ['prone'] });
  const crawl = range();
  assert(crawl.tiles.length < initial.tiles.length);
  act(player, 'combatAction', { action: 'dash' });
  const dashed = range();
  assert.equal(dashed.remaining, 60);
  assert(dashed.tiles.length > crawl.tiles.length);
  const step = { x: 3, y: 3 };
  move([step]);
  assert.equal(range().remaining, 45);
  act(player, 'endTurn', { mapId: map.id });
  assert.equal(range().ownTurn, false);
  assert.equal(range().remaining, 30);
  const waypoint = { x: 4, y: 3 };
  const before = structuredClone(actor());
  const estimate = plan([waypoint]);
  assert.equal(estimate.ownTurn, false);
  assert.equal(estimate.turnId, null);
  assert.equal(estimate.cost, 10);
  assert.deepEqual(actor(), before);
  assert.throws(() => move([waypoint]), /Wait for your turn/);
  assert.deepEqual(actor(), before);
});

test('player plans and range never expose hidden units and cannot commit through one', () => {
  const { dm, map, act, actor, enemyId, range, move, plan } = table({ enemyAt: [3, 3], hidden: true });
  const tile = { x: 3, y: 3 };
  assert(range().tiles.some(point => point.x === 3 && point.y === 3));
  assert(!range(dm, { actorId: actor().id }).tiles.some(point => point.x === 3 && point.y === 3));
  assert.equal(plan([tile]).status, 'ready');
  assert.throws(() => move([tile]), /route is unavailable/);
  assert.equal(actor().x, 2);
  act(dm, 'updateActor', { actorId: enemyId, x: 4, y: 6 });
  for (let y = 0; y < map.height; y++) map.tiles[y][5] = 'wall';
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  assert(range().tiles.every(point => point.x < 5));
  assert.equal(plan([{ x: 6, y: 3 }]).status, 'unseen');
});

test('large footprints and flight reach match their actual movement mode', () => {
  const { state, dm, map, actor, act, plan, range } = table();
  act(dm, 'updateActor', { actorId: actor().id, size: 'large' });
  map.tiles[4][4] = 'wall';
  assert(!range().tiles.some(point => point.x === 3 && point.y === 3));
  assert.equal(plan([{ x: 3, y: 3 }]).status, 'blocked');
  act(dm, 'endCombat', { mapId: map.id });
  act(dm, 'spawnActor', { kind: 'enemy', mapId: map.id, monsterId: 'owl', x: 5, y: 4 });
  const flyer = state.actors.at(-1);
  Object.assign(flyer, { altitude: 2, sheetOverrides: { initiative: 90 } });
  act(dm, 'startCombat', { mapId: map.id, actorIds: [flyer.id, actor().id] });
  const extent = range(dm, { actorId: flyer.id });
  assert.equal(extent.flying, true);
  assert(extent.tiles.some(tile => tile.x === 4 && tile.y === 4 && tile.altitude === 2));
  const aboveWall = plan([{ x: 4, y: 4 }], { actorId: flyer.id }, dm);
  assert.equal(aboveWall.cost, 5);
  assert.equal(aboveWall.path[0].altitude, 2);
});


test('range outlines remove shared edges and preserve elevation boundaries', () => {
  const tiles = [{ x: 0, y: 0, elevation: 0 }, { x: 1, y: 0, elevation: 0 }];
  assert.equal(movementBoundary(tiles, tile => tile.elevation).length, 6);
  tiles[1].elevation = 1;
  assert.equal(movementBoundary(tiles, tile => tile.elevation).length, 8);
  assert.deepEqual(movementPreviewQuery({ actorId: 'mira', plan: true, waypoints: [{ x: 1, y: 2 }, { x: 4, y: 3 }] }).getAll('waypoint'), ['1,2', '4,3']);
});
