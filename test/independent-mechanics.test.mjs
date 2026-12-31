import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkpointAction,checkpointView,beforeCombatUndo,afterCombatUndo,restorable } from '../src/checkpoints.mjs';
import { addEffect,removeEffect,expireEffects,cleanEffects,validateHazard } from '../src/dm-effects.mjs';
import { configureLock,grantKey,keyMatches,trySpecialLock,lockView,renewLock } from '../src/special-locks.mjs';
import { triggerReady,executeTrigger,advanceTriggers,advanceSequence } from '../src/advanced-triggers.mjs';
import { configureTrigger } from '../src/scene-objects.mjs';
import { levelGain,levelHp } from '../public/level-up.mjs';
import { propType,propBlocks,propOccludes } from '../public/prop-catalog.mjs';
const requireGame=(ok,message,status=400)=>{if(!ok)throw Object.assign(new Error(message),{status});};
test('checkpoint and undo preserve credentials, reject conflicting state',()=>{
 const dm={role:'dm',id:'dm'},player={role:'player',id:'one',characterId:'pc'};
 const s={version:1,revision:2,sessions:{secret:{id:'dm'}},playerAccounts:{one:{...player,name:'One',inactiveCharacters:[]}},maps:[{id:'m'}],actors:[{id:'pc',mapId:'m',hp:10}],mapId:'m',encounters:{m:{order:[{id:'pc'}]}},log:[]};
 checkpointAction(s,dm,{type:'createCheckpoint',name:'Before'},requireGame);const id=s.checkpoints[0].id;
 assert.equal(s.checkpoints[0].snapshot.sessions,undefined);s.actors[0].hp=2;s.sessions.newToken={accountId:'one'};s.revision=7;
 checkpointAction(s,dm,{type:'restoreCheckpoint',checkpointId:id,confirm:true},requireGame);
 assert.equal(s.actors[0].hp,10);assert.equal(s.revision,7);assert(s.sessions.newToken);assert.equal(s.checkpointSafety.snapshot.actors[0].hp,2);
 assert.throws(()=>checkpointAction(s,player,{type:'createCheckpoint',name:'Bad'},requireGame),{status:403});
 s.playerAccounts.one.removed=true;assert.throws(()=>checkpointAction(s,dm,{type:'restoreCheckpoint',checkpointId:id,confirm:true},requireGame),{status:409});s.playerAccounts.one.removed=false;
 const before=beforeCombatUndo(s,player,{type:'attack'});s.actors[0].hp=8;afterCombatUndo(s,before);assert(checkpointView(s).undo.available);
 const undo=s.combatUndo.id;s.log.push({text:'Other change'});assert.throws(()=>checkpointAction(s,dm,{type:'undoCombatAction',checkpointId:undo,confirm:true},requireGame),{status:409});
 s.log=[];checkpointAction(s,dm,{type:'undoCombatAction',checkpointId:undo,confirm:true},requireGame);assert.equal(s.actors[0].hp,10);assert.equal(s.combatUndo,undefined);s.gameplayRollReview={};assert(!restorable(s));
});
test('conditions preserve manual state and expire by anchor or concentration',()=>{
 const a={id:'a',mapId:'m',hp:10,conditions:['poisoned'],concentration:'Bless'},b={id:'b',mapId:'m',hp:10,conditions:[]};
 const s={actors:[a,b],maps:[{id:'m'}],encounters:{m:{order:[{id:'a'},{id:'b'}]}}};const deps={requireGame,conditions:new Set(['poisoned','blinded','grappled']),encounterAt:(s,id)=>s.encounters[id]};
 const add=(targetId,condition,duration,count,more={})=>addEffect(s,{targetId,condition,duration,count,...more},deps);
 add('a','poisoned','turn',1);expireEffects(s,{mapId:'m',actorId:'a'});assert(a.conditions.includes('poisoned'));
 const row=add('b','blinded','turn',2,{sourceId:'a',anchor:'source',concentration:true});expireEffects(s,{mapId:'m',actorId:'b'});assert.equal(row.remaining,2);expireEffects(s,{mapId:'m',actorId:'a'});assert.equal(row.remaining,1);
 delete a.concentration;cleanEffects(s,deps.encounterAt);assert(!b.conditions.includes('blinded'));
 add('b','blinded','round',1);const manual=add('b','blinded','manual',0);expireEffects(s,{mapId:'m',rounds:1});assert(b.conditions.includes('blinded'));removeEffect(s,manual.id);assert(!b.conditions.includes('blinded'));assert.throws(()=>add('b','grappled','manual',0),{status:400});
});
test('hazard validation',()=>{
 assert.equal(validateHazard({name:'Fall',dice:'2d6',damageType:'bludgeoning',save:{ability:'dex',dc:12,success:'half'}},requireGame).save.dc,12);
 assert.throws(()=>validateHazard({name:'Bad',dice:'100d1000',damageType:'fire'},requireGame),{status:400});
});
test('lock identity and private combination',()=>{
 const a={type:'wood-door',open:true},b={type:'wood-door'},owner={keys:[]},key={mode:'key',label:'Vault key',pickAllowed:false};
 configureLock(a,key,requireGame);configureLock(b,key,requireGame);grantKey(owner,a,requireGame);assert(keyMatches(owner,a));assert(!keyMatches(owner,b));assert(!grantKey(owner,a,requireGame));assert(trySpecialLock(owner,a,'use-key',null,requireGame));
 renewLock(a);assert(!keyMatches(owner,a));configureLock(a,{mode:'combination',code:'AbC',pickAllowed:false},requireGame);
 assert(!JSON.stringify(lockView(a,owner)).includes('AbC'));assert(!trySpecialLock(owner,a,'combination','abc',requireGame));assert(trySpecialLock(owner,a,'combination','AbC',requireGame));
});
test('ordered delays and sequence reset',()=>{
 const m={id:'m',objects:[{id:'src',type:'lever'},{id:'gate',type:'wood-door',open:false},{id:'light',type:'torch',lit:false}]},src=m.objects[0],s={maps:[m]};
 src.trigger=configureTrigger(m,src,{event:'use',reset:'manual',condition:{targetId:'gate',field:'open',value:false},effects:[{targetId:'gate',action:'open'},{targetId:'light',action:'ignite',delay:2},{targetId:'gate',action:'close',delay:1}]},[]);
 const apply=(s,m,e)=>{const o=m.objects.find(o=>o.id===e.targetId);if(!o)return false;if(e.action==='ignite')o.lit=true;else o.open=e.action==='open';return true;};
 assert(triggerReady(s,m,src,'use'));assert(executeTrigger(s,m,src,src.trigger,apply));assert(m.objects[1].open);assert(!triggerReady(s,m,src,'use'));advanceTriggers(s,m,apply);assert(!m.objects[2].lit);advanceTriggers(s,m,apply);assert(m.objects[2].lit);assert(m.objects[1].open);advanceTriggers(s,m,apply);assert(!m.objects[1].open);assert.equal(s.triggerQueue.length,0);
 assert.throws(()=>configureTrigger(m,src,{event:'use',reset:'auto',effects:[{targetId:'src',action:'hide'}]},[]));assert.throws(()=>configureTrigger(m,src,{event:'use',reset:'auto',effects:[{targetId:'gate',action:'open',delay:21}]},[]));
 const puzzle={order:['a','b','c'],progress:0};assert.equal(advanceSequence(puzzle,'a'),'progress');assert.equal(advanceSequence(puzzle,'c'),'failure');assert.equal(puzzle.progress,0);for(const id of ['a','b'])assert.equal(advanceSequence(puzzle,id),'progress');assert.equal(advanceSequence(puzzle,'c'),'success');
});
test('level up and geometry',()=>{
 const a={level:4,classId:'fighter',classLevels:[{classId:'fighter',level:4,subclassName:'Champion'}],abilities:{con:14},hp:25,maxHp:30};
 assert.equal(levelGain(a,[{classId:'fighter',level:5,subclassName:'Champion'}]),'fighter');assert.equal(levelGain(a,[...a.classLevels,{classId:'rogue',level:1,subclassName:''}]),'rogue');assert.equal(levelGain(a,[{classId:'fighter',level:6,subclassName:'Champion'}]),null);assert.equal(levelGain(a,[{classId:'fighter',level:5,subclassName:'Other'}]),null);const { maxHp, hp } = levelHp(a, { hitDie: 10 }); assert.deepEqual({ maxHp, hp }, { maxHp: 38, hp: 33 });assert.equal(propType('magical-mirror').interaction,'read');assert(!propBlocks({type:'stone-door',open:true}));assert(!propOccludes({type:'stone-door',open:true}));
});
