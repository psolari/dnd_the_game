import test from 'node:test';
import assert from 'node:assert/strict';
import {newCampaign} from '../src/game.mjs';
import {TILE_TYPES} from '../src/maps.mjs';
import {portableState,validatePortableState} from '../src/portable-campaign.mjs';
const check=(ok,m)=>{if(!ok)throw Error(m);};
test('starter campaign export omits credentials and snapshots',()=>{const state=newCampaign();state.sessions={secret:{role:'dm'}};state.checkpointSafety={snapshot:{}};const exported=portableState(state);assert.equal(exported.sessions,undefined);assert.equal(exported.revision,undefined);assert.equal(exported.checkpointSafety,undefined);assert.equal(validatePortableState(exported,TILE_TYPES,check),exported);});
test('reject invalid maps, active encounters/travel and private fields',()=>{const s=portableState(newCampaign());for(const bad of [{...s,sessions:{}},{...s,mapId:'missing'},{...s,encounters:{[s.mapId]:{order:[]}}},{...s,maps:s.maps.map(m=>({...m,travel:{startedAt:1}}))},{...s,maps:s.maps.map(m=>({...m,width:999}))}])assert.throws(()=>validatePortableState(bad,TILE_TYPES,check));});
test('reject unsafe keys and invalid music metadata',()=>{const s=portableState(newCampaign());assert.throws(()=>validatePortableState({...s,log:[JSON.parse('{"__proto__":{}}')]},TILE_TYPES,check));assert.throws(()=>validatePortableState({...s,musicLibrary:[{id:'../../bad',extension:'.mp3',name:'bad'}]},TILE_TYPES,check));});
