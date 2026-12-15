import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicateScene, recapHistory, pauseAllows } from '../src/dm-preparation.mjs';
import { generateNpc, npcNotes, makeRecap, createTurnTracker } from '../public/dm-preparation.mjs';
import { shuffledCards, tavernActions, tavernView, cleanTavernGames } from '../src/tavern-games.mjs';
import { newCampaign, register, perform, viewFor } from '../src/game.mjs';

const requireGame = (ok, message, status=400) => { if (!ok) throw Object.assign(new Error(message), {status}); };
const makeId = (()=>{let id=0;return ()=> 'test-'+ ++id;})();

test('duplicate floor group remaps internal links, clears external references and leaves original unchanged',()=>{
  const ground={id:'a',name:'House',storey:{rootId:'a',level:0},tiles:[['grass']],objects:[
    {id:'door'},{id:'lever',linkId:'door',trigger:{effects:[{targetId:'door',action:'open'},{targetId:'missing',action:'hide'}]}},
    {id:'stairs',targetMapId:'b',targetStairId:'upper'},{id:'exit',targetMapId:'x',targetPoint:{x:1,y:2}}],
    soundscape:{layers:[{id:'track'}],emitters:[{id:'e',target:{objectId:'door'},startedAt:100}]}};
  const upper={id:'b',name:'Upper',storey:{rootId:'a',level:1},objects:[{id:'upper',targetMapId:'a',targetStairId:'stairs'}]};
  const state={maps:[ground,upper,{id:'x'}],actors:[{id:'pc',mapId:'a'}],mapId:'a'};
  const original=structuredClone(ground);
  const result=duplicateScene(state,'b','Copy',requireGame,makeId);
  const [a,b]=state.maps.slice(-2);
  assert.equal(result.id,b.id);assert.equal(result.count,2);
  assert.equal(b.storey.rootId,a.id);
  assert.equal(a.objects[1].linkId,a.objects[0].id);
  assert.deepEqual(a.objects[1].trigger.effects,[{targetId:a.objects[0].id,action:'open'}]);
  assert.equal(a.objects[2].targetMapId,b.id);assert.equal(a.objects[2].targetStairId,b.objects[0].id);
  assert.equal(b.objects[0].targetStairId,a.objects[2].id);
  assert.equal(a.objects[3].targetMapId,undefined);
  assert.equal(a.soundscape.emitters[0].target.objectId,a.objects[0].id);
  assert.equal(a.soundscape.emitters[0].startedAt,null);
  assert.deepEqual(a.soundscape.layers,[]);
  assert.deepEqual(ground,original);assert.equal(state.actors.length,1);assert.equal(state.mapId,'a');
  state.maps.push({id:'route',travel:{}});
  assert.throws(()=>duplicateScene(state,'route','Copy',requireGame,makeId),{status:409});
});

test('recap history excludes every private/audience-limited event, and draft excludes unshared notes',()=>{
  const state={log:[{id:'1',text:'Known',kind:'chat'},{id:'2',text:'DM secret',kind:'dice',dmOnly:true},
    {id:'3',text:'Private',kind:'dice',privateTo:'one'},{id:'4',text:'Restricted',kind:'combat',audience:['pc']},
    {id:'5',text:'Private roll',kind:'dice',playerPrivateRoll:true},{id:'6',text:'Area',kind:'magic',areaResults:[]}]};
  const history=recapHistory(state);
  assert.deepEqual(history.map(e=>e.id),['1']);
  const draft=makeRecap(history,[{shared:true,title:'Shared',body:'Public clue'},{shared:false,title:'Secret note',body:'Hidden clue'}]);
  assert(draft.includes('Known'));assert(draft.includes('Public clue'));assert(!draft.includes('Hidden clue'));assert(!draft.includes('DM secret'));
});

