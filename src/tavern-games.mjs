import { randomInt, randomUUID } from 'node:crypto';

export const TAVERN_TYPES = ['dice','cards','arm-wrestling','drinking'];
const live = game => ['invited','active'].includes(game.status);
const participant = (game, actorId) => game.players.find(row => row.actorId === actorId);
const accountFor = (state, actorId) => Object.values(state.playerAccounts ?? {}).find(account => !account.removed && account.characterId === actorId);
const owns = (state, session, row) => row && (row.accountId ? session.role === 'player' && session.id === row.accountId && session.characterId === row.actorId && accountFor(state,row.actorId)?.id === row.accountId : session.role === 'dm');
const card = value => ({id:value,rank:value%13+2,suit:['Clubs','Diamonds','Hearts','Spades'][Math.floor(value/13)]});
export function shuffledCards(draw=randomInt){
  const deck=Array.from({length:52},(_,i)=>card(i));
  for(let i=deck.length-1;i>0;i--){const j=draw(0,i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  return deck;
}
function resultRound(game, values) {
  const [a,b]=values;
  const winner=a===b?null:game.players[a>b?0:1].actorId;
  game.rounds.push({round:game.round,values:[a,b],winner});
  if(winner) game.scores[winner]++;
  game.round++;
  game.plays={};
  if(game.round>3){game.status='complete';const [first,second]=game.players.map(row=>game.scores[row.actorId]);
    game.winner=first===second?null:game.players[first>second?0:1].actorId;}
}

export function tavernView(state, session, full, visibleIds) {
  if(session.previewActorId)return [];
  return (state.tavernGames??[]).filter(game=>full||(session.role==='player'&&game.players.some(row=>owns(state,session,row))
    &&game.players.every(row=>visibleIds.has(row.actorId)))).map(game=>{
    const mine=game.players.find(row=>owns(state,session,row));
    const hands=game.type==='cards'&&game.hands?Object.fromEntries(game.players.filter(row=>owns(state,session,row))
      .map(row=>[row.actorId,game.hands[row.actorId]])):undefined;
    return {id:game.id,mapId:game.mapId,type:game.type,status:game.status,round:game.round,
      players:game.players.map(({actorId,name,accepted,accountId})=>({actorId,name,accepted,npc:!accountId})),
      scores:game.scores,rounds:game.rounds,winner:game.winner??null,version:game.version,
      ...(mine?{myActorId:mine.actorId}:{}),hands,
      playedIds:Object.keys(game.plays??{}),
      ...(full?{director:true}:{})};
  });
}
export function cleanTavernGames(state,validPair) {
  for(const game of state.tavernGames??[]){
    if(!live(game))continue;
    const actors=game.players.map(row=>state.actors.find(actor=>actor.id===row.actorId));
    if(actors.some((actor,i)=>!actor||actor.hidden||actor.hp<=0||actor.mapId!==game.mapId
      ||(game.players[i].accountId&&accountFor(state,actor.id)?.id!==game.players[i].accountId))
      ||!validPair(state,...actors)){
      game.status='cancelled';delete game.hands;game.plays={};game.version++;
    }
  }
}
export function tavernActions({requireGame,controlled,targetFor,validPair,canDrink,rules,animate=()=>{},draw=randomInt,makeId=randomUUID}){
  const games=state=>state.tavernGames??=[];
  function find(state,data){const game=games(state).find(g=>g.id===data.gameId);
    requireGame(game,'That activity is unavailable.',404);return game;}
  function rowFor(state,session,game,data){
    const row=participant(game,data.actorId??session.characterId);
    requireGame(owns(state,session,row),'You cannot act for this participant.',403);return row;
  }
  function checkVersion(game,data){requireGame(data.version===game.version,'The activity changed. Review the latest state.',409);}
  function validate(state,game){const actors=game.players.map(row=>state.actors.find(a=>a.id===row.actorId));
    requireGame(actors.every(Boolean)&&validPair(state,...actors),'Participants must be seated at the same table, visible, and outside combat.',409);return actors;}
  function complete(game,winner){game.winner=winner;game.status='complete';delete game.hands;game.plays={};}
  return {
    inviteTavern(state,session,data){
      requireGame(TAVERN_TYPES.includes(data.gameType),'Choose a tavern activity.');
      const source=controlled(state,session,data.actorId),target=targetFor(state,session,source,data.targetId);
      requireGame(source.id!==target.id&&validPair(state,source,target),'Choose a visible participant seated at the same table.',409);
      requireGame(session.role==='player'||source.kind!=='player','Player characters must send their own invitations.',403);
      if(data.gameType==='drinking')requireGame(canDrink(state,source),'Have ale in your inventory or stand near an available tankard.',409);
      requireGame(!games(state).some(game=>live(game)&&game.players.some(row=>[source.id,target.id].includes(row.actorId))),'A participant is already in an activity.',409);
      const rows=[source,target].map((actor,i)=>({actorId:actor.id,name:actor.name,accountId:actor.kind==='player'?accountFor(state,actor.id)?.id:null,accepted:i===0}));
      requireGame(rows.every((row,i)=>[source,target][i].kind!=='player'||row.accountId),'A player participant is unavailable.',409);
      const game={id:makeId(),mapId:source.mapId,type:data.gameType,status:'invited',players:rows,round:1,
        scores:Object.fromEntries(rows.map(row=>[row.actorId,0])),rounds:[],plays:{},version:1};
      games(state).push(game);
      const completed=games(state).filter(g=>!live(g));
      if(completed.length>24){const expired=new Set(completed.slice(0,-24).map(g=>g.id));state.tavernGames=games(state).filter(g=>!expired.has(g.id));}
    },
    answerTavern(state,session,data){
      const game=find(state,data);const row=rowFor(state,session,game,data);
      checkVersion(game,data);requireGame(game.status==='invited'&&!row.accepted,'There is no invitation to answer.',409);
      requireGame(typeof data.accept==='boolean','Choose accept or decline.');
      if(!data.accept){game.status='cancelled';game.version++;return;}
      validate(state,game);
      if(game.type==='drinking')requireGame(canDrink(state,state.actors.find(a=>a.id===row.actorId)),'Have ale or stand near a tankard to join.',409);
      row.accepted=true;game.status='active';game.version++;
      if(game.type==='cards'){const deck=shuffledCards(draw);game.hands=Object.fromEntries(game.players.map((p,i)=>[p.actorId,deck.slice(i*3,i*3+3)]));}
    },
    playTavern(state,session,data){
      const game=find(state,data);const row=rowFor(state,session,game,data);checkVersion(game,data);
      requireGame(game.status==='active'&&TAVERN_TYPES.includes(game.type),'This activity does not accept that play.',409);
      validate(state,game);requireGame(!Object.hasOwn(game.plays,row.actorId),'You have already played this round.',409);
      if(game.type==='dice')game.plays[row.actorId]=draw(1,7)+draw(1,7);
      else if(['arm-wrestling','drinking'].includes(game.type)) {
        const actor=state.actors.find(a=>a.id===row.actorId);
        game.plays[row.actorId]=rules.abilityCheck(actor,{ability:game.type==='arm-wrestling'?'str':'con'}).total;
      } else{
        const hand=game.hands[row.actorId],index=hand.findIndex(c=>c.id===data.cardId);
        requireGame(index>=0,'Choose a card from your remaining hand.',409);
        game.plays[row.actorId]=hand.splice(index,1)[0];
      }
      if(game.players.every(p=>Object.hasOwn(game.plays,p.actorId))){
        const selected=game.players.map(p=>game.plays[p.actorId]);
        if(['arm-wrestling','drinking'].includes(game.type)) {
          const winner=selected[0]===selected[1]?null:game.players[selected[0]>selected[1]?0:1].actorId;
          game.rounds.push({round:1,values:selected,winner});
          if(winner)game.scores[winner]++;
          complete(game,winner);
        } else resultRound(game,game.type==='cards'?selected.map(c=>c.rank):selected);
        if(game.type==='cards')game.rounds.at(-1).cards=selected;
        if(game.status==='complete')delete game.hands;
        animate(state,game,game.rounds.at(-1)?.winner??null);
      }
      game.version++;
    },
    adjudicateTavern(state,session,data){
      requireGame(session.role==='dm','Only the DM adjudicates contests.',403);
      const game=find(state,data);checkVersion(game,data);
      requireGame(game.status==='active'&&['arm-wrestling','drinking'].includes(game.type),'Choose an active contest.',409);
      requireGame(game.players.some(row=>!row.accountId),'Player-versus-player contests resolve without DM adjudication.',403);
      const actors=validate(state,game);
      requireGame(['declare','check'].includes(data.method),'Choose a ruling or check.');
      if(data.method==='check'){
        requireGame(game.type==='arm-wrestling','Drinking contests are roleplay only.');
        const values=actors.map(actor=>rules.abilityCheck(actor,{ability:'str'}).total);
        game.rounds.push({round:1,values,winner:values[0]===values[1]?null:game.players[values[0]>values[1]?0:1].actorId});
        complete(game,game.rounds.at(-1).winner);
      }else{
        requireGame(data.winner===null||participant(game,data.winner),'Choose a participant or tie.');
        complete(game,data.winner);
      }
      game.version++;
    },
    cancelTavern(state,session,data){
      const game=find(state,data);
      requireGame(session.role==='dm'||game.players.some(row=>owns(state,session,row)),'That activity is unavailable.',403);
      checkVersion(game,data);requireGame(live(game),'This activity has ended.',409);
      game.status='cancelled';delete game.hands;game.plays={};game.version++;
    },
  };
}
