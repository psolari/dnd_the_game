import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newCampaign, perform, previewAreaSpell, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';
import { catalog, resolveSpell } from '../src/rules.mjs';
import { planSpellArea } from '../src/spell-area.mjs';

const spell = id => catalog.spells.find(entry => entry.id === id);
const position = (x, y) => ({ x, y });
const character = (id, x, y, extra = {}) => ({
  id, name: id, kind: 'enemy', mapId: 'arena', x, y, hp: 72, maxHp: 72, abilities: {},
  saveBonuses: { dex: -100, con: -100 }, ...extra,
});

function fixture() {
  const state = newCampaign();
  const map = createMap({ id: 'arena', name: 'Arena', width: 28, height: 15 });
  map.spawn = position(2, 6);
  const other = createMap({ id: 'elsewhere', name: 'Elsewhere', width: 28, height: 15 });
  Object.assign(state, { maps: [map, other], mapId: map.id, actors: [] });
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Caster').session;
  const ally = register(state, 'player', 'Companion').session;
  perform(state, player, { type: 'createCharacter', classId: 'wizard', name: 'Mage' });
  perform(state, ally, { type: 'createCharacter', classId: 'fighter', name: 'Guardian' });
  const [caster, friend] = state.actors;
  Object.assign(caster, { level: 11, spellIds: ['fireball', 'shatter', 'thunderwave', 'lightning-bolt', 'burning-hands', 'acid-splash', 'fire-bolt'],
    slots: { 1: 3, 2: 2, 3: 2, 4: 1 }, maxSlots: { 1: 3, 2: 2, 3: 2, 4: 1 }, hp: 80, maxHp: 80 });
  Object.assign(friend, { x: 8, y: 7, hp: 80, maxHp: 80, saveBonuses: { dex: -100 } });
  const aim = (spellId, point, extra) => ({ actorId: caster.id, mapId: map.id, spellId, point, ...extra });
  const preview = (spellId, point, session = player, options = {}) => previewAreaSpell(state, session, aim(spellId, point, options));
  const cast = (spellId, point, options, session = player) => perform(state, session, {
    type: 'cast', ...aim(spellId, point, { confirmArea: true, ...options }),
  });
  return { state, map, other, dm, player, ally, caster, friend, preview, cast };
}

test('Fireball can land on empty ground and resolve a shared damage roll against visible and unseen creatures', () => {
  const { state, map, player, ally, caster, friend, preview, cast } = fixture();
  const large = character('Large target', 3, 5, { size: 'Huge' });
  const hidden = character('Secret watcher', 10, 6, { hidden: true });
  const flying = character('High flyer', 10, 7, { altitude: 6 });
  const blocked = character('Behind masonry', 10, 8);
  const elsewhere = character('Other floor', 9, 5, { mapId: 'elsewhere' });
  state.actors.push(large, hidden, flying, blocked, elsewhere);
  map.tiles[7][9] = 'wall';
  const target = position(8, 6);
  const plan = preview('fireball', target, player, { slotLevel: 4 });
  assert.equal(plan.reason, undefined);
  assert.deepEqual(plan.targets.map(({ id }) => id), [friend.id, large.id]);
  assert.ok(plan.targets[0].friendly);
  assert.ok(plan.tiles.some(({ x, y }) => x === target.x && y === target.y));
  assert.equal(caster.slots[4], 1);

  cast('fireball', target, { slotLevel: 4, previewRevision: plan.revision });
  assert.equal(caster.slots[4], 0);
  assert.equal(caster.slots[3], 2);
  assert.ok(friend.hp < 80 && large.hp < 72 && hidden.hp < 72);
  assert.equal(flying.hp, 72);
  assert.equal(blocked.hp, 72);
  assert.equal(elsewhere.hp, 72);
  const entry = viewFor(state, player).log.find(log => log.animation?.spellId === 'fireball');
  assert.equal(entry.dice.groups[0].faces.length, 9);
  assert.equal(entry.dice.summary, '0 passed · 2 failed');
  assert.deepEqual(entry.animation.targets.map(({ id }) => id), [friend.id, large.id]);
  assert.ok(!JSON.stringify(viewFor(state, ally)).includes(hidden.id));
});

test('invalid, stale and unconfirmed placements leave spell slots and health untouched', () => {
  const { state, map, player, caster, friend, preview, cast } = fixture();
  assert.throws(() => preview('fireball', { x: -1, y: 6 }), { status: 400 });
  const target = position(8, 6);
  map.tiles[6][4] = 'wall';
  assert.match(preview('fireball', target).reason, /Terrain/);
  assert.throws(() => cast('fireball', target), { status: 409 });
  map.elevations = { '8,6': 40 };
  assert.match(preview('fireball', target).reason, /out of range/);
  map.elevations = {};
  map.tiles[6][4] = 'grass';
  assert.throws(() => cast('fireball', target, { confirmArea: false }), { status: 409 });
  state.revision++;
  assert.throws(() => cast('fireball', target, { previewRevision: 0 }), { status: 409 });
  assert.throws(() => cast('fireball', target, { targetOverrides: [] }, player), { status: 403 });
  assert.equal(caster.slots[3], 2);
  assert.equal(friend.hp, 80);
});

