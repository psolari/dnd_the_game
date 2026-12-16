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

const manoeuvres = (state, seat) => viewFor(state, seat).log.filter(entry => entry.animation?.kind === 'manoeuvre');

test('manoeuvre outcomes are published once after the pending save commits', () => {
  const { state, dm, one, two, act, get, decide, map } = table();
  const use = option => act(one, 'unarmedControl', { targetId: two.characterId, option, confirmNonHostile: true });
  use('grapple');
  assert.equal(manoeuvres(state, dm).length, 0);
  const pending = viewFor(state, dm).gameplayReview;
  act(dm, 'cancelGameplayRoll', { transactionId: pending.id, decisionId: pending.decisionId });
  assert.equal(manoeuvres(state, one).length, 0);

  get(two).saveBonuses.str = 100;
  use('grapple');
  decide(two, 'str');
  assert.equal(manoeuvres(state, one).at(-1).animation.outcome, 'resisted');
  assert.equal(get(two).grapple, undefined);

  get(two).saveBonuses.str = -100;
  act(dm, 'setTile', { mapId: map.id, x: 6, y: 4, tile: 'wall' });
  use('push');
  decide(two, 'str');
  const blocked = manoeuvres(state, two).at(-1).animation;
  assert.equal(blocked.outcome, 'blocked');
  assert.equal(blocked.destination, undefined);
  assert.equal(get(two).x, 5);

  act(dm, 'setTile', { mapId: map.id, x: 6, y: 4, tile: 'grass' });
  use('push');
  decide(two, 'str');
  const pushed = manoeuvres(state, one).at(-1);
  assert.equal(pushed.animation.outcome, 'pushed');
  assert.deepEqual(pushed.animation.to, { x: 5, y: 4 });
  assert.deepEqual(pushed.animation.destination, { x: 6, y: 4 });
  assert.equal(pushed.animation.moveId, get(two).lastMove.id);
  assert(Number.isFinite(pushed.animation.startedAt));
  assert.equal(manoeuvres(state, dm).filter(entry => entry.id === pushed.id).length, 1);

  act(one, 'move', { x: 5, y: 4 });
  use('prone');
  decide(two, 'str');
  assert.equal(manoeuvres(state, two).at(-1).animation.outcome, 'prone');
  act(two, 'stand');
  assert(!get(two).conditions.includes('prone'));
});

test('drag projects both routes and escape dice stay with the rolling account', () => {
  const { state, dm, one, two, act, get, decide, map } = table();
  act(one, 'unarmedControl', { targetId: two.characterId, option: 'grapple', confirmNonHostile: true });
  decide(two, 'str');
  assert.equal(manoeuvres(state, one).at(-1).animation.outcome, 'grappled');
  act(dm, 'setTile', { mapId: map.id, x: 5, y: 7, tile: 'wall' });
  act(one, 'move', { x: 4, y: 7 });
  assert.deepEqual(get(one).lastMove.path, [{ x: 4, y: 5 }, { x: 4, y: 6 }]);
  assert.deepEqual(get(two).lastMove.from, { x: 5, y: 4 });
  assert.deepEqual(get(two).lastMove.path, [{ x: 5, y: 5 }, { x: 5, y: 6 }]);
  assert.equal(manoeuvres(state, one).at(-1).animation.verb, 'drag');
  assert.throws(() => act(one, 'move', { x: 4, y: 7 }), /no open path for the grappled pair/);
  assert.equal(get(one).y, 6);
  assert.equal(get(two).y, 6);

  get(two).skillBonuses = { athletics: -100 };
  act(two, 'escapeGrapple', { skill: 'athletics' });
  const visible = manoeuvres(state, one).at(-1);
  assert.equal(visible.animation.outcome, 'held');
  assert.equal(visible.dice, undefined);
  assert.equal(manoeuvres(state, two).at(-1).dice.label, 'Escape grapple');
  assert.equal(manoeuvres(state, dm).at(-1).id, visible.id);
  assert(get(two).grapple);

  get(two).skillBonuses.athletics = 100;
  act(two, 'escapeGrapple', { skill: 'athletics' });
  assert.equal(manoeuvres(state, one).at(-1).animation.outcome, 'escaped');
  assert.equal(get(two).grapple, undefined);
  act(one, 'unarmedControl', { targetId: two.characterId, option: 'grapple', confirmNonHostile: true });
  decide(two, 'str');
  act(one, 'releaseGrapple');
  assert.equal(manoeuvres(state, two).at(-1).animation.outcome, 'released');
});

test('a manoeuvre never discloses hidden actors or actors in another scene', () => {
  const { state, dm, one, two, act, get, decide } = table();
  act(one, 'unarmedControl', { targetId: two.characterId, option: 'grapple', confirmNonHostile: true });
  decide(two, 'str');
  get(two).skillBonuses = { athletics: -100 };
  act(two, 'escapeGrapple', { skill: 'athletics' });
  const escape = manoeuvres(state, dm).at(-1);
  get(two).hidden = true;
  assert(!viewFor(state, one).log.some(entry => entry.id === escape.id));
  get(two).hidden = false;
  act(dm, 'createMap', { name: 'Other scene', width: 12, height: 12 });
  act(dm, 'sendCharacters', { mapId: state.maps.at(-1).id, actorIds: [one.characterId] });
  assert.equal(get(two).grapple, undefined);
  assert(!viewFor(state, one).log.some(entry => entry.id === escape.id));
});
