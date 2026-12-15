import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicateScene, recapHistory, pauseAllows } from '../src/dm-preparation.mjs';
import { generateNpc, npcNotes, makeRecap, createTurnTracker } from '../public/dm-preparation.mjs';
import { shuffledCards, tavernActions, tavernView, cleanTavernGames } from '../src/tavern-games.mjs';
import { abilityModifier } from '../src/rules.mjs';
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

function tavern({ npc = false, draw = min => min, canDrink = () => true } = {}){
  const one={id:'one',role:'player',characterId:'a'},two={id:'two',role:'player',characterId:'b'},dm={id:'dm',role:'dm'};
  const state={actors:[{id:'a',name:'A',kind:'player',hp:10,mapId:'m'},{id:'b',name:'B',kind:'player',hp:10,mapId:'m'}],playerAccounts:{one,two},tavernGames:[]};
  const validPair=(s,a,b)=>Boolean(a&&b&&a.mapId===b.mapId&&a.hp>0&&b.hp>0);
  if(npc){state.actors[1].kind='npc';delete state.playerAccounts.two;}
  const actions=tavernActions({requireGame,controlled:(s,u,id)=>{requireGame(u.characterId===id||u.role==='dm','Not owned',403);return s.actors.find(a=>a.id===id);},
    targetFor:(s,u,a,id)=>s.actors.find(a=>a.id===id),validPair,canDrink,rules:{abilityModifier,abilityCheck:()=>({total:12})},draw,makeId});
  const ids=new Set(['a','b']);
  const data=(g,extra={})=>({gameId:g.id,version:g.version,...extra});
  const invite=type=>{actions.inviteTavern(state,one,{actorId:'a',targetId:'b',gameType:type});return state.tavernGames.at(-1);};
  const accept=g=>actions.answerTavern(state,npc?dm:two,data(g,{actorId:'b',accept:true}));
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

test('dice and adjudicated contests change no character stats and cancel on separation',()=>{
  const {state,one,dm,actions,data,invite,accept,validPair}=tavern({npc:true});
  const original=structuredClone(state.actors);
  const dice=invite('dice');accept(dice);
  actions.playTavern(state,one,data(dice,{actorId:'a'}));actions.playTavern(state,dm,data(dice,{actorId:'b'}));
  assert.deepEqual(dice.rounds[0].values,[2,2]);assert.equal(dice.rounds[0].winner,null);
  actions.cancelTavern(state,one,data(dice));assert.equal(dice.status,'cancelled');
  const arm=invite('arm-wrestling');accept(arm);
  assert.throws(()=>actions.adjudicateTavern(state,one,data(arm,{method:'check'})),{status:403});
  actions.adjudicateTavern(state,dm,data(arm,{method:'check'}));assert.equal(arm.status,'complete');
  const drink=invite('drinking');accept(drink);
  assert.throws(()=>actions.adjudicateTavern(state,dm,data(drink,{method:'check'})),{status:400});
  actions.adjudicateTavern(state,dm,data(drink,{method:'declare',winner:'a'}));
  assert.equal(drink.winner,'a');assert.deepEqual(state.actors,original);
  const mixed=invite('drinking');accept(mixed);
  actions.playTavern(state,one,data(mixed,{actorId:'a'}));
  assert.equal(mixed.status,'active');
  actions.playTavern(state,dm,data(mixed,{actorId:'b'}));
  assert.deepEqual(mixed.rounds[0].values,[12,12]);
  assert.equal(mixed.status,'complete');
  const pending=invite('dice');state.actors[1].mapId='other';cleanTavernGames(state,validPair);
  assert.equal(pending.status,'cancelled');
});

test('player-led arm wrestling and drinking commit exactly once upon consent, including draws and rematches',()=>{
  const faces=[11,14,13,10,5,20];
  const {state,one,two,dm,actions,ids,data,invite,accept}=tavern({draw:(min,max)=>{
    assert.deepEqual([min,max],[1,21]);return faces.shift();
  }});
  state.actors[0].abilities={str:16,con:8};
  state.actors[1].abilities={str:10,con:14};
  const original=structuredClone(state.actors);
  const rejected=invite('arm-wrestling');
  actions.answerTavern(state,two,data(rejected,{actorId:'b',accept:false}));
  assert.equal(faces.length,6);
  const arm=invite('arm-wrestling');
  const request=data(arm,{actorId:'b',accept:true});
  assert.equal(tavernView(state,two,false,ids).at(-1).motion,undefined);
  assert.throws(()=>actions.answerTavern(state,dm,request),{status:403});
  accept(arm);
  assert.equal(arm.status,'complete');
  assert.equal(arm.winner,null);
  assert.deepEqual(arm.rounds[0].checks,[{die:11,modifier:3,total:14},{die:14,modifier:0,total:14}]);
  assert.throws(()=>actions.answerTavern(state,two,request),{status:409});
  assert.throws(()=>actions.adjudicateTavern(state,dm,data(arm,{method:'declare',winner:'a'})),{status:403});
  assert.throws(()=>actions.playTavern(state,one,data(arm,{actorId:'a'})),{status:409});
  const drink=invite('drinking');accept(drink);
  assert.deepEqual(drink.rounds[0].values,[12,12]);
  assert.equal(drink.rounds[0].ability,'con');
  const rematch=invite('drinking');
  assert.equal(rematch.status,'invited');
  assert.notEqual(rematch.id,drink.id);
  accept(rematch);
  const loaded=JSON.parse(JSON.stringify(state));
  assert.deepEqual(tavernView(loaded,two,false,ids).at(-1).rounds[0].checks,
    [{die:5,modifier:-1,total:4},{die:20,modifier:2,total:22}]);
  assert.equal(rematch.winner,'b');
  assert.deepEqual(state.actors,original);
});

test('old pending PvP contests are cancelled and drinking rechecks both participants at acceptance',()=>{
  const ale=new Set(['a','b']);
  const {state,two,actions,ids,data,invite,accept,validPair}=tavern({canDrink:(_state,actor)=>ale.has(actor.id)});
  const old=invite('arm-wrestling');
  delete old.playerLed;
  assert.equal(tavernView(state,two,false,ids).at(-1).cancelReason,'rules-updated');
  assert.throws(()=>accept(old),/old invitation expired/);
  cleanTavernGames(state,validPair);
  assert.equal(old.status,'cancelled');
  const drink=invite('drinking');
  ale.delete('a');
  assert.throws(()=>accept(drink),/Both participants need ale/);
  assert.equal(drink.status,'invited');
  actions.cancelTavern(state,two,data(drink));
  assert.equal(drink.status,'cancelled');
});

test('legacy dice totals and active card selections continue without exposing new or saved plays early',()=>{
  const {state,one,two,dm,actions,ids,data,invite,accept}=tavern();
  const dice=invite('dice');accept(dice);
  dice.plays.a=12;
  assert.equal(tavernView(state,dm,true,ids).at(-1).rounds.length,0);
  actions.playTavern(state,two,data(dice,{actorId:'b'}));
  assert.deepEqual(dice.rounds[0].values,[12,2]);
  assert.deepEqual(dice.rounds[0].dice,[null,[1,1]]);
  actions.cancelTavern(state,one,data(dice));
  const cards=invite('cards');accept(cards);
  actions.playTavern(state,one,data(cards,{actorId:'a',cardId:cards.hands.a[0].id}));
  const summary=tavernView(state,two,false,ids).at(-1);
  assert.deepEqual(summary.playedIds,['a']);
  assert.deepEqual(Object.keys(summary.hands),['b']);
  assert.deepEqual(summary.rounds,[]);
});
