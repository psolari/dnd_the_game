import assert from 'node:assert/strict';
import test from 'node:test';
import { catalog, makeCharacter } from '../src/rules.mjs';
import { createBuiltCharacter } from '../src/character-sheet.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { startingHitDice, startingHp } from '../public/starting-hp.mjs';
import { fixedLevelHp } from '../public/level-up.mjs';

const classes = new Map(catalog.classes.map(entry => [entry.id, entry]));
const classFor = id => classes.get(id);
const scores = { str: 15, dex: 12, con: 14, int: 13, wis: 10, cha: 8 };
const build = { name: 'Juniper', ancestryId: 'human', backgroundId: 'soldier', abilities: scores, abilityBonuses: { str: 2, dex: 1 } };

test('new sheets start without Heroic Inspiration and a manual grant survives reconnect', () => {
  assert.equal(makeCharacter(build).heroicInspiration, false);
  for (const ancestryId of ['human', 'dwarf']) {
    assert.equal(createBuiltCharacter({ ...build, ancestryId, heroicInspiration: true }).heroicInspiration, false);
  }
  const state = newCampaign();
  const player = register(state, 'player', 'Builder').session;
  perform(state, player, { ...build, type: 'createCharacter', buildSheet: true });
  const actorId = player.characterId;
  const rejoin = () => {
    const saved = JSON.parse(JSON.stringify(state));
    const browser = register(saved, 'player', 'Builder').session;
    return viewFor(saved, browser).actors.find(actor => actor.id === actorId);
  };
  assert.equal(rejoin().heroicInspiration, false);
  perform(state, player, { type: 'setHeroicInspiration', actorId, available: true });
  assert.equal(rejoin().heroicInspiration, true);
});

test('starting HP uses class Hit Dice, first-level maximum, Constitution and a minimum of 1 per later level', () => {
  const advances = [{ classId: 'fighter', level: 2 }, { classId: 'wizard', level: 2 }];
  const dice = startingHitDice(advances, classFor);
  assert.deepEqual(dice, [10, 10, 6, 6]);
  assert.equal(startingHp(dice, 14, false).total, 32);
  assert.equal(startingHp(dice, 14, true).total, 36);
  assert.deepEqual(startingHp(dice, 6, false, [1, 1, 6]).gains, [8, 1, 1, 4]);
  assert.equal(startingHp([12], 8, false, []).total, 11);
  assert.equal(startingHp(dice, 14, false, [1, 2, 7]), null);
  assert.equal(startingHp(dice, 14, false, [1]), null);
  assert.deepEqual(startingHitDice([{ classId: 'unknown', level: 1 }], classFor), []);
  const rolled = createBuiltCharacter({ ...build, classLevels: advances, startingHpRolls: [3, 2, 6] });
  assert.equal(rolled.maxHp, 29);
  assert.equal(rolled.hp, 29);
  assert.throws(() => createBuiltCharacter({ ...build, classLevels: advances, startingHpRolls: [3, 8, 6] }), /must match/);
  assert.equal(createBuiltCharacter({ ...build, classLevels: advances, maxHp: 40, hp: 24 }).hp, 24);
});

test('the original backgrounds use valid abilities, origin feats, training and equipment', () => {
  const originals = catalog.backgrounds.filter(background => background.gear);
  assert.equal(originals.length, 6);
  for (const background of originals) {
    const [first, second] = background.abilityOptions;
    const actor = createBuiltCharacter({
      ...build, backgroundId: background.id, abilityBonuses: { [first]: 2, [second]: 1 },
      inventory: background.gear, toolProficiencies: background.tools.map(id => catalog.items.find(item => item.id === id).name),
    });
    assert.equal(actor.abilities[first], scores[first] + 2);
    assert.equal(actor.originFeatId, background.featId);
    assert.ok(catalog.feats.some(feat => feat.id === background.featId && feat.type === 'origin'));
    assert.ok(background.skills.every(id => actor.skillIds.includes(id)));
    assert.deepEqual(actor.inventory, background.gear);
  }
  const custom = createBuiltCharacter({ ...build, backgroundId: 'custom', backgroundName: 'Village keeper', abilityBonuses: { int: 2, cha: 1 } });
  assert.equal(custom.backgroundName, 'Village keeper');
  assert.equal(custom.abilities.cha, 9);
});

test('Evoker 5 to 6 retains the subclass choice, advances base wizard features and uses base-class hit points', () => {
  const state = newCampaign();
  const player = register(state, 'player', 'Builder').session;
  const spec = { classId: 'wizard', subclassName: 'Evoker', level: 5 };
  perform(state, player, { ...build, type: 'createCharacter', buildSheet: true, classLevels: [spec] });
  const actor = state.actors.find(entry => entry.id === player.characterId);
  assert.equal(actor.maxHp, 32);
  assert.equal(actor.maxSlots[3], 2);
  assert.ok(actor.featureNames.includes('Memorize Spell'));
  assert.ok(!actor.featureNames.includes('Sculpt Spells'));
  const hp = fixedLevelHp(actor, classFor('wizard'));
  perform(state, player, { type: 'levelUpCharacter', actorId: actor.id, expectedRevision: state.revision, confirm: true,
    sheet: { classLevels: [{ ...spec, level: 6 }], ...hp } });
  const saved = JSON.parse(JSON.stringify(state));
  const browser = register(saved, 'player', 'Builder').session;
  const next = viewFor(saved, browser).actors.find(entry => entry.id === actor.id);
  assert.deepEqual(next.classLevels, [{ ...spec, level: 6 }]);
  assert.equal(next.maxHp, 38);
  assert.equal(next.maxSlots[3], 3);
  assert.ok(!next.featureNames.includes('Sculpt Spells'));
});
