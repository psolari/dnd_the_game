import assert from 'node:assert/strict';
import { test } from 'node:test';
import { customSpellFor, normalizeCustomSpell } from '../public/custom-spells.mjs';
import { spellDetailRows } from '../public/spellbook-info.mjs';
import { combatEffectFamily } from '../public/world-effects.mjs';
import { newCampaign, perform, previewAreaSpell, register, viewFor } from '../src/game.mjs';
import { createMap, TILE_TYPES } from '../src/maps.mjs';
import { portableState, validatePortableState } from '../src/portable-campaign.mjs';

const frost = {
  id: 'custom-spell-00000000000000000000000000000003', name: 'Glacier Ring', type: 'save', target: 'area',
  area: { type: 'sphere', size: 15 }, level: 1, school: 'evocation', castingTime: '1 Action', range: 35,
  save: 'dex', fixedDc: 18, saveSuccess: 'half', diceCount: 2, die: 6, modifier: 6, upcastDice: 1, damageType: 'cold',
  concentration: false, components: ['V', 'S'], animation: 'radiant', description: 'Private spell description.',
};

function table(definition = frost) {
  const map = createMap({ id: 'yard', name: 'Yard', width: 20, height: 16 });
  const away = createMap({ id: 'away', name: 'Away', width: 12, height: 12 });
  const state = { ...newCampaign(), maps: [map, away], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Director').session;
  const mage = register(state, 'player', 'Mage').session;
  const ally = register(state, 'player', 'Ally').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const actor = seat => state.actors.find(a => a.id === seat.characterId);
  act(mage, 'createCharacter', {
    name: 'Ash', buildSheet: true, classId: 'wizard', customSpellDefinitions: [definition],
    knownSpellIds: [definition.id], spellIds: [definition.id], maxSlots: { 1: 2, 2: 2 }, maxHp: 60,
  });
  act(ally, 'createCharacter', { name: 'Elm', classId: 'wizard' });
  Object.assign(actor(mage), { x: 4, y: 5, sheetOverrides: { initiative: 60 }, heroicInspiration: false });
  Object.assign(actor(ally), { x: 6, y: 5, hp: 80, maxHp: 80, saveBonuses: { dex: 60 }, heroicInspiration: false });
  const place = (x, y, extra) => {
    act(dm, 'spawnActor', { mapId: map.id, x, y, kind: 'enemy', monsterId: 'wolf', ...extra });
    const wolf = state.actors.at(-1);
    Object.assign(wolf, { hp: 60, maxHp: 60, saveBonuses: { dex: -60 } });
    return wolf;
  };
  const aim = { mapId: map.id, spellId: definition.id, point: { x: 7, y: 5 } };
  const preview = (fields = {}, seat = mage) => previewAreaSpell(state, seat, { ...aim, ...fields });
  const cast = (fields = {}, seat = mage) => act(seat, 'cast', { ...aim, previewRevision: state.revision, confirmArea: true, ...fields });
  const event = seat => viewFor(state, seat).log.find(row => row.animation?.spellId === definition.id);
  const combat = () => act(dm, 'startCombat', { mapId: map.id, actorIds: [mage.characterId, ally.characterId] });
  return { state, dm, mage, ally, map, away, act, actor, place, cast, preview, event, combat };
}

test('custom area definitions validate each dimension and derive direction from shape', () => {
  for (const type of ['sphere', 'square', 'cone', 'cube', 'line']) {
    const area = { type, size: 15, ...(type === 'line' ? { width: 10 } : {}) };
    const custom = normalizeCustomSpell({ ...frost, area: { ...area, direction: 'invalid' } });
    assert.deepEqual(custom.area, area);
    const resolved = customSpellFor({ customSpellDefinitions: [custom] }, custom.id);
    assert.equal(resolved.type, 'area-save');
    assert.equal(resolved.area.direction, ['cone', 'cube', 'line'].includes(type));
    assert.equal(resolved.range, resolved.area.direction ? 0 : 35);
  }
  for (const patch of [
    { area: undefined }, { area: { type: 'spline', size: 10 } }, { area: { type: 'square', size: 16 } },
    { area: { type: 'cone', size: 100 } }, { area: { type: 'line', size: 15, width: 0 } }, { type: 'attack' },
  ]) assert.throws(() => normalizeCustomSpell({ ...frost, ...patch }));
  const area = customSpellFor({ customSpellDefinitions: [frost] }, frost.id);
  assert.deepEqual(spellDetailRows(area).find(([label]) => label === 'Area'), ['Area', 'Sphere · 15 ft radius']);
  assert.deepEqual(spellDetailRows(area).find(([label]) => label === 'Damage'), ['Damage', '2d6 +6 cold']);
});

test('each area shape uses its own footprint, with squares anchored and directional casts excluding the source', () => {
  for (const type of ['sphere', 'square', 'cone', 'cube', 'line']) {
    const area = { type, size: 15, ...(type === 'line' ? { width: 5 } : {}) };
    const { preview, mage } = table({ ...frost, area });
    const result = preview();
    const has = (x, y) => result.tiles.some(tile => tile.x === x && tile.y === y);
    assert(!result.reason, type);
    assert(has(7, 5), type);
    assert.equal(has(4, 5), type === 'sphere', type);
    assert.equal(result.targets.some(target => target.id === mage.characterId), type === 'sphere', type);
    if (type === 'square') assert.equal(result.tiles.length, 9);
    if (type === 'line') assert.deepEqual(result.tiles, [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 7, y: 5 }]);
  }
});

