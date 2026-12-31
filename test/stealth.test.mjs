import assert from 'node:assert/strict';
import test from 'node:test';
import { createMap } from '../src/maps.mjs';
import { newCampaign, perform, previewAreaSpell, previewAttackCover, register, viewFor } from '../src/game.mjs';
import { encounterAt } from '../src/encounters.mjs';
import { withGameplayDice } from '../src/gameplay-dice.mjs';

function table() {
  const map = createMap({ id: 'hideout', name: 'Hideout', width: 14, height: 12 });
  const state = { ...newCampaign(), maps: [map], mapId: map.id, actors: [] };
  const dm = register(state, 'dm', 'Guide').session;
  const player = register(state, 'player', 'Hunter').session;
  const other = register(state, 'player', 'Lookout').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  const get = seat => state.actors.find(actor => actor.id === seat.characterId);
  const at = (actor, x, y) => act(dm, 'updateActor', { actorId: actor.id, x, y });
  act(player, 'createCharacter', { name: 'Hunter', classId: 'wizard', ancestryId: 'human' });
  act(other, 'createCharacter', { name: 'Lookout', classId: 'rogue', ancestryId: 'dwarf' });
  at(get(player), 3, 4);
  at(get(other), 3, 5);
  const spawn = (kind, x, y, name = 'Copper Fox') => {
    act(dm, 'spawnActor', { kind, x, y, name, monsterId: 'bandit' });
    return state.actors.at(-1);
  };
  const vision = (ambient, enabled = false) => act(dm, 'setSceneVision', { enabled, ambient, remember: false });
  const actorView = (seat, id) => viewFor(state, seat).actors.find(actor => actor.id === id);
  return { state, map, dm, player, other, act, get, at, spawn, vision, actorView };
}

test('Hide rejects open sight and half cover, uses a real Stealth check, and authorizes only DM overrides', () => {
  const { state, dm, player, other, act, get, spawn, map, actorView } = table();
  const playerActor = get(player);
  spawn('enemy', 7, 4);
  map.objects.push({ id: 'table', type: 'table', x: 5, y: 4 });
  assert.throws(() => act(player, 'hide'), /outside enemy sight/);
  assert.throws(() => act(player, 'hide', { override: true }), { status: 403 });
  assert.throws(() => act(other, 'revealStealth', { actorId: playerActor.id }), { status: 403 });
  map.objects[0] = { id: 'door', type: 'wood-door', x: 5, y: 4, open: false };
  playerActor.skillBonuses = { stealth: -10 };
  playerActor.sheetOverrides = { initiative: 40 };
  act(dm, 'startCombat', { actorIds: [playerActor.id, get(other).id] });
  act(player, 'hide');
  assert.equal(actorView(player, playerActor.id).stealth, undefined);
  assert.equal(viewFor(state, player).combat.action, false);
  assert.match(viewFor(state, player).log.at(-1).dice.summary, /Hide failed/);
});

test('individual observers see a hiding ally according to their senses and Passive Perception, including after reconnect', () => {
  const { state, dm, player, other, act, get, spawn, vision, actorView } = table();
  vision('darkness', true);
  get(player).skillBonuses = { perception: 25 };
  get(other).skillBonuses = { perception: 40 };
  const scout = spawn('npc', 5, 4);
  scout.skillBonuses = { stealth: 14 };
  act(dm, 'hide', { actorId: scout.id });
  assert.ok(scout.stealth);
  assert.equal(actorView(player, scout.id), undefined, 'human still needs light');
  assert.ok(actorView(other, scout.id), 'dwarf can use dim-light Passive Perception');
  assert.equal(actorView(other, scout.id).stealth, undefined, 'no DC or detection metadata for observers');
  act(dm, 'updateActor', { actorId: scout.id, x: 5, y: 5 });
  assert.equal(actorView(player, scout.id), undefined);
  const loaded = JSON.parse(JSON.stringify(state));
  const reconnect = register(loaded, 'player', 'Hunter').session;
  assert.ok(!viewFor(loaded, reconnect).actors.some(actor => actor.id === scout.id));
  act(dm, 'setVisionPreview', { actorId: player.characterId });
  assert.deepEqual(viewFor(state, dm).actors, viewFor(state, player).actors);
  assert.throws(() => act(dm, 'revealStealth', { actorId: scout.id }), { status: 409 });
  act(dm, 'setVisionPreview', { actorId: null });
  act(dm, 'revealStealth', { actorId: scout.id });
  assert.equal(scout.stealth, undefined);
});

