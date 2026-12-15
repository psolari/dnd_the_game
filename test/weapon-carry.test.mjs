import assert from 'node:assert/strict';
import test from 'node:test';
import { carryWeaponId, drawsWeapon, WEAPON_CARRY_MS, weaponCarryBlend, weaponCarryPose } from '../public/weapon-carry.mjs';
import { searchReference, TABLE_GUIDE } from '../public/dm-screen-reference.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { encounterAt } from '../src/encounters.mjs';
import { getAttackProfile, catalog } from '../src/rules.mjs';

function table() {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const owner = register(state, 'player', 'Owner').session;
  const other = register(state, 'player', 'Observer').session;
  const act = (seat, type, data = {}) => perform(state, seat, { type, ...data });
  act(dm, 'createMap', { name: 'Courtyard', width: 14, height: 12, theme: 'stone' });
  const map = state.maps.at(-1);
  act(dm, 'setSpawn', { mapId: map.id, x: 3, y: 3 });
  act(dm, 'activateMap', { mapId: map.id });
  act(owner, 'createCharacter', { name: 'Orin', ancestryId: 'human', classId: 'fighter' });
  act(other, 'createCharacter', { name: 'Bryn', ancestryId: 'human' });
  const actor = state.actors.find(entry => entry.id === owner.characterId);
  act(dm, 'updateActor', { actorId: actor.id, x: 4, y: 5 });
  const set = (sheathed, seat = owner, actorId = actor.id) => act(seat, 'setWeaponSheathed', { actorId, sheathed });
  return { state, dm, owner, other, actor, act, set };
}

test('stowing is restricted to actor controllers, persists equipment and selects unarmed strikes', () => {
  const { state, dm, owner, other, actor, act, set } = table();
  const visible = (session, world = state) => viewFor(world, session).actors.find(entry => entry.id === actor.id);
  assert.equal(visible(owner).weaponSheathed, undefined, 'older sheets default to drawn');
  assert.throws(() => set(true, other), { status: 403 });
  assert.throws(() => set('true'), /choose whether/i);
  const previous = structuredClone(actor);
  const profile = getAttackProfile(actor);
  const logCount = state.log.length;
  set(true);
  for (const seat of [dm, owner, other]) assert.equal(visible(seat).weaponSheathed, true);
  const { weaponSheathed, ...after } = actor;
  assert.deepEqual(after, previous, 'stowing changes carry state without unequipping or altering stats');
  const unarmed = getAttackProfile(actor, { unarmedOnly: true });
  assert.equal(unarmed.id, 'unarmed-strike');
  assert.deepEqual(unarmed.damage, [{ dice: '1+2', type: 'bludgeoning' }]);
  assert.notEqual(profile.id, unarmed.id);
  assert.deepEqual(getAttackProfile(actor), unarmed);
  assert.equal(state.log.length, logCount);
  assert.equal(set(true), false);
  assert.equal(visible(other, JSON.parse(JSON.stringify(state))).weaponSheathed, true);
  act(owner, 'equip', { itemId: actor.weaponId, remove: true });
  assert.equal(carryWeaponId(actor), null);
  assert.deepEqual(getAttackProfile(actor), unarmed);
  assert.throws(() => set(false), /no held weapon model/);
  act(owner, 'equip', { itemId: previous.weaponId });
  assert.equal(visible(other).weaponSheathed, true);
  assert.deepEqual(getAttackProfile(actor), unarmed, 're-equipped but still sheathed');
  set(false);
  assert.equal(visible(other).weaponSheathed, undefined);
  assert.deepEqual(getAttackProfile(actor), profile);
});

test('changing the carry pose leaves turn resources and real equip restrictions intact', () => {
  const { state, dm, owner, other, actor, act, set } = table();
  act(dm, 'startCombat', { actorIds: [actor.id, other.characterId] });
  const combat = structuredClone(encounterAt(state));
  set(true);
  set(false);
  assert.deepEqual(encounterAt(state), combat);
  const activeSeat = combat.activeId === actor.id ? owner : other;
  const inactiveSeat = activeSeat === owner ? other : owner;
  const inactiveActor = state.actors.find(entry => entry.id === inactiveSeat.characterId);
  assert.throws(() => act(inactiveSeat, 'equip', { itemId: inactiveActor.weaponId, remove: true }), /wait for your turn/i);
  const active = state.actors.find(entry => entry.id === activeSeat.characterId);
  act(activeSeat, 'equip', { itemId: active.weaponId, remove: true });
  assert.equal(encounterAt(state).weaponEquipped, true);
  assert.throws(() => act(activeSeat, 'equip', { itemId: active.inventory.find(id => carryWeaponId({ kind: 'player', weaponId: id })) }),
    /already changed weapons/i);
});