test('NPC suggestions are editable original data; turn notices deduplicate and reset per scene',()=>{
  const npc=generateNpc(()=>0);assert.equal(npc.name,'Alden Ashbrook');assert(npcNotes(npc).includes('Occupation: Innkeeper'));
  npc.occupation='Sailor';assert(npcNotes(npc).includes('Occupation: Sailor'));
  const track=createTurnTracker();const v={role:'player',mapId:'a',characterId:'pc',combat:{activeId:'npc',turnId:'1',order:[{id:'npc'},{id:'pc'}]}};
  assert.equal(track.update(v).status,'next');assert.equal(track.update(v).notify,null);
  const next={...v,combat:{...v.combat,activeId:'pc',turnId:'2'}};
  assert.equal(track.update(next).notify,'now');assert.equal(track.update(next).notify,null);
  assert.equal(track.update({...next,mapId:'b'}).notify,null);track.reset();assert.equal(track.update(next).notify,null);
});

test('campaign pause is server-enforced and persisted, DM can resume and player chat remains available',()=>{
  const state=newCampaign(),dm=register(state,'dm','Guide').session,player=register(state,'player','One').session;
  assert(pauseAllows(player,true,'chat'));assert(!pauseAllows(player,true,'move'));
  assert.throws(()=>perform(state,player,{type:'setGamePause',paused:true}),{status:403});
  perform(state,dm,{type:'setGamePause',paused:true});
  assert.equal(viewFor(state,player).gamePaused,true);
  assert.throws(()=>perform(state,player,{type:'roll',notation:'1d20'}),{status:409});
  perform(state,player,{type:'chat',text:'Ready'});
  assert.equal(viewFor(JSON.parse(JSON.stringify(state)),player).gamePaused,true);
  perform(state,dm,{type:'setGamePause',paused:false});
  assert.equal(viewFor(state,player).gamePaused,false);
  perform(state,player,{type:'roll',notation:'1d20'});
});

function tavern(){
  const one={id:'one',role:'player',characterId:'a'},two={id:'two',role:'player',characterId:'b'},dm={id:'dm',role:'dm'};
  const state={actors:[{id:'a',name:'A',kind:'player',hp:10,mapId:'m'},{id:'b',name:'B',kind:'player',hp:10,mapId:'m'}],playerAccounts:{one,two},tavernGames:[]};
  const validPair=(s,a,b)=>Boolean(a&&b&&a.mapId===b.mapId&&a.hp>0&&b.hp>0);
  const actions=tavernActions({requireGame,controlled:(s,u,id)=>{requireGame(u.characterId===id||u.role==='dm','Not owned',403);return s.actors.find(a=>a.id===id);},
    targetFor:(s,u,a,id)=>s.actors.find(a=>a.id===id),validPair,canDrink:()=>true,rules:{abilityCheck:(actor,{ability})=>({total:ability==='str'?(actor.id==='a'?15:12):ability==='con'?(actor.id==='a'?10:16):0})},draw:(a,b)=>a,makeId});
  const ids=new Set(['a','b']);
  const data=(g,extra={})=>({gameId:g.id,version:g.version,...extra});
  const invite=type=>{actions.inviteTavern(state,one,{actorId:'a',targetId:'b',gameType:type});return state.tavernGames.at(-1);};
  const accept=g=>actions.answerTavern(state,two,data(g,{actorId:'b',accept:true}));
  return {state,one,two,dm,actions,ids,data,invite,accept,validPair};
}

