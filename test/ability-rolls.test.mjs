import test from 'node:test';
import assert from 'node:assert/strict';
import { abilityIds, scoreRoll, randomD6, rollAbilityScores, assignedAbilityScores, completeAbilityAssignment } from '../public/ability-rolls.mjs';

test('4d6 discards exactly one lowest die, including ties, and preserves face order',()=>{
  assert.deepEqual(scoreRoll([6,1,4,5]),{dice:[6,1,4,5],dropped:1,total:15});
  assert.deepEqual(scoreRoll([2,5,2,6]),{dice:[2,5,2,6],dropped:0,total:13});
  assert.equal(scoreRoll([1,1,1,1]).total,3);
  assert.equal(scoreRoll([6,6,6,6]).total,18);
  assert.throws(()=>scoreRoll([0,2,3,4]));
});
test('roll pool generates six independent groups of four dice',()=>{
  let calls=0;const rolls=rollAbilityScores(()=>++calls%6+1);
  assert.equal(calls,24);
  assert.equal(rolls.length,6);
  assert.ok(rolls.every(r=>r.dice.length===4&&r.total>=3&&r.total<=18));
});
test('assignments use each roll once even when totals are identical',()=>{
  const rolls=rollAbilityScores(()=>4);
  const all=Object.fromEntries(abilityIds.map((id,i)=>[id,i]));
  assert.equal(completeAbilityAssignment(rolls,all),true);
  assert.equal(completeAbilityAssignment(rolls,{...all,cha:0}),false);
  assert.equal(completeAbilityAssignment(rolls,{...all,cha:undefined}),false);
  assert.deepEqual(assignedAbilityScores(rolls,all),Object.fromEntries(abilityIds.map(id=>[id,12])));
  assert.equal(assignedAbilityScores(rolls,{}).str,null);
});
test('random die rejects modulo-biased samples',()=>{
  const values=[4294967295,5];
  assert.equal(randomD6({getRandomValues:a=>{a[0]=values.shift();return a}}),6);
  assert.equal(values.length,0);
});
