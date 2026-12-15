import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetForLevel, estimateEncounter, enemySnapshot } from '../public/encounter-calculator.mjs';

test('2024 budgets match published SRD examples and all twenty levels', () => {
  const expected = [[50,75,100],[100,150,200],[150,225,400],[250,375,500],[500,750,1100],
    [600,1000,1400],[750,1300,1700],[1000,1700,2100],[1300,2000,2600],[1600,2300,3100],
    [1900,2900,4100],[2200,3700,4700],[2600,4200,5400],[2900,4900,6200],[3300,5400,7800],
    [3800,6100,9800],[4500,7200,11700],[5000,8700,14200],[5500,10700,17200],[6400,13200,22000]];
  expected.forEach((values, i) => assert.deepEqual(Object.values(budgetForLevel(i + 1)), values));
  assert.equal(estimateEncounter({ party: [{ level: 1, count: 4 }] }).budgets.low, 200);
  assert.equal(estimateEncounter({ party: [{ level: 3, count: 5 }] }).budgets.moderate, 1125);
  assert.equal(estimateEncounter({ party: [{ level: 15, count: 6 }] }).budgets.high, 46800);
});
test('mixed party sums individual budgets and uses budget ceilings, not old multipliers', () => {
  const party = [{ level: 1, count: 2 }, { level: 3, count: 1 }];
  const result = estimateEncounter({ party, enemies: [{ xp: 50, count: 5, challenge: 0.25 }], target: 'moderate' });
  assert.deepEqual(result.budgets, { low: 250, moderate: 375, high: 600 });
  assert.equal(result.rawXP, 250);
  assert.equal(result.difficulty, 'low');
  assert.equal(result.remaining, 125);
  for (const [xp, band] of [[250,'low'],[251,'moderate'],[375,'moderate'],[376,'high'],[600,'high'],[601,'over-high']]) {
    assert.equal(estimateEncounter({ party, enemies: [{ xp, count: 1 }] }).difficulty, band);
  }
});
test('manual adjustment changes estimate but not raw XP, and zero XP is valid', () => {
  const result = estimateEncounter({ party: [{ level: 1, count: 4 }],
    enemies: [{ xp: 50, count: 4, challenge: 0.25 }, { xp: 0, count: 5, challenge: 0 }],
    adjustment: 201, target: 'high' });
  assert.equal(result.rawXP, 200);
  assert.equal(result.adjustedXP, 401);
  assert.equal(result.remaining, -1);
  assert.equal(result.difficulty, 'over-high');
  assert(result.warnings.some(w => w.includes('two enemies')));
  assert(result.warnings.some(w => w.includes('Zero-XP')));
  assert(result.warnings.some(w => w.includes('Manual')));
  assert.equal(estimateEncounter({ party: [{ level: 1, count: 1 }], enemies: [{ xp: 100, count: 1, challenge: 2 }], adjustment: -50 }).difficulty, 'low');
});
test('placed creature overrides and explicit zero XP take precedence over template', () => {
  const template = { xp: 450, challenge: 2 };
  assert.deepEqual(enemySnapshot({ name: 'Custom ogre', xpReward: 0, xp: 450, challenge: 1 }, template),
    { name: 'Custom ogre', xp: 0, challenge: 1, count: 1 });
  assert.equal(enemySnapshot({ name: 'Ogre' }, template).xp, 450);
  assert.equal(enemySnapshot({ name: 'Unknown' }).xp, null);
  assert.equal(enemySnapshot({ name: 'Invalid', xp: -1 }, template).xp, null);
});
test('empty plans and invalid numbers never imply a meaningful difficulty', () => {
  assert.equal(estimateEncounter().difficulty, 'no-party');
  assert.equal(estimateEncounter({ party: [{ level: 1, count: 1 }] }).difficulty, 'no-enemies');
  for (const level of [0, 21, 1.5, NaN]) assert.throws(() => budgetForLevel(level), RangeError);
  for (const xp of [null, NaN, -1, 1.5, 1000001]) assert.throws(() => estimateEncounter({ enemies: [{ xp, count: 1 }] }), RangeError);
  for (const count of [0, -1, 1.1, 1001]) assert.throws(() => estimateEncounter({ enemies: [{ xp: 10, count }] }), RangeError);
  assert.throws(() => estimateEncounter({ party: [{ level: 1, count: 129 }] }), RangeError);
  assert.throws(() => estimateEncounter({ adjustment: -1 }), RangeError);
  assert.throws(() => estimateEncounter({ target: 'deadly' }), RangeError);
});
