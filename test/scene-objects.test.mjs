import assert from 'node:assert/strict';
import test from 'node:test';
import { inLightCone, itemLight, lightSourcesForScene, remainingLightMs } from '../public/light-sources.mjs';
import { bakeLighting, describeRooms } from '../public/world-lighting.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { expireLights, newLight, nextLightExpiry, setLightBurning } from '../src/scene-objects.mjs';

function table() {
  const state = newCampaign();
  const { session: dm } = register(state, 'dm', 'Director');
  const { session: player } = register(state, 'player', 'Explorer');
  const act = (session, type, data = {}) => perform(state, session, { type, ...data });
  act(dm, 'createMap', { name: 'The Sluice', width: 16, height: 14, theme: 'stone' });
  const map = state.maps.at(-1);
  act(dm, 'setSpawn', { mapId: map.id, x: 3, y: 3 });
  act(dm, 'activateMap', { mapId: map.id });
  act(player, 'createCharacter', { name: 'Jules', ancestryId: 'human', classId: 'fighter' });
  const actor = state.actors.find(candidate => candidate.id === player.characterId);
  const place = (objectType, x, y) => {
    act(dm, 'placeObject', { objectType, x, y });
    return map.objects.at(-1);
  };
  const give = itemId => act(dm, 'giveItem', { actorId: actor.id, itemId });
  return { state, dm, player, actor, map, act, give, place };
}

test('portable lanterns use oil and preserve their state when placed and picked up', () => {
  const { state, dm, player, actor, map, act, give } = table();
  const id = 'lantern-hooded';
  const use = lightAction => act(player, 'useItem', { itemId: id, lightAction });
  act(dm, 'setSceneVision', { enabled: true, ambient: 'darkness' });
  give(id);
  assert.throws(() => use('light'), /Tinderbox/);
  give('tinderbox');
  assert.throws(() => use('light'), /flask of oil/);
  give('oil');
  use('light');
  assert.equal(actor.inventory.includes('oil'), false);
  assert.equal(actor.light.lit, true);
  const [lantern] = lightSourcesForScene(map, state.actors);
  assert.deepEqual([lantern.bright, lantern.dim], [30, 60]);
  const visibility = () => viewFor(state, player).maps[0].visibility;
  assert.equal(visibility()[3][9], 4, '30 feet of bright light');
  assert.equal(visibility()[3][10], 3, 'dim light beyond the bright radius');

  use('hood');
  const [dimmed] = lightSourcesForScene(map, state.actors);
  assert.deepEqual([dimmed.bright, dimmed.dim], [0, 5]);
  assert.equal(visibility()[3][4], 3);
  assert.equal(visibility()[3][5], 1, 'terrain farther away is remembered');
  use('drop');
  assert.equal(actor.light, undefined);
  assert.equal(actor.inventory.includes(id), false);
  const fixture = map.objects.at(-1);
  assert.deepEqual([fixture.x, fixture.y, fixture.lit, fixture.light.hooded], [3, 3, true, true]);
  give('oil');
  act(player, 'interactObject', { objectId: fixture.id, action: 'refuel' });
  assert.equal(actor.inventory.includes('oil'), false);
  act(player, 'interactObject', { objectId: fixture.id, action: 'take-light' });
  assert.equal(map.objects.includes(fixture), false);
  assert.equal(actor.light.hooded, true);
  assert.equal(actor.light.lit, true);
  assert.ok(actor.inventory.includes(id));
  use('extinguish');
  assert.equal(lightSourcesForScene(map, state.actors).length, 0);
  assert.ok(remainingLightMs(actor.light) > 0, 'extinguishing preserves unburned fuel');
  use('light');
  use('oil-used');
  assert.equal(actor.light.fuelMs, 0);
  assert.equal(actor.light.lit, false);
  assert.throws(() => use('light'), /flask of oil/);
  give('oil');
  use('light');
  act(player, 'editCharacter', { sheet: { inventory: actor.inventory.filter(item => item !== id) } });
  assert.equal(actor.light, undefined, 'removing the equipment also removes its light');
});

