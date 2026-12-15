import { propDistance } from './object-panel.mjs';
const TYPES=[['dice','Dice match'],['cards','Card match'],['arm-wrestling','Arm wrestling'],['drinking','Drinking contest']];
const label=type=>TYPES.find(([id])=>id===type)?.[1]??type;
const rank=n=>({11:'Jack',12:'Queen',13:'King',14:'Ace'})[n]??String(n);
export function createTavernPanel(root,{run,confirmAction}){
  root.innerHTML='<details data-tavern-details><summary>Tavern activities</summary><div data-tavern-body class="class-feature-list"></div></details>';
  const details=root.querySelector('details'),body=root.querySelector('[data-tavern-body]');
  const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n;};
  let latest=[],sig=null,targetId='',type='dice',busy=false,role=null,epoch=0,canOffer=false,offerOpen=false,seenInvitations=new Set();
  function update(view,map,selected,combat){
    latest=[view,map,selected,combat];
    const nextRole=view?.previewActorId?null:view?.role;
    const dm=nextRole==='dm';
    if(nextRole!==role){role=nextRole;epoch++;busy=false;targetId='';type='dice';details.open=false;sig=null;offerOpen=false;seenInvitations.clear();}
    const actor=nextRole?(view.actors??[]).find(a=>a.id===(dm?selected?.id:view.characterId)&&a.mapId===map?.id):null;
    const games=nextRole?(view.tavernGames??[]).filter(g=>dm ? g.players.some(p=>p.npc) : g.mapId===map?.id):[];
    const hasLive=games.some(g=>['invited','active'].includes(g.status));
    const tables=map?.objects?.filter(o=>['table','round-table','banquet-table'].includes(o.type)&&!o.hidden&&!o.destroyed)??[];
    const targets=actor?(view.actors??[]).filter(a=>a.id!==actor.id&&a.mapId===actor.mapId&&!a.hidden&&a.hp>0&&a.seatedAt&&!a.lyingDown&&tables.some(o=>propDistance(actor,o,map)<=5&&propDistance(a,o,map)<=5)):[];
    const usable=Boolean(actor&&actor.seatedAt&&!actor.lyingDown&&targets.length&&actor.hp>0&&!actor.hidden&&!combat&&!map?.travel?.startedAt&&!view.gamePaused&&!view.gameplayReview?.waiting&&(!dm||actor.kind!=='player'));
    canOffer=usable;
    for(const g of games.filter(g=>g.status==='invited'&&g.players.some(p=>!p.accepted&&(dm?p.npc:p.actorId===view.characterId)))) { if(!seenInvitations.has(g.id)){seenInvitations.add(g.id);details.open=true;} }
    const waiting=Boolean(view?.gamePaused||view?.gameplayReview?.waiting);
    const drink=Boolean(actor&&(actor.inventory?.includes('ale')||map?.objects?.some(o=>o.type==='mug'&&!o.hidden&&!o.spent&&propDistance(actor,o,map)<=5)));
    if(!usable)offerOpen=false;
    root.hidden=!nextRole||(!offerOpen&&!hasLive&&!details.open);
    const key=JSON.stringify([role,actor?.id,usable,offerOpen,root.hidden,drink,waiting,targets.map(a=>[a.id,a.name]),games,busy]);
    if(key===sig)return;sig=key;body.replaceChildren();if(root.hidden)return;
    function button(parent,name,action,payload,disabled=false,ask=null){
      const n=el('button',name,'button compact ghost');n.type='button';n.disabled=disabled||busy;
      n.addEventListener('click',async()=>{if(n.disabled||busy)return;const args=typeof payload==='function'?payload():payload;const generation=epoch;busy=true;n.disabled=true;
        try{if(ask&&!await confirmAction(...ask))return;if(generation!==epoch)return;await run(action,args);}
        finally{if(generation===epoch){busy=false;sig=null;update(...latest);}}
      });parent.append(n);return n;
    }
    body.append(el('p','Optional contests for two consenting creatures seated at the same table outside combat. No wagers, rewards, item consumption or stat changes.','empty'));
    if(usable&&offerOpen){
      const target=el('select');target.setAttribute('aria-label','Activity partner');const placeholder=el('option','Choose a partner');placeholder.value='';target.append(placeholder);
      for(const a of targets){const o=el('option',a.name);o.value=a.id;target.append(o);}if(!targets.some(a=>a.id===targetId))targetId='';target.value=targetId;
      const gameType=el('select');gameType.setAttribute('aria-label','Tavern activity');
      for(const [id,name] of TYPES){if(id==='drinking'&&!drink)continue;const o=el('option',name);o.value=id;gameType.append(o);}if(type==='drinking'&&!drink)type='dice';gameType.value=type;
      body.append(target,gameType);
      const invite=button(body,'Offer contest','inviteTavern',()=>({actorId:actor.id,targetId,gameType:type}),!targetId,['Invite partner?','Send invitation','The other participant must explicitly accept.']);
      target.addEventListener('change',()=>{targetId=target.value;invite.disabled=!targetId||busy;});gameType.addEventListener('change',()=>type=gameType.value);
      if(!drink)body.append(el('p','Drinking contests require ale in inventory or a nearby tankard. Normal Drink ale interactions remain separate.','empty'));
    }
    if(!games.length){body.append(el('p','No activities in this scene.','empty'));return;}
    for(const game of games.slice(-24).reverse()){
      const card=el('div',null,'class-feature-card');
      card.append(el('strong',label(game.type)+' · '+game.status));
      card.append(el('p',game.players.map(p=>p.name+' ('+(game.scores[p.actorId]??0)+')').join(' vs '),'empty'));
      const ownRows=game.players.filter(p=>dm?p.npc:p.actorId===game.myActorId);
      const live=['invited','active'].includes(game.status);
      const base={gameId:game.id,version:game.version};
      if(game.status==='invited'){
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
          else if(['arm-wrestling','drinking'].includes(game.type))button(card,(game.type==='arm-wrestling'?'Roll Strength':'Roll Constitution')+' · '+p.name,'playTavern',{...base,actorId:p.actorId},waiting);
          else for(const c of game.hands?.[p.actorId]??[])button(card,rank(c.rank)+' of '+c.suit+' · '+p.name,'playTavern',{...base,actorId:p.actorId,cardId:c.id},waiting);
        }

      }
      for(const round of game.rounds??[]){
        const values=round.cards?round.cards.map(c=>rank(c.rank)+' of '+c.suit):round.values;
        const name=game.players.find(p=>p.actorId===round.winner)?.name;
        card.append(el('p','Round '+round.round+': '+values.join(' vs ')+' · '+(name?name+' wins':'Draw'),'empty'));
      }
      if(game.status==='complete')card.append(el('strong',game.players.find(p=>p.actorId===game.winner)?.name?game.players.find(p=>p.actorId===game.winner).name+' wins':'Draw'));
      if(live&&(dm||game.myActorId))button(card,'Cancel activity','cancelTavern',base,waiting,['Cancel activity?','Cancel','No character resources or rewards are affected.']);
      body.append(card);
    }
  }
  details.addEventListener('toggle',()=>{if(!details.open){offerOpen=false;sig=null;update(...latest);}});
  return {update,canOffer:()=>canOffer,open(){if(!canOffer)return;offerOpen=true;details.open=true;sig=null;update(...latest);root.scrollIntoView({block:'nearest'});details.querySelector('summary').focus();}};
}
