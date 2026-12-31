import { hasSelectedTargets } from './custom-spells.mjs';

// Readied trigger and spell details are shown only in an authorised encounter projection.
export function createReadyPanel(root,{run,confirmAction,catalog,targetSpell}){
  root.innerHTML='<details><summary>Ready action</summary><div data-ready-body class="class-feature-list"></div></details>';
  const details=root.querySelector('details'),body=root.querySelector('[data-ready-body]');
  let latest,signature,actorId=null,busy=false;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  function update(view,map,selected,combat){
    latest=[view,map,selected,combat];
    const actor=view&&!view.previewActorId?(view.actors??[]).find(a=>a.id===(view.role==='dm'?selected?.id:view.characterId)&&a.mapId===map?.id):null;
    if(actorId!==actor?.id){details.open=false;actorId=actor?.id;signature=null;}
    root.hidden=!actor||!combat||!combat.order.some(t=>t.id===actor.id);
    const r=actor&&combat?.readyActions?.[actor.id];
    const targets=(view?.actors??[]).filter(a=>a.mapId===map?.id&&!a.deathSaves?.dead);
    const spells=[...(catalog.spells??[]),...(actor?.customSpellDefinitions??[])].filter(s=>actor?.spellIds?.includes(s.id)&&/^(?:1 )?action$/i.test((s.castingTime??'').trim()));
    const key=JSON.stringify([actor?.id,actor?.hp,actor?.conditions,spells.map(s=>[s.id,s.name]),actor?.slots,actor?.pactMagic,combat?.activeId,combat?.action,combat?.reaction,r,view?.gameplayReview?.waiting,targets.map(a=>[a.id,a.name]),busy]);
    if(signature===key)return;signature=key;body.replaceChildren();if(root.hidden)return;
    const waiting=busy||Boolean(view.gameplayReview?.waiting)||Boolean(combat.reaction);
    const alive=actor.hp>0&&!actor.conditions?.some(c=>['incapacitated','paralyzed','petrified','stunned','unconscious'].includes(c));
    const pick=(label,options)=>{const wrap=el('label',null,'field'),n=el('select');wrap.append(el('span',label));for(const [value,text] of options){const o=el('option',text);o.value=value;n.append(o);}wrap.append(n);body.append(wrap);return n;};
    const field=(label,max)=>{const wrap=el('label',null,'field'),n=el('input');n.maxLength=max;wrap.append(el('span',label),n);body.append(wrap);return n;};
    function button(label,type,payload,disabled,ask){
      const n=el('button',label,'button compact ghost');n.type='button';n.disabled=disabled;n.addEventListener('click',async()=>{if(busy||n.disabled)return;const data=payload();busy=true;n.disabled=true;
        try{if(ask&&!await confirmAction(...ask))return;await run(type,{actorId:actor.id,...data});}finally{busy=false;signature=null;update(...latest);}
      });body.append(n);return n;
    }
    if(r){
      body.append(el('p',r.description+' · Trigger: '+r.trigger,'empty'));
      const heldSpell = r.kind === 'spell' && spells.find(spell => spell.id === r.spellId);
      if (hasSelectedTargets(heldSpell)) {
        const open = el('button', 'Select targets for held spell', 'button compact ghost');
        open.type = 'button';
        open.disabled = waiting || !alive || !r.available;
        open.addEventListener('click', () => targetSpell(actor, r, heldSpell));
        body.append(open);
        button('Cancel held action','resolveReady',()=>({readyId:r.id,choice:'cancel'}),waiting,['Cancel readied action?','Cancel','Any spell slot already spent is not refunded.']);
        return;
      }
      const target=pick('Target at release',[['','Default / none'],...targets.map(a=>[a.id,a.name])]);
      const resize = heldSpell?.type === 'resize';
      const mode = resize ? pick('Size effect', [['enlarge', 'Enlarge'], ['reduce', 'Reduce']]) : null;
      const willingness = resize ? pick('Willingness', [['auto', 'Use creature allegiance'],
        ...(view.role === 'dm' ? [['willing', 'Willing']] : []), ['unwilling', 'Unwilling (Constitution save)']]) : null;
      button('Resolve when trigger occurs','resolveReady',()=>({readyId:r.id,choice:'use',targetId:target.value||undefined,confirmTrigger:true,confirmNonHostile:true,
        ...(resize ? { resizeMode: mode.value, resizeWillingness: willingness.value } : {})}),waiting||!alive||!r.available,['Resolve readied action?','Use reaction','Confirm the declared trigger occurred and spend your reaction. Review the selected target; area and other manual effects are adjudicated by the DM.']);
      button('Cancel held action','resolveReady',()=>({readyId:r.id,choice:'cancel'}),waiting,['Cancel readied action?','Cancel','Any spell slot already spent is not refunded.']);return;
    }
    body.append(el('p','Spend your action now, declare a perceptible trigger and resolve using your reaction before your next turn. Spell slots are spent immediately and holding the spell requires concentration.','empty'));
    const kind=pick('Action',[['attack','One attack'],['spell','Hold a spell'],['manual','Other action / movement (DM rules)']]);
    const trigger=field('Trigger (e.g. the gate opens)',160),description=field('Other action / movement description',100);
    const spell=pick('Spell',[['','Choose spell'],...spells.map(s=>[s.id,s.name])]);
    const slot=pick('Slot',[['','Automatic'],...Array.from({length:9},(_,i)=>[String(i+1),'Level '+(i+1)]),['pact','Pact Magic']]);
    button('Declare Ready','readyAction',()=>({kind:kind.value,trigger:trigger.value,description:description.value,spellId:spell.value,slotLevel:slot.value||undefined}),waiting||!alive||combat.activeId!==actor.id||!combat.action,['Declare Ready?','Ready','Spend this turn’s action. A readied spell expends its slot and replaces existing concentration.']);
  }
  return {update};
}