test('bullseye lanterns turn 45 degrees across carrying, placing, editor rotation and reload', () => {
  const { state, dm, player, actor, map, act, give } = table();
  const itemId = 'lantern-bullseye';
  const use = lightAction => act(player, 'useItem', { itemId, lightAction });
  const source = () => lightSourcesForScene(map, state.actors)[0];
  const renderedLight = () => bakeLighting(map, describeRooms(map), map.objects, state.actors);
  act(dm, 'setSceneVision', { enabled: true, ambient: 'darkness' });
  for (const item of [itemId, 'tinderbox', 'oil']) give(item);
  use('light');

  assert.equal(source().rotation, 0);
  assert(inLightCone(source(), 3, 1));
  use('turn');
  assert.equal(source().rotation, .5);
  assert(inLightCone(source(), 5, 1));
  assert(!inLightCone(source(), 5, 3));
  assert.equal(viewFor(state, player).maps[0].visibility[1][5], 4);
  assert.equal(renderedLight().coverage[map.width + 5], 4);

  use('drop');
  const object = map.objects.at(-1);
  assert.equal(object.rotation, 0, 'the map footprint still uses quarter turns');
  assert.equal(source().rotation, .5);
  act(player, 'interactObject', { objectId: object.id, action: 'rotate-light' });
  assert.equal(source().rotation, 1);
  act(dm, 'updateObject', { mapId: map.id, objectId: object.id, rotation: 1.5 });
  assert.equal(source().rotation, 1.5);
  assert.equal(viewFor(state, player).maps[0].objects.find(entry => entry.id === object.id).lightDiagonal, true);
  assert.equal(lightSourcesForScene(JSON.parse(JSON.stringify(map)))[0].rotation, 1.5);

  act(player, 'interactObject', { objectId: object.id, action: 'take-light' });
  assert.equal(source().rotation, 1.5);
  for (let i = 0; i < 5; i++) use('turn');
  assert.equal(source().rotation, 0);
  assert.throws(() => act(dm, 'placeObject', { mapId: map.id, objectType: 'bullseye-lantern', x: 4, y: 3, rotation: .25 }),
    /45-degree steps/);
  act(dm, 'placeObject', { mapId: map.id, objectType: 'bullseye-lantern', x: 4, y: 3, rotation: 3.5 });
  assert.equal(lightSourcesForScene(map)[0].rotation, 3.5);
  assert(!map.objects.at(-1).light, 'placing or turning a normally lit prop does not start an oil clock');
});

test('gear has real equip actions and carrying more than capacity stops movement', () => {
  const { state, actor, dm, player, act, give } = table();
  const ac = actor.ac;
  act(player, 'equip', { itemId: 'shield', remove: true });
  assert.equal(actor.shieldId, null);
  assert.equal(actor.ac, ac - 2);
  act(player, 'equip', { itemId: 'shield' });
  assert.equal(actor.ac, ac);
  act(player, 'equip', { itemId: 'longsword', remove: true });
  assert.equal(actor.weaponId, 'unarmed-strike');
  give('rope');
  assert.throws(() => act(player, 'useItem', { itemId: 'rope' }), /no automated action/i);

  const inventory = [...actor.inventory];
  act(player, 'editCharacter', { sheet: { inventory: [...inventory, ...Array(5).fill('chain-mail')] } });
  const playerLoad = viewFor(state, player).actors.find(entry => entry.id === actor.id).load;
  assert.ok(playerLoad.overloaded);
  assert.deepEqual(viewFor(state, dm).actors.find(entry => entry.id === actor.id).load, playerLoad);
  assert.throws(() => act(player, 'move', { x: actor.x + 1, y: actor.y }), /capacity/);
  act(player, 'editCharacter', { sheet: { inventory, exhaustion: 2 } });
  assert.equal(actor.speed, 20);
  act(player, 'check', { ability: 'str', dc: 40 });
  assert.equal(state.log.at(-1).dice.outcome, 'failure');
  assert.equal(state.log.at(-1).dice.groups[0].modifier, Math.floor((actor.abilities.str - 10) / 2) - 4);
  act(player, 'move', { x: 4, y: 3 });
  assert.equal(actor.x, 4);
});

test('other players see worn armor and shields change with equipped gear', () => {
  const { state, actor, player, act } = table();
  const observer = register(state, 'player', 'Observer').session;
  act(observer, 'createCharacter', { name: 'Watchful' });
  const publicActor = () => viewFor(state, observer).actors.find(entry => entry.id === actor.id);
  assert.deepEqual([publicActor().armorId, publicActor().shieldId], ['chain-mail', 'shield']);
  assert.equal(publicActor().inventory, undefined);
  act(player, 'equip', { itemId: 'shield', remove: true });
  assert.equal(publicActor().shieldId, null);
  act(player, 'equip', { itemId: 'chain-mail', remove: true });
  assert.equal(publicActor().armorId, 'unarmored');
  act(player, 'equip', { itemId: 'shield' });
  assert.equal(publicActor().shieldId, 'shield');
});

