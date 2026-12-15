import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canGrappleSize, grappleDC, dragExtra, applyGrapple, clearGrapple, cleanGrapples, pushPoint, dragPoint } from '../src/grappling.mjs';
import { newCampaign, register, perform, viewFor } from '../src/game.mjs';

test('size categories, DC and drag cost use 2024 limits',()=>{
  const a={size:'Medium',abilities:{str:16},proficiency:3};
  assert.equal(grappleDC(a),14);
  assert(canGrappleSize(a,{size:'Large'}));
  assert(!canGrappleSize(a,{size:'Huge'}));
  assert.equal(dragExtra(a,{size:'Small'}),5);
  assert.equal(dragExtra(a,{size:'Tiny'}),0);
  assert.equal(dragExtra({size:'Large'},{size:'Small'}),0);
  assert.deepEqual(pushPoint({x:2,y:2,size:'Large'},{x:4,y:2,size:'Medium'}),{x:5,y:2});
});

test('tracked grapples clean up independently of manual conditions',()=>{
  const a={id:'a',mapId:'m',hp:10,size:'Medium',x:1,y:1},b={id:'b',mapId:'m',hp:10,size:'Medium',x:2,y:1,conditions:['prone']};
  const c={id:'c',mapId:'m',hp:10,conditions:['grappled']};
  const state={actors:[a,b,c],maps:[{id:'m'}]};
  applyGrapple(b,a);
  assert.deepEqual(b.conditions,['prone','grappled']);
  cleanGrapples(state,{distance:()=>5,incapacitated:()=>false});
  assert(b.grapple);
  cleanGrapples(state,{distance:()=>10,incapacitated:()=>false});
  assert.equal(b.grapple,undefined);
  assert.deepEqual(b.conditions,['prone']);
  assert.deepEqual(c.conditions,['grappled']);
  assert.equal(clearGrapple(c),false);
});

function table(){
  const state=newCampaign(),dm=register(state,'dm','Guide').session;
  const one=register(state,'player','One').session,two=register(state,'player','Two').session;
  const act=(seat,type,data={})=>perform(state,seat,{type,...data});
  act(dm,'createMap',{name:'Arena',width:12,height:12});
  const map=state.maps.at(-1);
  act(dm,'activateMap',{mapId:map.id});
  act(one,'createCharacter',{name:'A',classId:'fighter'});
  act(two,'createCharacter',{name:'B',classId:'fighter'});
  act(dm,'updateActor',{actorId:one.characterId,x:4,y:4});
  act(dm,'updateActor',{actorId:two.characterId,x:5,y:4});
  const get=seat=>state.actors.find(a=>a.id===seat.characterId);
  get(one).abilities.str=20;get(one).proficiency=20;get(one).shieldId=null;
  get(one).heroicInspiration=false;get(two).heroicInspiration=false;
  get(two).saveBonuses={str:0,dex:0};
  const decide=(seat,decision)=>{const v=viewFor(state,seat).gameplayReview;return act(seat,'decideGameplayRoll',{transactionId:v.id,decisionId:v.decisionId,decision})};
  return {state,dm,one,two,act,map,get,decide};
}
test('defender owns persisted save choice, then grapple prevents movement and can be released',()=>{
  const {state,dm,one,two,act,get,decide}=table();
  act(one,'unarmedControl',{targetId:two.characterId,option:'grapple',confirmNonHostile:true});
  assert.equal(get(two).grapple,undefined);
  const prompt=viewFor(state,two).gameplayReview;
  assert(prompt.saveChoice);
  assert.deepEqual(viewFor(state,one).gameplayReview,{waiting:true});
  assert.throws(()=>act(one,'decideGameplayRoll',{transactionId:prompt.id,decisionId:prompt.decisionId,decision:'str'}),{status:403});
  assert.deepEqual(viewFor(JSON.parse(JSON.stringify(state)),two).gameplayReview,prompt);
  decide(two,'dex');
  assert.equal(get(two).grapple.sourceId,one.characterId);
  assert(get(two).conditions.includes('grappled'));
  assert.throws(()=>act(two,'move',{x:6,y:4}),{status:409});
  act(one,'move',{x:4,y:5});
  assert.equal(get(two).x,5);assert.equal(get(two).y,5);
  act(one,'releaseGrapple');
  assert(!get(two).conditions.includes('grappled'));
  assert.equal(get(two).grapple,undefined);
});
test('push and knock prone require failed saves and preserve footprints',()=>{
  const {one,two,act,get,decide}=table();
  act(one,'unarmedControl',{targetId:two.characterId,option:'push',confirmNonHostile:true});decide(two,'str');
  assert.equal(get(two).x,6);
  assert.throws(()=>act(one,'unarmedControl',{targetId:two.characterId,option:'prone',confirmNonHostile:true}),{status:409});
  act(one,'move',{x:5,y:4});
  act(one,'unarmedControl',{targetId:two.characterId,option:'prone',confirmNonHostile:true});decide(two,'dex');
  assert(get(two).conditions.includes('prone'));
});
test('combat grapple uses one attack and escape uses the action; DM can clear',()=>{
  const {state,dm,one,two,act,get,decide,map}=table();
  get(one).sheetOverrides={initiative:100};get(one).attacksPerAction=2;
  act(dm,'startCombat',{mapId:map.id,actorIds:[one.characterId,two.characterId]});
  act(one,'unarmedControl',{targetId:two.characterId,option:'grapple',confirmNonHostile:true});
  assert.equal(viewFor(state,dm).combat.action,true);
  decide(two,'str');
  assert.equal(viewFor(state,dm).combat.action,false);
  assert.equal(viewFor(state,dm).combat.attacksRemaining,1);
  act(one,'endTurn');
  get(two).skillBonuses={athletics:100};
  act(two,'escapeGrapple',{skill:'athletics'});
  assert.equal(viewFor(state,dm).combat.action,false);
  assert.equal(get(two).grapple,undefined);
  applyGrapple(get(two),get(one));
  act(dm,'clearGrapple',{actorId:two.characterId});
  assert.equal(get(two).grapple,undefined);
});
