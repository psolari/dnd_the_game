import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleReactionResource,refundInterruptedSpell,rebukeDice,rebukeRaw} from '../src/additional-reactions.mjs';
const yes=()=>true,no=()=>false;
const fixture=()=>({combat:{activeId:'a',spellSlotSpent:false},actor:{id:'a',mapId:'one',hp:10,slots:{3:0}},source:{id:'s',mapId:'one',hp:10}});
test('reactions require same scene, budget, spell, and correct trigger',()=>{
 const {combat,actor,source}=fixture();
 assert.ok(eligibleReactionResource(combat,actor,source,'counterspell',yes,yes));
 assert.ok(!eligibleReactionResource(combat,actor,{...source,mapId:'two'},'counterspell',yes,yes));
 assert.ok(!eligibleReactionResource({...combat,spellSlotSpent:true},actor,source,'counterspell',yes,yes));
 assert.ok(!eligibleReactionResource(combat,actor,source,'counterspell',no,yes));
 assert.ok(!eligibleReactionResource(combat,actor,source,'counterspell',yes,no));
 assert.ok(!eligibleReactionResource(combat,actor,actor,'counterspell',yes,yes));
 assert.ok(eligibleReactionResource(combat,actor,actor,'feather-fall',yes,yes));
 assert.ok(!eligibleReactionResource(combat,actor,{...source,hp:0},'hellish-rebuke',yes,yes));
});
test('counterspell refunds exact normal or pact slot, not cantrip',()=>{
 const {actor}=fixture();refundInterruptedSpell(actor,{slot:3});assert.equal(actor.slots[3],1);
 const pact={pactMagic:{current:0}};refundInterruptedSpell(pact,{slot:3,pact:true});assert.equal(pact.pactMagic.current,1);
 refundInterruptedSpell(actor,{slot:0});assert.equal(actor.slots[0],undefined);
});
test('rebuke damage scales and successful saves round down',()=>{
 assert.equal(rebukeDice(1),'2d10');assert.equal(rebukeDice(3),'4d10');
 assert.equal(rebukeRaw(11,true),5);assert.equal(rebukeRaw(11,false),11);
});
