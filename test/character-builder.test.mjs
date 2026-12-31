import assert from 'node:assert/strict';
import test from 'node:test';
import { catalog, initiativeRoll, makeCharacter } from '../src/rules.mjs';
import { createBuiltCharacter } from '../src/character-sheet.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { startingHitDice, startingHp } from '../public/starting-hp.mjs';
import { levelHp } from '../public/level-up.mjs';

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

test('the catalog includes all 16 PHB 2024 backgrounds with valid equipment and training', () => {
  const reference = [
    ['acolyte', 'int wis cha', 'insight religion', 'magic-initiate', 8],
    ['artisan', 'str dex int', 'investigation persuasion', 'crafter', 32],
    ['charlatan', 'dex con cha', 'deception sleight-of-hand', 'skilled', 15],
    ['criminal', 'dex con int', 'sleight-of-hand stealth', 'alert', 16],
    ['entertainer', 'str dex cha', 'acrobatics performance', 'musician', 11],
    ['farmer', 'str con wis', 'animal-handling nature', 'tough', 30],
    ['guard', 'str int wis', 'athletics perception', 'alert', 12],
    ['guide', 'dex con wis', 'stealth survival', 'magic-initiate', 3],
    ['hermit', 'con wis cha', 'medicine religion', 'healer', 16],
    ['merchant', 'con int cha', 'animal-handling persuasion', 'lucky', 22],
    ['noble', 'str int cha', 'history persuasion', 'skilled', 29],
    ['sage', 'con int wis', 'arcana history', 'magic-initiate', 8],
    ['sailor', 'str dex wis', 'acrobatics perception', 'tavern-brawler', 20],
    ['scribe', 'dex int wis', 'investigation perception', 'skilled', 23],
    ['soldier', 'str dex con', 'athletics intimidation', 'savage-attacker', 14],
    ['wayfarer', 'dex wis cha', 'insight stealth', 'lucky', 16],
  ];
  const backgrounds = catalog.backgrounds.filter(background => background.gear);
  assert.deepEqual(backgrounds.map(({ id, abilityOptions, skills, featId, gold }) =>
    [id, abilityOptions.join(' '), skills.join(' '), featId, gold]), reference);
  assert.equal(catalog.backgrounds.length, 17);
  for (const background of backgrounds) {
    assert.ok([...background.gear, ...background.tools].every(id => catalog.items.some(item => item.id === id)));
    assert.ok(catalog.feats.some(feat => feat.id === background.featId && feat.type === 'origin'));
    if (background.toolChoice || background.gearChoice) {
      assert.ok(catalog.items.some(item => item.category === (background.toolChoice ?? background.gearChoice)));
    }
  }
  const scribe = backgrounds.find(entry => entry.id === 'scribe');
  assert.equal(scribe.gear.filter(id => id === 'parchment').length, 12);
  assert.equal(scribe.gear.filter(id => id === 'oil').length, 3);
  const criminal = backgrounds.find(entry => entry.id === 'criminal');
  assert.equal(criminal.gear.filter(id => id === 'dagger').length, 2);
  const wayfarer = backgrounds.find(entry => entry.id === 'wayfarer');
  assert.deepEqual(wayfarer.tools, ['thieves-tools']);
  assert.equal(wayfarer.gearChoice, 'gaming-sets');
});

test('background proficiencies, feat, inventory and starting coins can be overridden', () => {
  const acolyte = createBuiltCharacter({
    ...build, backgroundId: 'acolyte', abilityBonuses: { wis: 2, int: 1 }, skillIds: ['religion'],
    toolProficiencies: [], inventory: ['robe'], currencies: { gp: 4 }, originFeatSpellList: 'druid',
  });
  assert.equal(acolyte.abilities.wis, 12);
  assert.equal(acolyte.originFeatId, 'magic-initiate');
  assert.equal(acolyte.originFeatSpellList, 'druid');
  assert.deepEqual(acolyte.skillIds, ['religion']);
  assert.deepEqual(acolyte.toolProficiencies, []);
  assert.deepEqual(acolyte.inventory, ['robe']);
  assert.equal(acolyte.gold, 4);
  for (const [backgroundId, expected] of [['acolyte', 'cleric'], ['guide', 'druid'], ['sage', 'wizard']]) {
    assert.equal(makeCharacter({ backgroundId }).originFeatSpellList, expected);
  }
  const custom = createBuiltCharacter({
    ...build, backgroundId: 'custom', backgroundName: 'Village keeper', abilityBonuses: { int: 2, cha: 1 },
    originFeatId: '', skillIds: [], inventory: [],
  });
  assert.equal(custom.backgroundName, 'Village keeper');
  assert.equal(custom.abilities.cha, 9);
  assert.deepEqual(custom.skillIds, []);
});