test('an upcast rolls shared damage once, uses separate saves and cover, and conceals hidden outcomes', () => {
  const { dm, mage, ally, actor, map, place, preview, cast, event, act, state, away } = table();
  const hidden = place(7, 6, { name: 'Hidden Wolf', hidden: true });
  const blocked = place(10, 5, { name: 'Behind the Wall' });
  map.tiles[5][9] = 'wall';
  act(dm, 'updateActor', { actorId: ally.characterId, coverOverride: 'half' });
  const plan = preview({ slotLevel: 2 });
  assert(plan.targets.some(target => target.id === ally.characterId && target.friendly && target.cover === 'half'));
  assert(!plan.targets.some(target => target.id === hidden.id));
  assert(plan.blocked.some(target => target.id === blocked.id));

  cast({ slotLevel: 2, diceCount: 20, area: { type: 'square' } });
  assert.equal(actor(mage).slots[2], 1);
  const all = event(dm);
  const damage = all.dice.groups.find(group => group.label === 'Damage · cold');
  assert.equal(damage.faces.length, 3);
  const raw = damage.faces.reduce((sum, face) => sum + face, damage.modifier);
  assert.equal(actor(ally).hp, 80 - Math.floor(raw / 2));
  assert.equal(hidden.hp, 60 - raw);
  assert.equal(blocked.hp, 60);
  assert.match(all.text, /DC 18 DEX save/);
  assert.match(all.dice.groups.find(group => group.actorId === ally.characterId).label, /Half cover/);
  assert.equal(combatEffectFamily(all.animation), 'radiant');
  assert(all.animation.targets.some(target => target.id === hidden.id));
  for (const seat of [mage, ally]) {
    const player = event(seat);
    assert(!player.animation.targets.some(target => target.id === hidden.id));
    assert(!player.dice.groups.some(group => group.actorId === hidden.id));
    assert.doesNotMatch(JSON.stringify(player), /Hidden Wolf|Private spell description/);
  }
  const loaded = validatePortableState(portableState(state), TILE_TYPES, (okay, error) => assert.ok(okay, error));
  assert.deepEqual(loaded.actors.find(a => a.id === mage.characterId).customSpellDefinitions[0].area, frost.area);
  act(dm, 'sendCharacters', { mapId: away.id, actorIds: [ally.characterId] });
  assert.equal(event(ally), undefined);
});

