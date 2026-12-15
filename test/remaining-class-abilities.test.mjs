import assert from 'node:assert/strict';
import { test } from 'node:test';
import { featureResources, setFeatureRemaining, recoverClassFeatures, startRage, rageActive, rageDamage, extendRage, finishRageTurn, sneakAttackDice, bardicDie } from '../public/class-features.mjs';
import * as rules from '../src/rules.mjs';
import { newCampaign, register, perform, viewFor } from '../src/game.mjs';

test('Rage scales with Barbarian level, ends concentration, extends and expires', () => {
  const actor = { kind: 'player', classId: 'barbarian', level: 20, classLevels: [{classId:'barbarian',level:9},{classId:'fighter',level:11}], hp: 20, conditions: [], concentration:'Bless' };
  const rage = featureResources(actor).find(f=>f.id==='rage');
  assert.equal(rage.max,4);
  assert.equal(rageDamage(actor),3);
  startRage(actor);
  assert.equal(actor.concentration,undefined);
  assert(rageActive(actor));
  finishRageTurn(actor);
  assert.equal(actor.rage.remaining,1);
  extendRage(actor);
  finishRageTurn(actor);
  assert(rageActive(actor));
  finishRageTurn(actor);
  assert(!rageActive(actor));
  setFeatureRemaining(actor,rage,0);
  recoverClassFeatures(actor);
  assert.equal(featureResources(actor).find(f=>f.id==='rage').remaining,1);
  recoverClassFeatures(actor,true);
  assert.equal(featureResources(actor).find(f=>f.id==='rage').remaining,4);
});

test('Rage physical resistance does not stack; Strength advantage cancels disadvantage', () => {
  const actor={kind:'player',classId:'barbarian',level:1,hp:20,abilities:{str:16,dex:10},proficiency:2,conditions:[],resistances:['piercing']};
  startRage(actor);
  assert.equal(rules.applyDamageDefenses(actor,'piercing',9),4);
  assert.equal(rules.applyDamageDefenses(actor,'fire',9),9);
  assert.equal(rules.abilityCheck(actor,{ability:'str',save:true}).inspirationMode,1);
  assert.equal(rules.abilityCheck(actor,{ability:'str',advantage:'disadvantage'}).inspirationMode,0);
  assert.equal(rules.abilityCheck(actor,{ability:'dex'}).inspirationMode,0);
  assert.throws(()=>rules.prepareSpell(actor,actor,'shield'),/raging/);
  actor.conditions=['incapacitated'];
  assert(!rageActive(actor));
});

test('Sneak Attack scales by Rogue level and critical hits double its dice', () => {
  assert.equal(sneakAttackDice({classId:'rogue',level:1}),1);
  assert.equal(sneakAttackDice({classId:'rogue',level:20}),10);
  assert.equal(sneakAttackDice({classId:'fighter',level:8,classLevels:[{classId:'rogue',level:3},{classId:'fighter',level:5}]}),2);
  const actor={id:'a',name:'Rogue',kind:'player',classId:'rogue',level:3,hp:10,conditions:[]};
  const target={id:'b',name:'Target',ac:10,hp:20,conditions:[]};
  const profile={name:'Rapier',abilityId:'dex',ability:3,damage:[{type:'piercing',dice:'1d8+3'}]};
  const roll={total:25,modifier:5,natural:20,rolls:[20],inspirationMode:0,diceGroups:[{sides:20,faces:[20],kept:0}]};
  const result=rules.resolveAttack(actor,target,{profile,roll,sneakDice:2});
  assert(result.sneakUsed);
  assert.equal(result.diceGroups.find(g=>g.sides===6).faces.length,4);
  assert.equal(result.diceGroups.find(g=>g.sides===8).faces.length,2);
  const miss=rules.resolveAttack(actor,target,{profile,roll:{...roll,natural:1,total:6},sneakDice:2});
  assert(!miss.sneakUsed);
  assert.equal(miss.damage,0);
});

test('Bardic Inspiration grants use Charisma and Bard level for recovery and die scaling', () => {
  const actor={classId:'bard',level:5,abilities:{cha:16}};
  const resource=featureResources(actor).find(f=>f.id==='bardic-inspiration');
  assert.equal(resource.max,3);
  assert.equal(bardicDie(actor),8);
  setFeatureRemaining(actor,resource,0);
  recoverClassFeatures(actor);
  assert.equal(featureResources(actor)[0].remaining,3);
  assert.equal(bardicDie({classId:'bard',level:15}),12);
  const low={classId:'bard',level:1,abilities:{cha:8}};
  assert.equal(featureResources(low)[0].max,1);
  setFeatureRemaining(low,featureResources(low)[0],0);
  recoverClassFeatures(low);
  assert.equal(featureResources(low)[0].remaining,0);
});

test('public failed requested roll waits for Bardic decision; private DC stays private', () => {
  const state=newCampaign(), dm=register(state,'dm','Guide').session, player=register(state,'player','One').session;
  perform(state,player,{type:'createCharacter',name:'Recipient',classId:'fighter'});
  const actor=state.actors.find(a=>a.id===player.characterId);
  actor.heroicInspiration=false;
  actor.bardicInspiration={id:'grant',sides:6,turnsLeft:600};
  perform(state,dm,{type:'requestRoll',actorIds:[actor.id],kind:'ability',ability:'str',dc:40,privateDc:false});
  const request=state.rollRequests.at(-1);
  perform(state,player,{type:'answerRollRequest',requestId:request.id});
  assert.equal(request.status,'pending');
  const view=viewFor(state,player).rollRequests.find(r=>r.id===request.id);
  assert.equal(view.review.bardic,6);
  const decision={type:'decideRequestedRoll',requestId:request.id,reviewId:view.review.id,decision:'bardic'};
  assert.throws(()=>perform(state,dm,decision),{status:409});
  perform(state,player,decision);
  assert.equal(request.status,'resolved');
  assert.equal(actor.bardicInspiration,undefined);
  assert(request.result.bardicBonus>=1&&request.result.bardicBonus<=6);
  assert.throws(()=>perform(state,player,decision),{status:409});
  actor.bardicInspiration={id:'second',sides:6,turnsLeft:600};
  perform(state,dm,{type:'requestRoll',actorIds:[actor.id],kind:'ability',ability:'str',dc:40,privateDc:true});
  const privateRequest=state.rollRequests.at(-1);
  perform(state,player,{type:'answerRollRequest',requestId:privateRequest.id});
  assert.equal(privateRequest.status,'resolved');
  assert(actor.bardicInspiration);
  const privateView=viewFor(state,player).rollRequests.find(r=>r.id===privateRequest.id);
  assert.equal(privateView.dc,undefined);
  assert.equal(privateView.result.passed,undefined);
  assert.equal(privateView.review,undefined);
});