test('spell slot adjustments use current counters and enforce their limits', () => {
  const { state, player, act, actor } = table();
  act(player, 'editCharacter', { sheet: { autoSlots: false, maxSlots: { 1: 2 } } });
  act(player, 'adjustSpellSlots', { level: 1, delta: -1 });
  assert.equal(actor.slots[1], 1);
  act(player, 'adjustSpellSlots', { level: 1, delta: 1 });
  assert.equal(act(player, 'adjustSpellSlots', { level: 1, delta: 1 }), false);
  assert.equal(actor.slots[1], 2);
  const other = register(state, 'player', 'Other').session;
  act(other, 'createCharacter', { name: 'Other' });
  assert.throws(() => act(other, 'adjustSpellSlots', { actorId: actor.id, level: 1, delta: -1 }), /own character/);
});

test('light profiles direct a bullseye cone and expire only after burning time', () => {
  const profile = itemLight('lantern-bullseye');
  assert.deepEqual([profile.bright, profile.dim], [60, 120]);
  const cone = { x: 4, y: 4, cone: profile.cone, rotation: 1 };
  assert.equal(inLightCone(cone, 6, 5), true);
  assert.equal(inLightCone(cone, 5, 5), false);
  assert.equal(inLightCone(cone, 2, 4), false);

  const light = newLight('torch', { lit: true, now: 20 });
  const actor = { inventory: ['torch', 'rations'], light };
  const state = { actors: [actor], maps: [] };
  assert.equal(nextLightExpiry(state), 3_600_020);
  setLightBurning(light, false, 600_020);
  assert.equal(nextLightExpiry(state), Infinity);
  setLightBurning(light, true, 1_200_020);
  assert.equal(nextLightExpiry(state), 4_200_020);
  assert.equal(expireLights(state, 4_200_019), false);
  assert.equal(expireLights(state, 4_200_020), true);
  assert.deepEqual(actor.inventory, ['rations']);
  assert.equal(actor.light, undefined);
});

test('linked triggers fire on boundary crossings and honor manual and automatic resets', () => {
  const { state, dm, player, map, act, place } = table();
  const plate = place('pressure-plate', 4, 3);
  const gate = place('iron-gate', 5, 3);
  act(dm, 'spawnActor', { kind: 'enemy', monsterId: 'bandit', name: 'Ambusher', x: 7, y: 3, hidden: true });
  const enemy = state.actors.at(-1);
  act(dm, 'updateObject', { objectId: plate.id, trigger: { event: 'enter', reset: 'manual', effects: [
    { targetId: gate.id, action: 'open' }, { targetId: enemy.id, action: 'reveal' },
  ] } });
  const step = dx => act(player, 'step', { dx, dy: 0 });
  step(1);
  assert.equal(gate.open, true);
  assert.equal(enemy.hidden, false);
  assert.equal(plate.triggerFired, true);
  assert.equal(viewFor(state, player).maps[0].objects.find(object => object.id === plate.id).trigger, undefined);
  act(dm, 'updateObject', { objectId: gate.id, open: false });
  step(-1);
  step(1);
  assert.equal(gate.open, false);
  assert.throws(() => act(player, 'resetObjectTrigger', { objectId: plate.id }), { status: 403 });
  act(dm, 'resetObjectTrigger', { objectId: plate.id });
  step(-1);
  step(1);
  assert.equal(gate.open, true);

  const lamp = place('brazier', 7, 5);
  act(dm, 'updateObject', { objectId: plate.id, trigger: { event: 'leave', reset: 'auto', effects: [
    { targetId: lamp.id, action: 'toggle' }, { targetId: enemy.id, action: 'hide' },
  ] } });
  step(-1);
  assert.equal(lamp.lit, false);
  assert.equal(enemy.hidden, true);
  step(1);
  assert.equal(lamp.lit, false, 'entering does not fire a leave trigger');
  step(-1);
  assert.equal(lamp.lit, true);
  act(dm, 'deleteActor', { actorId: enemy.id });
  assert.deepEqual(plate.trigger.effects, [{ targetId: lamp.id, action: 'toggle' }]);
  act(dm, 'deleteObject', { mapId: map.id, objectId: lamp.id });
  assert.equal(plate.trigger, undefined);
});
