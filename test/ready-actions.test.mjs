import test from 'node:test';
import assert from 'node:assert/strict';
import {readyView,clearReady,readyValid,cleanReady,consumeReady} from '../src/ready-actions.mjs';
const check=(ok,m)=>{if(!ok)throw Error(m);};
const fixture=()=>{const actor={id:'a',mapId:'m',hp:10,concentration:'Readied spell',concentrationId:'c'},other={id:'b',mapId:'m',hp:10};const r={id:'r',kind:'spell',trigger:'door opens',mapId:'m',concentrationId:'c',prepared:{slot:1}};return {actor,other,r,combat:{order:[{id:'a'},{id:'b'}],readyActions:{a:r}}};};
const canReact=(c,a)=>!c.reactionsUsed?.includes(a.id);
test('Ready projection is private and excludes prepared roll data',()=>{const {actor,other,combat}=fixture();assert.deepEqual(readyView(combat,[actor,other],'b',false,canReact),{});assert.equal(readyView(combat,[actor,other],'a',false,canReact).a.trigger,'door opens');assert.equal(readyView(combat,[actor,other],'a',false,canReact).a.prepared,undefined);});
test('reaction consumed once and held concentration cleared',()=>{const {actor,combat,r}=fixture();consumeReady(combat,actor,r,check,canReact);assert.deepEqual(combat.reactionsUsed,['a']);assert.equal(actor.concentration,undefined);assert.throws(()=>consumeReady(combat,actor,r,check,canReact));});
test('cleanup on lost concentration, scene change and incapacity preserves replacement concentration',()=>{const {actor,combat,r}=fixture();assert.equal(readyValid(combat,actor,r,()=>false),true);assert.equal(readyValid(combat,{...actor,mapId:'other'},r,()=>false),false);assert.equal(readyValid(combat,actor,r,()=>true),false);actor.concentration='Other';actor.concentrationId='new';cleanReady({actors:[actor],encounters:{m:combat}},()=>false);assert.equal(combat.readyActions.a,undefined);assert.equal(actor.concentration,'Other');});