test('card play requires consent and never projects the other player hand; reveal occurs once per round',()=>{
  const {state,one,two,dm,actions,ids,data,invite,accept}=tavern();
  const g=invite('cards');
  assert.equal(g.hands,undefined);
  assert.throws(()=>actions.answerTavern(state,one,data(g,{actorId:'b',accept:true})),{status:403});
  assert.throws(()=>actions.playTavern(state,one,data(g,{actorId:'a'})),{status:409});
  accept(g);
  assert.equal(new Set(shuffledCards((a,b)=>a).map(c=>c.id)).size,52);
  assert.equal(new Set([...g.hands.a,...g.hands.b].map(c=>c.id)).size,6);
  assert.equal(tavernView(state,one,false,ids)[0].hands.b,undefined);
  assert.deepEqual(tavernView(state,dm,true,ids)[0].hands,{});
  assert.deepEqual(tavernView(state,one,false,new Set(['a'])),[]);
  assert.deepEqual(tavernView(state,{role:'dm',previewActorId:'a'},false,ids),[]);
  const card=g.hands.a[0],first=data(g,{actorId:'a',cardId:card.id});
  actions.playTavern(state,one,first);assert.equal(g.rounds.length,0);
  assert.throws(()=>actions.playTavern(state,one,first),{status:409});
  assert.throws(()=>actions.playTavern(state,two,data(g,{actorId:'b',cardId:card.id})),{status:409});
  actions.playTavern(state,two,data(g,{actorId:'b',cardId:g.hands.b[0].id}));
  assert.equal(g.rounds[0].cards.length,2);
  for(let i=0;i<2;i++){
    actions.playTavern(state,one,data(g,{actorId:'a',cardId:g.hands.a[0].id}));
    actions.playTavern(state,two,data(g,{actorId:'b',cardId:g.hands.b[0].id}));
  }
  assert.equal(g.status,'complete');assert.equal(g.hands,undefined);
});

test('dice and player-resolved contests change no character stats and cancel on separation',()=>{
  const {state,one,two,dm,actions,data,invite,accept,validPair}=tavern();
  const original=structuredClone(state.actors);
  const dice=invite('dice');accept(dice);
  actions.playTavern(state,one,data(dice,{actorId:'a'}));actions.playTavern(state,two,data(dice,{actorId:'b'}));
  assert.deepEqual(dice.rounds[0].values,[2,2]);assert.equal(dice.rounds[0].winner,null);
  actions.cancelTavern(state,one,data(dice));assert.equal(dice.status,'cancelled');

  const arm=invite('arm-wrestling');
  assert.throws(()=>actions.playTavern(state,one,data(arm,{actorId:'a'})),{status:409});
  accept(arm);
  assert.throws(()=>actions.adjudicateTavern(state,one,data(arm,{method:'check'})),{status:403});
  assert.throws(()=>actions.adjudicateTavern(state,dm,data(arm,{method:'check'})),{status:403});
  assert.throws(()=>actions.adjudicateTavern(state,dm,data(arm,{method:'declare',winner:'b'})),{status:403});
  assert.throws(()=>actions.playTavern(state,one,data(arm,{actorId:'b'})),{status:403});
  const first=data(arm,{actorId:'a'});
  actions.playTavern(state,one,first);
  assert.equal(arm.status,'active');assert.equal(arm.rounds.length,0);
  assert.throws(()=>actions.playTavern(state,one,first),{status:409});
  assert.throws(()=>actions.playTavern(state,one,data(arm,{actorId:'a'})),{status:409});
  actions.playTavern(state,two,data(arm,{actorId:'b'}));
  assert.equal(arm.status,'complete');assert.equal(arm.winner,'a');
  assert.deepEqual(arm.rounds[0].values,[15,12]);assert.deepEqual(arm.scores,{a:1,b:0});

  const drink=invite('drinking');accept(drink);
  assert.throws(()=>actions.adjudicateTavern(state,dm,data(drink,{method:'check'})),{status:403});
  assert.throws(()=>actions.adjudicateTavern(state,dm,data(drink,{method:'declare',winner:'a'})),{status:403});
  actions.playTavern(state,two,data(drink,{actorId:'b'}));
  assert.equal(drink.status,'active');assert.equal(drink.rounds.length,0);
  actions.playTavern(state,one,data(drink,{actorId:'a'}));
  assert.equal(drink.status,'complete');assert.equal(drink.winner,'b');
  assert.deepEqual(drink.rounds[0].values,[10,16]);assert.deepEqual(drink.scores,{a:0,b:1});
  assert.deepEqual(state.actors,original);
  const pending=invite('dice');state.actors[1].mapId='other';cleanTavernGames(state,validPair);
  assert.equal(pending.status,'cancelled');
});