test('Evoker 5 to 6 receives Sculpt Spells and keeps wizard HP and slot progression', () => {
  const state = newCampaign();
  const player = register(state, 'player', 'Builder').session;
  const spec = { classId: 'wizard', subclassName: 'Evoker', level: 5 };
  perform(state, player, { ...build, type: 'createCharacter', buildSheet: true, classLevels: [spec] });
  const actor = state.actors.find(entry => entry.id === player.characterId);
  assert.equal(actor.maxHp, 32);
  assert.equal(actor.maxSlots[3], 2);
  assert.ok(actor.featureNames.includes('Memorize Spell'));
  assert.ok(!actor.featureNames.includes('Sculpt Spells'));
  perform(state, player, { type: 'levelUpCharacter', actorId: actor.id, expectedRevision: state.revision, confirm: true,
    hpChoice: { method: 'fixed' }, sheet: { classLevels: [{ ...spec, level: 6 }] } });
  const saved = JSON.parse(JSON.stringify(state));
  const browser = register(saved, 'player', 'Builder').session;
  const next = viewFor(saved, browser).actors.find(entry => entry.id === actor.id);
  assert.deepEqual(next.classLevels, [{ ...spec, level: 6 }]);
  assert.equal(next.maxHp, 38);
  assert.equal(next.maxSlots[3], 3);
  assert.equal(next.featureNames.filter(name => name === 'Sculpt Spells').length, 1);
  const other = createBuiltCharacter({ ...build, classLevels: [{ ...spec, subclassName: 'Illusionist', level: 6 }] });
  assert.ok(!other.featureNames.includes('Sculpt Spells'));
  const multiclass = createBuiltCharacter({ ...build, classLevels: [{ classId: 'fighter', level: 2 }, { ...spec, level: 4 }] });
  assert.ok(!multiclass.featureNames.includes('Sculpt Spells'));
});

test('advancement HP uses the gained class and survives reconnect with wounds and prior Constitution changes', () => {
  const scenarios = [
    { gained: 'fighter', con: 16, choice: { method: 'rolled', roll: 3 }, expected: [50, 43] },
    { gained: 'wizard', con: 14, choice: { method: 'fixed' }, expected: [47, 40] },
    { gained: 'wizard', con: 14, choice: { method: 'rolled', roll: 2 }, expected: [45, 38] },
    { gained: 'wizard', con: 14, manual: { maxHp: 49, hp: 31 }, expected: [49, 31] },
  ];
  for (const { gained, con, choice, manual, expected } of scenarios) {
    const state = newCampaign();
    const player = register(state, 'player', 'Advancement tester').session;
    perform(state, player, { ...build, type: 'createCharacter', buildSheet: true, ancestryId: 'dwarf',
      classLevels: [{ classId: 'fighter', level: 3 }], maxHp: 40, hp: 33 });
    const actorId = player.characterId;
    const classLevels = gained === 'fighter' ? [{ classId: 'fighter', level: 4 }]
      : [{ classId: 'fighter', level: 3 }, { classId: 'wizard', level: 1 }];
    const command = { type: 'levelUpCharacter', actorId, expectedRevision: state.revision, confirm: true,
      sheet: { classLevels, abilities: { con }, ...manual } };
    assert.throws(() => perform(state, player, { ...command, hpChoice: { method: 'rolled', roll: classFor(gained).hitDie + 1 } }),
      /Hit Die roll/);
    assert.throws(() => perform(state, player, { ...command, hpChoice: { method: 'rolled' } }), /roll the selected/);
    assert.equal(state.actors.find(actor => actor.id === actorId).level, 3);
    perform(state, player, { ...command, hpChoice: choice });
    const saved = JSON.parse(JSON.stringify(state));
    const seat = register(saved, 'player', 'Advancement tester').session;
    const updated = viewFor(saved, seat).actors.find(actor => actor.id === actorId);
    assert.equal(updated.level, 4);
    assert.deepEqual([updated.maxHp, updated.hp], expected);
    assert.equal(updated.abilities.con, con);
  }

  const downed = { level: 1, maxHp: 8, hp: 0, abilities: { con: 6 } };
  const health = levelHp(downed, classFor('wizard'), 6, 1);
  assert.deepEqual([health.gain, health.maxHp, health.hp], [1, 9, 0]);
  const lowered = levelHp({ level: 3, hp: 4, maxHp: 20, abilities: { con: 14 } }, classFor('wizard'), 10, 1);
  assert.deepEqual([lowered.previousAdjustment, lowered.maxHp, lowered.hp], [-6, 15, 1]);
});

