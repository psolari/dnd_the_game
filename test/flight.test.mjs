import assert from 'node:assert/strict';
import test from 'node:test';
import { actorLevel, flightHeight, isAirborne, MAX_FLIGHT_LEVEL } from '../public/flight.mjs';
import { advancePose, createPose, displayedPose, updatePose } from '../public/world-motion.mjs';
import { canFlyStep, findFlightPath, flightDestination, flightSpeed, sameLevelOccupied } from '../src/flight.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap, hasLineOfSight } from '../src/maps.mjs';
import { computeVisibility, SIGHT } from '../src/vision.mjs';

const arena = () => createMap({ id: 'sky', name: 'Sky', width: 6, height: 6 });

test('legacy bestiary creatures use their Fly speed and custom speeds override it', () => {
  assert.equal(flightSpeed({ monsterId: 'owl', speed: 5 }), 60);
  assert.equal(flightSpeed({ monsterId: 'owl', flySpeed: 0 }), 0);
  assert.equal(flightSpeed({ monsterId: 'owl', flySpeed: 40 }), 40);
  assert.equal(flightSpeed({ monsterId: 'wolf', speed: 40 }), 0);
});

test('flight keeps its scene level over varying terrain and respects obstacles and corners', () => {
  const map = arena();
  map.elevations = { '2,2': 1, '4,4': -1 };
  map.tiles[2][2] = 'water';
  map.tiles[2][3] = 'tree';
  map.tiles[1][1] = 'wall';
  map.tiles[1][2] = 'wall';
  map.tiles[3][3] = 'void';

  const bird = { x: 1, y: 2, altitude: 2 };
  const river = { x: 2, y: 2, altitude: 2 };
  assert.equal(canFlyStep(map, bird, river), true);
  assert.equal(flightHeight(map, river), 5);
  assert.equal(canFlyStep(map, river, { x: 3, y: 2, altitude: 2 }), false);
  assert.equal(canFlyStep(map, { ...river, altitude: 3 }, { x: 3, y: 2, altitude: 3 }), true);
  assert.equal(canFlyStep(map, river, { x: 3, y: 3, altitude: 2 }), false);
  assert.equal(canFlyStep(map, { ...bird, altitude: 1 }, { x: 0, y: 1, altitude: 1 }), false);
  assert.equal(canFlyStep(map, { ...bird, altitude: 1 }, { x: 1, y: 3, altitude: 2 }), false);

  const route = findFlightPath(map, bird, { x: 4, y: 2 });
  assert.deepEqual(route.at(-1), { x: 4, y: 2, altitude: 2 });
  assert.ok(route.length > 3);
  assert.ok(route.every((point, index) => point.altitude === 2 && canFlyStep(map, route[index - 1] ?? bird, point)));

  const baselineFlyer = { x: 4, y: 4, altitude: 0 };
  assert.equal(isAirborne(baselineFlyer), true);
  assert.equal(flightHeight(map, baselineFlyer), 5);
  assert.equal(flightDestination(map, { ...bird, altitude: MAX_FLIGHT_LEVEL }, 1), null);
});

test('landing requires a walkable square and occupancy respects each altitude', () => {
  const map = arena();
  const flyer = { id: 'fox', mapId: map.id, hp: 1, x: 2, y: 2, altitude: 1 };
  const other = { id: 'hound', mapId: map.id, hp: 1, x: 2, y: 2 };
  const state = { actors: [flyer, other] };
  const occupied = point => sameLevelOccupied(state, map, point, flyer.id);
  const ground = flightDestination(map, flyer, -1);
  assert.deepEqual(ground, { x: 2, y: 2, altitude: null });
  assert.equal(occupied({ ...ground, altitude: 1 }), false);
  assert.equal(canFlyStep(map, flyer, ground, { occupied }), false);
  other.altitude = 2;
  assert.equal(canFlyStep(map, flyer, ground, { occupied }), true);
  assert.equal(canFlyStep(map, flyer, flightDestination(map, flyer, 1), { occupied }), false);
  map.tiles[2][2] = 'pit';
  assert.equal(canFlyStep(map, flyer, ground, { occupied }), false);
  assert.equal(actorLevel(map, ground), 0);
});