test('closed doors and dim light change detection, and Search costs one combat action', () => {
  const { state, map, dm, player, other, act, get, spawn, vision, actorView } = table();
  const watcher = get(player);
  const enemy = spawn('enemy', 5, 4, 'Door Stalker');
  enemy.skillBonuses = { stealth: 14 };
  watcher.skillBonuses = { perception: 30 };
  map.objects.push({ id: 'door', type: 'wood-door', x: 4, y: 4, open: false });
  vision('dim');
  act(dm, 'hide', { actorId: enemy.id });
  assert.equal(actorView(player, enemy.id), undefined, 'total cover blocks detection even with high Perception');
  watcher.skillBonuses.perception = 12;
  enemy.stealth.dc = 20;
  act(dm, 'updateObject', { objectId: 'door', open: true });
  assert.equal(actorView(player, enemy.id), undefined, 'dim light reduces Passive Perception from 22 to 17');
  watcher.sheetOverrides = { initiative: 40 };
  act(dm, 'startCombat', { actorIds: [watcher.id, get(other).id, enemy.id] });
  const search = () => viewFor(state, player).log.findLast(entry => entry.dice?.label.endsWith('· Search'));
  act(player, 'searchObjects');
  assert.equal(viewFor(state, player).combat.action, false);
  assert.match(search().dice.summary, /low light/);
  assert.throws(() => act(player, 'searchObjects'), /already been used/);
  // Bright light raises passive awareness enough to find the same hidden enemy.
  act(dm, 'setSceneVision', { ambient: 'bright' });
  assert.ok(actorView(player, enemy.id));
  assert.equal(enemy.stealth, undefined);
});

test('a successful nearby Search can beat passive awareness and cannot discover DM-staged actors', () => {
  const { state, dm, player, act, get, spawn, actorView } = table();
  const enemy = spawn('enemy', 5, 4, 'Searching Test Enemy');
  const staged = spawn('enemy', 5, 5, 'Unrevealed Encounter');
  staged.hidden = true;
  enemy.skillBonuses = { stealth: 14 };
  act(dm, 'hide', { actorId: enemy.id, override: true });
  const watcher = get(player);
  watcher.skillBonuses = { perception: 8 };
  // Keep passive Perception below the threshold: only a rolled Search should detect this creature.
  enemy.stealth.dc = 19;
  withGameplayDice((_actor, label, _signature, generate) => {
    assert.equal(label, 'Perception');
    const roll = generate();
    return { ...roll, rolls: [16], natural: 16, total: roll.modifier + 16,
      diceGroups: [{ ...roll.diceGroups[0], faces: [16], kept: 0 }] };
  }, Date.now(), () => act(player, 'searchObjects'));
  assert.ok(actorView(player, enemy.id));
  assert.equal(enemy.stealth, undefined);
  assert.match(state.log.at(-1).dice.summary, /Found Searching Test Enemy/);
  assert.equal(actorView(player, staged.id), undefined);
  assert.ok(!viewFor(state, player).log.some(entry => entry.text.includes(staged.name)));
});

test('hidden identities stay out of map snapshots, initiative, movement trails, and targeting', () => {
  const { state, map, dm, player, other, act, get, spawn, actorView } = table();
  const enemy = spawn('enemy', 5, 4, 'Secret Fox');
  enemy.skillBonuses = { stealth: 25 };
  const mage = get(player);
  Object.assign(mage, { spellIds: ['fireball'], slots: { 3: 1 }, maxSlots: { 3: 1 }, level: 5, sheetOverrides: { initiative: 40 } });
  act(dm, 'hide', { actorId: enemy.id, override: true });
  act(dm, 'move', { actorId: enemy.id, x: 6, y: 4 });
  act(dm, 'startCombat', { actorIds: [player.characterId, other.characterId, enemy.id] });
  const before = viewFor(state, player);
  assert.ok(!JSON.stringify(before).includes(enemy.id));
  assert.ok(!JSON.stringify(before).includes(enemy.name));
  const initiative = viewFor(state, dm).log.find(entry => entry.dice?.label === 'Initiative');
  assert.equal(initiative.dice.groups.find(group => group.actorId === enemy.id).faces.length, 2);
  assert.throws(() => act(player, 'attack', { targetId: enemy.id }), { status: 404 });
  assert.throws(() => previewAttackCover(state, player, { targetId: enemy.id }), { status: 404 });
  const area = previewAreaSpell(state, player, { point: { x: 6, y: 4 }, spellId: 'fireball', mapId: map.id });
  assert.ok(!JSON.stringify(area).includes(enemy.name));
  act(dm, 'revealStealth', { actorId: enemy.id });
  assert.equal(actorView(player, enemy.id).lastMove, undefined);
});