test('unavailable, unconfirmed and stale placements do not spend resources', () => {
  const { dm, mage, ally, map, cast, preview, act, actor } = table();
  assert.throws(() => preview({}, ally), { status: 404 });
  assert.throws(() => cast({ confirmArea: false }), /confirm the spell/);
  assert.throws(() => cast({ previewRevision: -1 }), /map changed/);
  assert.throws(() => cast({ targetOverrides: [ally.characterId] }), { status: 403 });
  assert.throws(() => cast({ point: { x: 18, y: 5 } }), /out of range/);
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  for (let y = 0; y < map.height; y++) map.tiles[y][8] = 'wall';
  const point = { x: 9, y: 5 };
  const plan = preview({ point });
  assert.match(plan.reason, /caster can see/);
  assert.deepEqual(plan.targets, []);
  assert.deepEqual(plan.tiles, []);
  assert.throws(() => cast({ point }), /caster can see/);
  assert.equal(actor(mage).slots[1], 2);
});

test('a bonus-action cone uses Pact Magic and commits only when Counterspell resolves', () => {
  const definition = { ...frost, castingTime: '1 Bonus Action', area: { type: 'cone', size: 15 }, concentration: true };
  const { dm, mage, ally, map, actor, act, state, combat, cast, preview, event } = table(definition);
  act(dm, 'editCharacter', { actorId: mage.characterId, sheet: { pactMagic: { level: 2, max: 2, current: 2 } } });
  act(dm, 'editCharacter', { actorId: ally.characterId, sheet: { spellIds: ['counterspell'], maxSlots: { 3: 1 }, slots: { 3: 1 } } });
  actor(mage).saveBonuses = { con: -60 };
  combat();
  assert.equal(preview({ slotLevel: 'pact' }).range, 15);
  cast({ slotLevel: 'pact' });
  const first = viewFor(state, ally).combat.reaction;
  assert.equal(first.kind, 'counterspell');
  assert.equal(actor(mage).pactMagic.current, 1);
  assert.equal(event(dm), undefined);
  assert.equal(actor(ally).hp, 80);
  act(ally, 'resolveReaction', { reactionId: first.id, choice: 'use' });
  assert.equal(actor(mage).pactMagic.current, 2);
  assert.equal(viewFor(state, mage).combat.action, true);
  assert.equal(viewFor(state, mage).combat.bonus, false);
  assert.equal(event(dm), undefined);
  act(dm, 'endCombat', { mapId: map.id });
  cast({ slotLevel: 'pact' });
  assert.equal(actor(mage).pactMagic.current, 1);
  assert.equal(actor(mage).concentration, frost.name);
  assert.equal(event(dm).animation.area.direction, true);
});

test('a bystander who could not see the cast cannot recover its animation by moving closer later', () => {
  const { state, dm, ally, map, act, cast, event, place } = table();
  place(7, 5, { name: 'Practice Wolf' });
  for (let y = 0; y < map.height; y++) map.tiles[y][11] = 'wall';
  act(dm, 'updateActor', { actorId: ally.characterId, x: 15, y: 5 });
  act(dm, 'setSceneVision', { mapId: map.id, enabled: true, ambient: 'bright' });
  cast();
  assert.equal(event(ally), undefined);
  act(dm, 'updateActor', { actorId: ally.characterId, x: 9, y: 5 });
  assert(viewFor(state, ally).actors.some(actor => actor.name === 'Ash'));
  assert.equal(event(ally), undefined);
});

test('a pending area dice review publishes no effects or costs until committed', () => {
  const { state, mage, ally, dm, actor, act, cast, event } = table();
  Object.assign(actor(ally), { heroicInspiration: true, reviewGameplayDice: true });
  cast();
  const first = viewFor(state, dm).gameplayReview;
  assert.equal(first.waiting, true);
  assert.equal(actor(mage).slots[1], 2);
  assert.equal(actor(ally).hp, 80);
  assert.equal(event(dm), undefined);
  act(dm, 'cancelGameplayRoll', { transactionId: first.id, decisionId: first.decisionId });
  assert.equal(event(dm), undefined);

  cast();
  const second = viewFor(state, ally).gameplayReview;
  state.revision++;
  act(ally, 'decideGameplayRoll', { transactionId: second.id, decisionId: second.decisionId, decision: 'keep' });
  assert.equal(actor(mage).slots[1], 1);
  assert(actor(ally).hp < 80);
  assert(event(dm));
});