test('a DM can stow an armed NPC weapon and a hidden NPC stays hidden to players', () => {
  const { state, dm, owner, actor, act, set } = table();
  act(dm, 'spawnActor', { kind: 'npc', monsterId: 'bandit', x: 6, y: 5 });
  const npc = state.actors.at(-1);
  assert.ok(carryWeaponId(npc));
  set(true, dm, npc.id);
  assert.equal(viewFor(state, owner).actors.find(entry => entry.id === npc.id).weaponSheathed, true);
  act(dm, 'updateActor', { actorId: npc.id, hidden: true });
  assert.equal(viewFor(state, owner).actors.some(entry => entry.id === npc.id), false);
  act(dm, 'spawnActor', { kind: 'enemy', monsterId: 'wolf', x: 8, y: 5 });
  assert.throws(() => set(true, dm, state.actors.at(-1).id), /no held weapon model/);
  assert.equal(actor.weaponSheathed, undefined);
});

test('carry transitions reverse smoothly, snap for reduced motion and clear temporarily during attacks', () => {
  const pose = {};
  const id = 'longsword';
  assert.deepEqual(weaponCarryBlend(pose, id, false, 0), { blend: 0, active: false });
  assert.deepEqual(weaponCarryBlend(pose, id, true, 100), { blend: 0, active: true });
  const halfway = 100 + WEAPON_CARRY_MS / 2;
  assert.equal(weaponCarryBlend(pose, id, true, halfway).blend, .5);
  assert.equal(weaponCarryBlend(pose, id, false, halfway).blend, .5);
  assert.equal(weaponCarryBlend(pose, id, false, halfway + WEAPON_CARRY_MS).blend, 0);
  assert.deepEqual(weaponCarryBlend(pose, id, true, 900, { reducedMotion: true }), { blend: 1, active: false });
  assert.deepEqual(weaponCarryBlend(pose, id, true, 1000, { attacking: true }), { blend: 0, active: false });
  assert.deepEqual(weaponCarryBlend(pose, id, true, 1300), { blend: 0, active: true });
  assert.equal(weaponCarryBlend(pose, 'shortbow', true, 1320).blend, 1, 'equipment swaps update the worn model');
  assert.equal(drawsWeapon({ clip: 'slash', event: { weaponId: id } }), true);
  assert.equal(drawsWeapon({ clip: 'spell', event: { weaponId: id } }), false);
  assert.equal(drawsWeapon({ clip: 'bite', event: { weaponId: 'bite' } }), false);
});

test('drawn, reaching and worn poses use the same weapon and distinct mount positions', () => {
  const idle = [.36, .55, -.06];
  const stowedSword = weaponCarryPose('longsword', 1, idle, .55, -.77);
  const stowedBow = weaponCarryPose('longbow', 1, idle, .55, 1.43);
  assert.deepEqual(stowedSword.hand, idle, 'the hand releases the grip once the weapon is worn');
  assert.ok(stowedSword.weaponGrip[0] < 0 && stowedSword.mount.sheath);
  assert.ok(stowedBow.weaponGrip[2] >= .29 && !stowedBow.mount.sheath);
  const halfway = weaponCarryPose('longsword', .5, idle, .55, -.77);
  assert.ok(halfway.hand.every((value, axis) => Math.abs(value - halfway.weaponGrip[axis]) < 1e-9));
  const position = { x: 0, z: 0, floor: 0, yaw: 0, gait: 0, phase: 0 };
  function render(id, flags = {}) {
    const mesh = new Mesh();
    const model = actorMesh(mesh, { kind: 'player', hp: 10, weaponId: id }, position, flags);
    return { vertices: mesh.values, model };
  }
  const drawn = render('longsword');
  const stowed = render('longsword', { weaponCarry: 1 });
  assert.notDeepEqual(drawn.vertices, stowed.vertices);
  assert.notDeepEqual(stowed.vertices, render('unarmed-strike').vertices);
  assert.deepEqual(stowed.model.tip, stowed.model.hand);
  assert.notDeepEqual(render('longsword', { weaponCarry: .5 }).vertices, stowed.vertices);
  const action = { clip: 'slash', event: { weaponId: 'longsword' }, stance: [.26, .83, -.42, .18, .11, -.09, .19, 0] };
  assert.deepEqual(render('longsword', { action, weaponCarry: 1 }), render('longsword', { action }));
  for (const { id } of catalog.weapons.filter(weapon => weapon.id !== 'unarmed-strike')) {
    assert.equal(carryWeaponId({ kind: 'player', weaponId: id }), id);
    assert.ok(render(id, { weaponCarry: 1 }).vertices.every(Number.isFinite), id);
  }
});

test('weapon guidance describes unarmed attacks while sheathed', () => {
  const [entry] = searchReference(TABLE_GUIDE, 'sheathe unarmed');
  assert.equal(entry[0], 'Sheathe and draw weapons');
  assert.match(entry[1], /pilot a creature/i);
  assert.match(entry[1], /unarmed/i);
});
