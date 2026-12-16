import assert from 'node:assert/strict';
import test from 'node:test';
import { carryingLoad, makeCharacter, catalog } from '../src/rules.mjs';
import { applyCharacterSheet } from '../src/character-sheet.mjs';
import { parseCustomItem, formatCustomItem, customItemKey, customItemWeight, validItemWeight, itemWeight } from '../public/inventory-weight.mjs';

test('legacy custom inventory quantities remain readable and zero weight is a valid override', () => {
  assert.deepEqual(parseCustomItem('Moonstone'), {name:'Moonstone', quantity:1});
  assert.deepEqual(parseCustomItem('Moonstone x 3'), {name:'Moonstone', quantity:3});
  assert.deepEqual(parseCustomItem(formatCustomItem('Moonstone', 4)), {name:'Moonstone', quantity:4});
  assert.equal(customItemKey(' MoonStone '), 'moonstone');
  assert.equal(itemWeight({itemWeightOverrides:{dagger:0}}, 'dagger', 1), 0);
  assert.equal(customItemWeight({customItemWeights:{moonstone:0.5}}, 'MOONSTONE'), 0.5);
  assert.equal(validItemWeight(-1), false);
  assert.equal(validItemWeight(Infinity), false);
});

test('editable weights persist through sheet changes and affect carrying capacity', () => {
  const actor = makeCharacter({name:'Tester', classId:'fighter'});
  applyCharacterSheet(actor, {inventory:['dagger','dagger'], customItems:['Moonstone ×3'], itemWeightOverrides:{dagger:2.5}, customItemWeights:{moonstone:4}});
  assert.equal(carryingLoad(actor).weight,17);
  const saved = JSON.parse(JSON.stringify(actor));
  assert.equal(carryingLoad(saved).weight,17);
  applyCharacterSheet(saved,{customItems:['Moonstone ×2']});
  assert.equal(carryingLoad(saved).weight,13);
  applyCharacterSheet(saved,{itemWeightOverrides:{dagger:1000}});
  assert.equal(carryingLoad(saved).overloaded,true);
  applyCharacterSheet(saved,{itemWeightOverrides:{}, customItems:[]});
  assert.equal(carryingLoad(saved).weight,2*catalog.weapons.find(row=>row.id==='dagger').weight);
  assert.deepEqual(saved.customItemWeights,{});
});

test('invalid custom and catalog weight overrides are rejected by sheet validation', () => {
  const actor = () => makeCharacter({name:'Tester', classId:'fighter'});
  assert.throws(()=>applyCharacterSheet(actor(),{itemWeightOverrides:{dagger:-1}}),/valid item weights/);
  assert.throws(()=>applyCharacterSheet(actor(),{itemWeightOverrides:{unknown:1}}),/valid item weights/);
  assert.throws(()=>applyCharacterSheet(actor(),{customItems:['Moonstone ×2'],customItemWeights:{moonstone:'2'}}),/valid weights/);
  assert.throws(()=>applyCharacterSheet(actor(),{customItems:[],customItemWeights:{moonstone:2}}),/valid weights/);
});