test('the attack roll gains concealment advantage and reveals the attacker; only Verbal spells end hiding on cast', () => {
  const { state, dm, player, act, get, at, spawn, actorView } = table();
  const mage = get(player);
  mage.skillBonuses = { stealth: 20 };
  const foe = spawn('enemy', 7, 4);
  at(foe, 4, 4);
  act(dm, 'hide', { actorId: mage.id, override: true });
  act(player, 'attack', { targetId: foe.id });
  const attack = state.log.findLast(entry => entry.animation?.kind === 'attack');
  assert.equal(attack.dice.groups[0].faces.length, 2);
  assert.equal(attack.dice.groups[0].faces[attack.dice.groups[0].kept], Math.max(...attack.dice.groups[0].faces));
  assert.equal(actorView(player, mage.id).stealth, undefined);
  Object.assign(mage, { spellIds: ['minor-illusion', 'magic-missile'], slots: { 1: 1 }, maxSlots: { 1: 1 } });
  foe.hp = foe.maxHp;
  act(dm, 'hide', { actorId: mage.id, override: true });
  act(player, 'cast', { spellId: 'minor-illusion' });
  assert.ok(mage.stealth);
  act(player, 'cast', { spellId: 'magic-missile', targetId: foe.id });
  assert.equal(mage.stealth, undefined);
});

test('concealed movement stays private and does not offer an opportunity attack to an unaware enemy', () => {
  const { state, map, dm, player, act, get, spawn } = table();
  const mage = get(player);
  mage.sheetOverrides = { initiative: 40 };
  mage.skillBonuses = { stealth: 20 };
  const foe = spawn('enemy', 4, 4);
  act(dm, 'hide', { actorId: mage.id, override: true });
  act(dm, 'startCombat', { actorIds: [mage.id, foe.id] });
  act(player, 'step', { dx: -1, dy: 0 });
  assert.equal(encounterAt(state, map.id).reaction, undefined);
  assert.equal(mage.x, 2);
  assert.ok(mage.stealth);
  assert.ok(mage.lastMove.concealed);
});

test('a hostile observer can spot a creature crossing a gap without exposing the earlier movement path', () => {
  const { state, map, dm, player, other, act, get, at, spawn, actorView } = table();
  const scout = get(player);
  at(scout, 4, 5);
  at(get(other), 7, 9);
  for (let y = 0; y < map.height; y++) if (y !== 7) map.tiles[y][5] = 'wall';
  const guard = spawn('enemy', 7, 7);
  guard.skillBonuses = { perception: 40 };
  scout.skillBonuses = { stealth: 14 };
  act(player, 'hide');
  assert.ok(scout.stealth);
  act(player, 'move', { x: 4, y: 9 });
  assert.equal(scout.stealth, undefined);
  assert.equal(scout.y, 9);
  assert.equal(actorView(other, scout.id), undefined, 'the lookout cannot see the scout’s final tile through the wall');
  act(dm, 'setTile', { x: 5, y: 9, tile: 'grass' });
  assert.equal(actorView(other, scout.id).lastMove, undefined, 'seeing the scout does not reveal the earlier hidden path');
  assert.match(viewFor(state, player).log.at(-1).text, /was spotted/);
});

test('optional roll review hides the attempt until commitment and survives save and reload', () => {
  const { state, player, other, dm, act, get, vision } = table();
  vision('darkness');
  get(player).skillBonuses = { stealth: 14 };
  get(player).heroicInspiration = true;
  act(player, 'setGameplayReviewPreference', { enabled: true });
  act(player, 'hide');
  assert.equal(get(player).stealth, undefined);
  const pending = viewFor(state, player).gameplayReview;
  assert.equal(pending.label, 'Stealth');
  assert.deepEqual(viewFor(state, other).gameplayReview, { waiting: true });
  const loaded = JSON.parse(JSON.stringify(state));
  const reconnect = register(loaded, 'player', player.name).session;
  const decision = { type: 'decideGameplayRoll', transactionId: pending.id, decisionId: pending.decisionId, decision: 'keep' };
  assert.throws(() => perform(loaded, other, decision), { status: 403 });
  perform(loaded, reconnect, decision);
  assert.equal(viewFor(loaded, reconnect).actors.find(actor => actor.id === reconnect.characterId).stealth.dc, pending.total);
  assert.ok(!viewFor(loaded, other).actors.some(actor => actor.id === reconnect.characterId));
  assert.equal(viewFor(loaded, dm).log.filter(entry => entry.dice?.summary?.startsWith('Hiding ·')).length, 1);
  assert.throws(() => perform(loaded, reconnect, decision), { status: 409 });
});