test('directional templates distinguish cone, line and cube, and check elevation and closed doors', () => {
  const { map, caster } = fixture();
  const origin = position(10, 6);
  const cone = planSpellArea(map, caster, spell('burning-hands'), origin);
  const line = planSpellArea(map, caster, spell('lightning-bolt'), origin);
  const cube = planSpellArea(map, caster, spell('thunderwave'), origin);
  assert.equal(cone.affects(character('Near center', 3, 6)), true);
  assert.equal(cone.affects(character('Near edge', 3, 7)), false);
  assert.equal(cone.affects(character('Far edge', 5, 7)), true);
  assert.equal(cube.affects(character('Near edge', 3, 7)), true);
  assert.equal(cube.affects(character('Above cube', 3, 7, { altitude: 3 })), false);
  assert.equal(line.affects(character('Far center', 21, 6)), true);
  assert.equal(line.affects(character('Far edge', 21, 7)), false);
  assert.equal(line.affects(character('Above line', 21, 6, { altitude: 1 })), false);
  assert.equal(line.affects(character('Behind', 1, 6)), false);
  assert.equal(line.affects(caster), false);
  map.objects.push({ type: 'wood-door', id: 'door', x: 6, y: 6, open: false });
  assert.equal(planSpellArea(map, caster, spell('lightning-bolt'), origin).affects(character('Behind door', 7, 6)), false);
  map.objects.at(-1).open = true;
  assert.equal(planSpellArea(map, caster, spell('lightning-bolt'), origin).affects(character('Past door', 7, 6)), true);
});

test('Thunderwave pushes a failed save until a wall blocks the forced movement', () => {
  const { state, map, caster, preview, cast } = fixture();
  const enemy = character('Pushed creature', 3, 6);
  state.actors.push(enemy);
  map.tiles[6][5] = 'wall';
  const aim = position(6, 6);
  assert.deepEqual(preview('thunderwave', aim).targets.map(({ id }) => id), [enemy.id]);
  cast('thunderwave', aim);
  assert.equal(enemy.x, 4);
  assert.equal(enemy.y, 6);
  assert.equal(enemy.lastMove.path.length, 1);
  assert.equal(caster.slots[1], 2);
});

test('DM target overrides remain restricted to the caster’s scene', () => {
  const { state, dm, caster, friend, cast } = fixture();
  const other = character('Elsewhere', 9, 5, { mapId: 'elsewhere' });
  state.actors.push(other);
  const target = position(8, 6);
  assert.throws(() => cast('fireball', target, { targetOverrides: [other.id] }, dm), { status: 404 });
  assert.equal(caster.slots[3], 2);
  cast('fireball', target, { targetOverrides: [] }, dm);
  assert.equal(friend.hp, 80);
  assert.equal(caster.slots[3], 1);
});

test('vision limits the spell preview and names an unseen impact only to the affected player', () => {
  const { state, map, player, ally, dm, preview, cast, friend } = fixture();
  map.vision = { enabled: true, ambient: 'darkness' };
  const blindPreview = preview('fireball', position(8, 6));
  assert.equal(blindPreview.reason, undefined);
  assert.equal(blindPreview.distance, null);
  assert.deepEqual(blindPreview.targets, []);
  assert.deepEqual(blindPreview.tiles, []);
  const enemy = character('Offscreen caster', 3, 6, { hidden: true, spellIds: ['lightning-bolt'], slots: { 3: 1 } });
  Object.assign(friend, position(8, 6));
  state.actors.push(enemy);
  cast('lightning-bolt', position(10, 6), { actorId: enemy.id }, dm);
  assert.ok(friend.hp < 80);
  const events = viewFor(state, ally).log;
  assert.ok(events.some(entry => entry.text.startsWith('An area spell reaches you.')));
  assert.ok(!JSON.stringify(events).includes(enemy.id));
  assert.ok(!JSON.stringify(viewFor(state, player)).includes(enemy.id));
});

test('Acid Splash scales with character level and a successful save takes no damage', () => {
  const { caster } = fixture();
  const foe = character('Successful save', 6, 6, { saveBonuses: { dex: 100 } });
  const result = resolveSpell(caster, caster, 'acid-splash', { targets: [foe] });
  assert.equal(result.damageDiceGroups[0].faces.length, 3);
  assert.equal(result.targetResults[0].passed, true);
  assert.equal(result.targetResults[0].damage, 0);
  assert.equal(caster.slots[3], 2);
});

test('creature-targeted spells retain their existing casting path', () => {
  const { state, player, caster } = fixture();
  const enemy = character('Chosen target', 5, 6, { ac: 10 });
  state.actors.push(enemy);
  perform(state, player, { type: 'cast', spellId: 'fire-bolt', targetId: enemy.id });
  const cast = viewFor(state, player).log.find(entry => entry.animation?.spellId === 'fire-bolt');
  assert.equal(cast.animation.targetId, enemy.id);
  assert.equal(caster.slots[3], 2);
});

test('combat area casting spends one action and the requested Pact Magic slot', () => {
  const { state, map, caster, friend, preview, cast } = fixture();
  caster.pactMagic = { current: 1, max: 1, level: 3 };
  state.encounters[map.id] = { order: [{ id: caster.id }, { id: friend.id }], index: 1, activeId: friend.id, action: true };
  assert.throws(() => preview('fireball', position(8, 6)), { status: 409, message: /Wait for your turn/ });
  const combat = state.encounters[map.id];
  Object.assign(combat, { index: 0, activeId: caster.id });
  cast('fireball', position(8, 6), { slotLevel: 'pact' });
  assert.equal(caster.pactMagic.current, 0);
  assert.equal(caster.slots[3], 2);
  assert.equal(combat.spellSlotSpent, true);
  assert.equal(combat.action, false);
  assert.throws(() => cast('fireball', position(8, 6)), { status: 409 });
});