test('roofed cells allow low flight and overflight, while the roof blocks crossing and sight', () => {
  const map = arena();
  map.roofOverrides = { '2,2': 'cover' };
  const ground = { x: 2, y: 2 };
  const low = flightDestination(map, ground, 1);
  const over = { ...ground, altitude: 3 };
  assert.equal(canFlyStep(map, ground, low), true);
  assert.equal(canFlyStep(map, low, flightDestination(map, low, 1)), false);
  assert.equal(canFlyStep(map, { x: 1, y: 2, altitude: 3 }, over), true);
  assert.equal(canFlyStep(map, over, flightDestination(map, over, -1)), false);
  assert.equal(hasLineOfSight(map, ground, over), false);
  assert.equal(hasLineOfSight(map, over, ground), false);
  assert.equal(hasLineOfSight(map, ground, low), true);
});

test('sight can reveal a creature above a wall independently of the hidden ground', () => {
  const map = arena();
  map.vision = { enabled: true, ambient: 'bright' };
  for (const row of map.tiles) row[2] = 'wall';
  const viewer = { x: 1, y: 2, hp: 10 };
  const creature = { x: 3, y: 2, altitude: 3 };
  const field = computeVisibility(map, viewer);
  assert.equal(field.at(creature.x, creature.y), SIGHT.unseen);
  assert.equal(field.canSee(creature), true);
  assert.equal(field.canSee({ ...creature, conditions: ['invisible'] }), false);

  map.vision.ambient = 'darkness';
  const candle = { id: 'light', type: 'brazier', x: 1, y: 2, lit: true };
  map.objects.push(candle);
  const night = computeVisibility(map, viewer);
  assert.equal(night.canSee({ ...viewer, altitude: 3 }), true);
  assert.equal(night.canSee({ ...viewer, altitude: 9 }), false);
});

test('airborne poses interpolate altitude-only steps, queued flight, and landing', () => {
  const map = arena();
  map.elevations = { '2,1': 2, '3,1': 2 };
  const from = { x: 2, y: 1 };
  const upward = { ...from, altitude: 3 };
  const across = { x: 3, y: 1, altitude: 3 };
  const ground = { x: 3, y: 1, altitude: null };
  const pose = createPose(from, .71);
  const withMove = (id, start, end) => ({ ...end, lastMove: { id, from: start, path: [end] } });
  assert.equal(updatePose(pose, withMove('up', from, upward), 0, map), false);
  advancePose(pose, 80);
  let visual = displayedPose(map, pose);
  assert.equal(visual.floor, 2.5);
  assert.equal(visual.groundFloor, 2);
  assert.equal(visual.airborne, true);
  assert.equal(visual.yaw, .71);
  assert.equal(updatePose(pose, withMove('across', upward, across), 80, map), false);
  advancePose(pose, 320);
  visual = displayedPose(map, pose);
  assert.equal(visual.x, 3.5);
  assert.equal(visual.floor, 3);
  assert.equal(visual.gait, 0);
  assert.equal(updatePose(pose, withMove('down', across, ground), 320, map), false);
  advancePose(pose, 400);
  assert.equal(displayedPose(map, pose).floor, 2.5);
  advancePose(pose, 480);
  assert.equal(displayedPose(map, pose).floor, 2);
  assert.equal(displayedPose(map, pose).airborne, false);
});

function campaignWithFlyer() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'DM').session;
  const player = register(state, 'player', 'Adventurer').session;
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(dm, 'createMap', { name: 'Flight field', width: 10, height: 10 });
  const map = state.maps.at(-1);
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { classId: 'fighter', name: 'Adventurer' });
  act(dm, 'updateActor', { actorId: player.characterId, x: 7, y: 7 });
  act(dm, 'spawnActor', { mapId: map.id, kind: 'enemy', monsterId: 'owl', x: 2, y: 2 });
  const flyer = state.actors.at(-1);
  flyer.sheetOverrides = { initiative: 60 };
  return { state, map, dm, player, flyer, act };
}