test('manual creation, editing and advancement preserve ability boundary scores', () => {
  const state = newCampaign();
  const player = register(state, 'player', 'Boundary tester').session;
  const base = { ...build, ancestryId: 'human', backgroundId: 'custom',
    classLevels: [{ classId: 'wizard', level: 3 }], abilities: { ...scores, str: 0, dex: 0, int: 30 },
    abilityBonuses: { int: 2, cha: 1 }, abilityMethod: 'manual' };
  for (const badScore of [-1, 31, 1.5]) {
    assert.throws(() => createBuiltCharacter({ ...base, abilities: { ...base.abilities, str: badScore } }), /0 to 30/);
  }
  for (const abilityMethod of ['standard', 'point-buy', 'rolled']) {
    assert.throws(() => createBuiltCharacter({ ...base, abilityMethod }));
  }
  perform(state, player, { type: 'createCharacter', buildSheet: true, ...base });
  const actorId = player.characterId;
  const actor = state.actors.find(entry => entry.id === actorId);
  assert.equal(actor.abilities.str, 0);
  assert.equal(actor.abilities.dex, 0);
  assert.equal(actor.abilities.int, 30);
  assert.equal(initiativeRoll(actor).modifier, -5);
  assert.equal(actor.spellAttack, 12);
  assert.equal(actor.spellSaveDc, 20);
  for (const badScore of [-1, 31, 1.5]) {
    assert.throws(() => perform(state, player, { type: 'editCharacter', actorId, sheet: { abilities: { wis: badScore } } }), /0 to 30/);
  }
  perform(state, player, { type: 'editCharacter', actorId, sheet: { abilities: { con: 0, wis: 30 } } });
  perform(state, player, { type: 'levelUpCharacter', actorId, expectedRevision: state.revision, confirm: true,
    sheet: { classLevels: [{ classId: 'wizard', level: 4 }], abilities: { cha: 0 } } });
  const saved = JSON.parse(JSON.stringify(state));
  const rejoined = register(saved, 'player', 'Boundary tester').session;
  const next = viewFor(saved, rejoined).actors.find(entry => entry.id === actorId);
  assert.equal(next.level, 4);
  assert.deepEqual(next.abilities, { str: 0, dex: 0, con: 0, int: 30, wis: 30, cha: 0 });
});

test('sheet vitals use existing ownership, bounds and exhaustion effects', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Director').session;
  const player = register(state, 'player', 'Vitals owner').session;
  const other = register(state, 'player', 'Other player').session;
  perform(state, player, { ...build, type: 'createCharacter', buildSheet: true });
  perform(state, other, { ...build, name: 'Other character', type: 'createCharacter', buildSheet: true });
  const actorId = player.characterId;
  const actor = state.actors.find(entry => entry.id === actorId);
  const baseSpeed = actor.speed;
  const edit = (session, sheet) => perform(state, session, { type: 'editCharacter', actorId, sheet });
  assert.throws(() => edit(other, { hp: 1, exhaustion: 2 }), { status: 403 });
  assert.throws(() => edit(player, { hp: actor.maxHp + 1 }), /Current hit points/);
  assert.throws(() => edit(player, { exhaustion: 7 }), /exhaustion/);
  edit(player, { hp: 1, exhaustion: 2 });
  assert.equal(actor.hp, 1);
  assert.equal(actor.exhaustion, 2);
  assert.equal(actor.speed, baseSpeed - 10);
  edit(dm, { exhaustion: 0 });
  const saved = JSON.parse(JSON.stringify(state));
  const reconnect = register(saved, 'player', 'Vitals owner').session;
  const restored = viewFor(saved, reconnect).actors.find(entry => entry.id === actorId);
  assert.equal(restored.hp, 1);
  assert.equal(restored.exhaustion, 0);
  assert.equal(restored.speed, baseSpeed);
});
