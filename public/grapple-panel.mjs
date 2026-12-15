// Uses only the current permitted view, never a raw campaign snapshot.
export function createGrapplePanel(root,{run,confirmAction}) {
  root.innerHTML='<details data-grapple-details><summary>Unarmed manoeuvres</summary><div data-grapple-body class="class-feature-list"></div></details>';
  const details=root.querySelector('details'), body=root.querySelector('[data-grapple-body]');
  let latest,signature,chosen='',role=null,busy=false;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  function render(view,map,selected,combat) {
    latest=[view,map,selected,combat];
    const nextRole=view?.previewActorId?null:view?.role;
    const dm=nextRole==='dm';
    const actor=nextRole?(view.actors??[]).find(a=>a.id===(dm?selected?.id:view.characterId)&&a.mapId===map?.id):null;
    const targets=actor?(view.actors??[]).filter(a=>a.id!==actor.id&&a.mapId===actor.mapId&&a.hp>0):[];
    if(nextRole!==role){role=nextRole;chosen='';details.open=false;signature=null;}
    if(!targets.some(a=>a.id===chosen))chosen='';
    root.hidden=!actor;
    const held=targets.find(a=>a.grapple?.sourceId===actor?.id);
    const holding=Boolean(held||actor?.holdingGrapple);
    const waiting=Boolean(view?.gameplayReview?.waiting);
    const key=JSON.stringify([role,actor?.id,actor?.hp,actor?.conditions,actor?.grapple,holding,actor?.weaponId,actor?.shieldId,actor?.altitude,targets.map(a=>[a.id,a.name,a.kind,a.grapple,a.altitude]),combat,waiting,busy,map?.travel?.startedAt]);
    if(key===signature)return;signature=key;body.replaceChildren();if(!actor)return;
    const available=actor.hp>0&&!actor.conditions?.some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(c))&&!waiting&&!combat?.reaction&&map?.travel?.startedAt==null&&(!combat||combat.activeId===actor.id);
    const hasAttack=!combat||combat.action||combat.attacksRemaining>0;
    function button(label,type,payload,disabled=false,ask=null) {
      const n=el('button',label,'button compact ghost');n.type='button';n.disabled=disabled||busy;
      n.addEventListener('click',async()=>{if(n.disabled||busy)return;
        const fields=typeof payload==='function'?payload():payload;
        busy=true;n.disabled=true;
        try{if(ask&&!await confirmAction(...ask))return;await run(type,{actorId:actor.id,...fields});}
        finally{busy=false;signature=null;render(...latest);}
      });body.append(n);return n;
    }
    body.append(el('p','Choose a nearby creature. Grapple and shove replace one attack, not an opposed roll. The defender chooses Strength or Dexterity.','empty'));
    const select=el('select');select.setAttribute('aria-label','Unarmed manoeuvre target');
    const placeholder=el('option','Choose target');placeholder.value='';select.append(placeholder);
    for(const target of targets){const opt=el('option',target.name);opt.value=target.id;select.append(opt);}
    select.value=chosen;body.append(select);
    const controls=[];
    for(const [option,label] of [['grapple','Grapple'],['push','Shove 5 ft'],['prone','Knock prone']]){
      controls.push([option,button(label,'unarmedControl',()=>({option,targetId:chosen,confirmNonHostile:true}),true,['Use '+label+'?','Attempt manoeuvre','This uses one attack and the target can resist.'])]);
    }
    controls.push(['damage',button('Unarmed damage','attack',()=>({unarmed:true,targetId:chosen,confirmNonHostile:true}),true,['Make an unarmed attack?','Attack','This uses one attack.'])]);
    function enable(){
      const target=targets.find(a=>a.id===chosen);
      for(const [option,n] of controls)n.disabled=busy||!available||!hasAttack||!target||(option!=='damage'&&(Number.isInteger(actor.altitude)||Number.isInteger(target.altitude)))||(option==='grapple'&&(holding||Boolean(actor.grapple)||Boolean(actor.shieldId&&actor.weaponId&&actor.weaponId!=='unarmed-strike')));
    }
    select.addEventListener('change',()=>{chosen=select.value;enable();});enable();
    if(holding){body.append(el('p','Holding '+(held?.name??'a creature')+' · dragging may cost extra movement.','empty'));button('Release grapple','releaseGrapple',{},waiting||Boolean(combat?.reaction));}
    if(actor.grapple){
      body.append(el('strong','Grappled · Speed 0'));
      for(const skill of ['athletics','acrobatics'])button('Escape · '+skill,'escapeGrapple',{skill},!available||Boolean(combat&&!combat.action));
      if(dm)button('DM: clear tracked grapple','clearGrapple',{},waiting);
    } else if(actor.conditions?.includes('grappled'))body.append(el('p','Manually applied Grappled condition: ask the DM to resolve escape.','empty'));
    body.append(el('p','Aerial manoeuvres, carrying across elevations and unusual anatomy are DM-adjudicated.','empty'));
  }
  return {update:render};
}