test('the DM can mix flying and walking in combat while spending one distance allowance', () => {
  const { state, map, dm, player, flyer, act } = campaignWithFlyer();
  const actorId = flyer.id;
  act(dm, 'startCombat', { mapId: map.id, actorIds: [actorId, player.characterId] });
  act(dm, 'move', { actorId, x: 3, y: 2 });
  assert.equal(viewFor(state, dm).combat.movement, 0);
  assert.equal(viewFor(state, dm).combat.flightMovement, 55);
  assert.throws(() => act(player, 'fly', { actorId, dz: 1 }), /Dungeon Master/);
  act(dm, 'fly', { actorId, dz: 1 });
  assert.deepEqual(flyer.lastMove.path, [{ x: 3, y: 2, altitude: 1 }]);
  assert.equal(viewFor(state, player).actors.find(actor => actor.id === actorId).altitude, 1);
  assert.equal(viewFor(state, dm).combat.movement, 50);
  act(dm, 'step', { actorId, dx: 1, dy: 0 });
  assert.equal(flyer.x, 4);
  assert.equal(viewFor(state, dm).combat.movement, 45);
  act(dm, 'fly', { actorId, dz: -1 });
  assert.equal(isAirborne(flyer), false);
  assert.equal(viewFor(state, dm).combat.movement, 0);
  assert.throws(() => act(dm, 'move', { actorId, x: 5, y: 2 }), /0 ft remains/);
  act(dm, 'endTurn', { actorId });
  assert.throws(() => act(dm, 'fly', { actorId, dz: 1 }), /Wait for your turn/);
});

test('ascent out of melee reach can pause for an opportunity attack', () => {
  const { state, map, dm, player, flyer, act } = campaignWithFlyer();
  const actorId = flyer.id;
  act(dm, 'updateActor', { actorId: player.characterId, x: 3, y: 2 });
  act(dm, 'fly', { actorId, dz: 1 });
  act(dm, 'move', { actorId, x: 3, y: 2 });
  assert.equal(flyer.altitude, 1);
  assert.throws(() => act(dm, 'fly', { actorId, dz: -1 }), /no room to fly or land/i);

  act(dm, 'startCombat', { mapId: map.id, actorIds: [actorId, player.characterId] });
  act(dm, 'fly', { actorId, dz: 1 });
  const reaction = viewFor(state, player).combat.reaction;
  assert.equal(reaction.kind, 'opportunity');
  assert.equal(flyer.altitude, 1);
  act(player, 'resolveReaction', { reactionId: reaction.id, choice: 'pass' });
  assert.equal(flyer.altitude, 2);
  act(dm, 'endTurn', { actorId });
  assert.throws(() => act(player, 'attack', { targetId: actorId }), /out of range/);
});

test('reassigning an airborne creature to another scene places it on the new floor', () => {
  const { state, map, dm, flyer, act } = campaignWithFlyer();
  act(dm, 'fly', { actorId: flyer.id, dz: 1 });
  assert.equal(isAirborne(flyer), true);
  act(dm, 'createMap', { name: 'Landing field', width: 10, height: 10 });
  const next = state.maps.at(-1);
  act(dm, 'updateActor', { actorId: flyer.id, mapId: next.id, x: 4, y: 4 });
  assert.notEqual(flyer.mapId, map.id);
  assert.equal(isAirborne(flyer), false);
  assert.equal(flyer.lastMove, undefined);
});

test('elevation and roof brushes leave the map and history intact if they would embed a flyer', () => {
  const { state, map, dm, flyer, act } = campaignWithFlyer();
  const actorId = flyer.id;
  const tiles = [{ x: flyer.x, y: flyer.y }, { x: flyer.x + 1, y: flyer.y }];
  const original = structuredClone(map);
  const history = structuredClone(state.mapEditHistory);
  act(dm, 'fly', { actorId, dz: 1 });
  assert.throws(() => act(dm, 'paintElevation', { mapId: map.id, tiles, height: 1 }), /airborne creature/);
  assert.deepEqual(map.elevations, original.elevations);
  assert.deepEqual(state.mapEditHistory, history);

  act(dm, 'fly', { actorId, dz: 1 });
  assert.throws(() => act(dm, 'paintRoof', { mapId: map.id, tiles, roof: 'cover' }), /airborne creature/);
  assert.deepEqual(map.roofOverrides, original.roofOverrides);
  assert.deepEqual(state.mapEditHistory, history);

  act(dm, 'fly', { actorId, dz: 1 });
  act(dm, 'paintRoof', { mapId: map.id, tiles, roof: 'cover' });
  assert.equal(map.roofOverrides[`${flyer.x},${flyer.y}`], 'cover');
  assert.throws(() => act(dm, 'fly', { actorId, dz: -1 }), /no room to fly or land/i);
});
