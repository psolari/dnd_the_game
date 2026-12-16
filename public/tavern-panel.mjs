import { propDistance } from './object-panel.mjs';
import { TAVERN_LABELS, tavernRules, CONTEST_ABILITIES } from './tavern-rules.mjs';
const label=type=>TAVERN_LABELS[type]??type;
const rank=n=>({11:'Jack',12:'Queen',13:'King',14:'Ace'})[n]??String(n);
export function createTavernPanel(root,{run,confirmAction}){
  root.innerHTML='<details data-tavern-details><summary>Tavern activities</summary><div data-tavern-body class="class-feature-list"></div></details>';
  const details=root.querySelector('details'),body=root.querySelector('[data-tavern-body]');
  const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n;};
  let latest=[],sig=null,targetId='',type='dice',busy=false,role=null,epoch=0;
  let invitations=new Set(), canOffer=false, offerOpen=false;
  function update(view,map,selected,combat){
    latest=[view,map,selected,combat];
    const nextRole=view?.previewActorId?null:view?.role;
    const dm=nextRole==='dm';
    if(nextRole!==role){role=nextRole;epoch++;busy=false;targetId='';type='dice';details.open=false;sig=null;invitations=new Set();offerOpen=false;}
    const actor=nextRole?(view.actors??[]).find(a=>a.id===(dm?selected?.id:view.characterId)&&a.mapId===map?.id):null;
    const games=nextRole?(view.tavernGames??[]).filter(game=>dm?game.players.some(row=>row.npc):game.mapId===map?.id):[];
    const incoming=games.filter(game=>game.status==='invited'
      && game.players.some(row=>!row.accepted&&(dm?row.npc:row.actorId===game.myActorId)));
    if (incoming.some(game=>!invitations.has(game.id))) details.open=true;
    for (const game of incoming) invitations.add(game.id);
    for (const id of invitations) if (!games.some(game=>game.id===id)) invitations.delete(id);
    const tables=map?.objects?.filter(o=>['table','round-table','banquet-table'].includes(o.type)&&!o.hidden&&!o.destroyed)??[];
    const targets=actor?(view.actors??[]).filter(candidate=>candidate.id!==actor.id&&candidate.mapId===actor.mapId
      &&!candidate.hidden&&candidate.hp>0&&candidate.seatedAt&&!candidate.lyingDown
      &&tables.some(table=>propDistance(actor,table,map)<=5&&propDistance(candidate,table,map)<=5)):[];
    const usable=Boolean(actor?.seatedAt&&!actor.lyingDown&&targets.length&&actor.hp>0&&!actor.hidden&&!combat
      &&map?.travel?.startedAt==null&&!view.gamePaused&&!view.gameplayReview?.waiting&&(!dm||actor.kind!=='player'));
    canOffer=usable;
    if(!usable)offerOpen=false;
    const waiting=Boolean(view?.gamePaused||view?.gameplayReview?.waiting);
    const drink=Boolean(actor&&(actor.inventory?.includes('ale')||map?.objects?.some(o=>o.type==='mug'&&!o.hidden&&!o.spent&&propDistance(actor,o,map)<=5)));
    root.hidden=!nextRole||(!offerOpen&&!games.length&&!details.open);
    const key=JSON.stringify([role,actor?.id,usable,offerOpen,root.hidden,drink,waiting,targets.map(a=>[a.id,a.name,a.kind]),games,busy]);
    if(key===sig)return;sig=key;body.replaceChildren();if(root.hidden)return;
    function button(parent,name,action,payload,disabled=false,ask=null){
      const n=el('button',name,'button compact ghost');n.type='button';n.disabled=disabled||busy;
      n.addEventListener('click',async()=>{if(n.disabled||busy)return;const args=typeof payload==='function'?payload():payload;const generation=epoch;busy=true;n.disabled=true;
        try{if(ask&&!await confirmAction(...(typeof ask==='function'?ask():ask)))return;if(generation!==epoch)return;await run(action,args);}
        finally{if(generation===epoch){busy=false;sig=null;update(...latest);}}
      });parent.append(n);return n;
    }
    body.append(el('p','Choose a partner seated at the same table.','empty'));
    if(usable&&offerOpen){
      const target=el('select');target.setAttribute('aria-label','Activity partner');const placeholder=el('option','Choose a partner');placeholder.value='';target.append(placeholder);
      for(const a of targets){const o=el('option',a.name);o.value=a.id;target.append(o);}if(!targets.some(a=>a.id===targetId))targetId='';target.value=targetId;
      const gameType=el('select');gameType.setAttribute('aria-label','Tavern activity');
      for(const [id,name] of Object.entries(TAVERN_LABELS)){if(id==='drinking'&&!drink)continue;const o=el('option',name);o.value=id;gameType.append(o);}if(type==='drinking'&&!drink)type='dice';gameType.value=type;
      const rules=()=>tavernRules(type,!dm&&targets.find(a=>a.id===targetId)?.kind==='player');
      const hint=el('p',targetId?rules():'Choose a partner to see the activity rules.','empty');
      body.append(target,gameType,hint);
      const invite=button(body,'Offer contest','inviteTavern',()=>({actorId:actor.id,targetId,gameType:type}),!targetId,
        ()=>[`Invite to ${label(type).toLowerCase()}?`,'Send invitation',rules()]);
      target.addEventListener('change',()=>{targetId=target.value;invite.disabled=!targetId||busy;hint.textContent=targetId?rules():'Choose a partner to see the activity rules.';});
      gameType.addEventListener('change',()=>{type=gameType.value;if(targetId)hint.textContent=rules();});
      if(!drink)body.append(el('p','Drinking contests require ale in inventory or a nearby tankard. Normal Drink ale interactions remain separate.','empty'));
    }
    if(!games.length){body.append(el('p','No activities in this scene.','empty'));return;}
    for(const game of games.slice(-24).reverse()){
      const card=el('div',null,'class-feature-card');
      card.append(el('strong',label(game.type)+' · '+game.status));
      const contest=Boolean(CONTEST_ABILITIES[game.type]);
      card.append(el('p',game.players.map(p=>contest?p.name:p.name+' ('+(game.scores[p.actorId]??0)+')').join(' vs '),'empty'));
      const ownRows=game.players.filter(p=>dm?p.npc:p.actorId===game.myActorId);
      const live=['invited','active'].includes(game.status);
      const base={gameId:game.id,version:game.version};
      if(game.status==='invited'){
        card.append(el('p',tavernRules(game.type,game.playerLed),'tavern-rules'));
        card.append(el('p','Waiting for '+game.players.filter(p=>!p.accepted).map(p=>p.name).join(', '),'empty'));
        for(const p of ownRows.filter(p=>!p.accepted)){
          button(card,'Accept as '+p.name,'answerTavern',{...base,actorId:p.actorId,accept:true},waiting);
          button(card,'Decline as '+p.name,'answerTavern',{...base,actorId:p.actorId,accept:false},waiting);
        }
      }
      if(game.status==='active'){
        if(['dice','cards'].includes(game.type))card.append(el('p','Round '+game.round+' of 3 · results revealed after both participants play.','empty'));
        for(const p of ownRows){
          if(game.playedIds.includes(p.actorId)){card.append(el('p',p.name+' has played; waiting for partner.','empty'));continue;}
          if(game.type==='dice')button(card,'Roll 2d6 · '+p.name,'playTavern',{...base,actorId:p.actorId},waiting);
          else if(contest)button(card,(game.type==='arm-wrestling'?'Roll Strength':'Roll Constitution')+' · '+p.name,
            'playTavern',{...base,actorId:p.actorId},waiting);
          else for(const c of game.hands?.[p.actorId]??[])button(card,rank(c.rank)+' of '+c.suit+' · '+p.name,'playTavern',{...base,actorId:p.actorId,cardId:c.id},waiting);
        }
      }
      for(const round of game.rounds??[]){
        const values=round.checks
          ? round.checks.map(({die,modifier,total},index)=>`${game.players[index].name} rolled ${die} ${modifier<0?'−':'+'} ${Math.abs(modifier)} = ${total}`)
          : round.cards?round.cards.map(c=>rank(c.rank)+' of '+c.suit):round.values;
        const name=game.players.find(p=>p.actorId===round.winner)?.name;
        if(values)card.append(el('p',(round.ability?`${round.ability==='str'?'Strength':'Constitution'} · `:`Round ${round.round} · `)
          +values.join(' vs ')+' · '+(name?name+' wins':'Draw'),'tavern-rolls'));
      }
      if(game.status==='complete')card.append(el('strong',game.players.find(p=>p.actorId===game.winner)?.name?game.players.find(p=>p.actorId===game.winner).name+' wins':'Draw'));
      if(game.cancelReason==='rules-updated')card.append(el('p','The contest rules changed. Send a fresh invitation to play.','empty'));
      const partner=game.players.find(p=>p.actorId!==actor?.id);
      if (!live&&usable&&game.myActorId===actor.id&&targets.some(a=>a.id===partner?.actorId)&&(game.type!=='drinking'||drink)) {
        button(card,'Invite to rematch','inviteTavern',{actorId:actor.id,targetId:partner.actorId,gameType:game.type},false,
          [`Invite ${partner.name} to a rematch?`,'Send invitation',tavernRules(game.type,game.playerLed)]);
      }
      if(live&&(dm||game.myActorId))button(card,'Cancel activity','cancelTavern',base,waiting,['Cancel activity?','Cancel','No character resources or rewards are affected.']);
      body.append(card);
    }
  }
  details.addEventListener('toggle',()=>{
    if(!details.open){offerOpen=false;sig=null;update(...latest);}
  });
  return {update,canOffer:()=>canOffer,open(){
    if(!canOffer)return;
    offerOpen=true;details.open=true;sig=null;update(...latest);
    root.scrollIntoView({block:'nearest'});details.querySelector('summary').focus();
  }};

}
