const conditions=['blinded','charmed','deafened','frightened','incapacitated','invisible','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious'];
const types=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder','untyped'];
const abilities=['str','dex','con','int','wis','cha'];
export function renderAdvancedDm(tab,{view,map,body,el,button,field,act,confirmAction,render}){
  const paragraph=s=>body.append(el('p',s,'empty'));
  const pick=(label,rows,value='')=>{
    const wrap=el('label',null,'field');wrap.append(el('span',label));const n=el('select');
    for(const [id,name] of rows){const o=el('option',name);o.value=id;n.append(o);}n.value=value;wrap.append(n);body.append(wrap);return n;
  };
  const numeric=(label,value,min,max)=>{
    const n=field(body,label,String(value),()=>{},{type:'number'});n.min=String(min);n.max=String(max);n.step='1';return n;
  };
  const actors=(view.actors??[]).filter(a=>a.mapId===map?.id);
  const actorOptions=[['','Choose creature'],...actors.map(a=>[a.id,a.name])];
  const wait=Boolean(view.gameplayReview?.waiting);
  async function confirmed(title,label,description,type,payload){
    if(await confirmAction(title,label,description))await act(type,payload);
  }
  if(tab==='checkpoints'){
    const data=view.checkpoints??{records:[]};
    paragraph('Named campaign snapshots and immediate combat undo. Restore creates a safety snapshot. Current browser credentials and account permissions are never restored from a snapshot.');
    paragraph('Resolve pending decisions/reactions and stop travel first. A changed account roster or missing music asset blocks restoration. Up to four checkpoints, 4 MiB each.');
    let name='Session checkpoint';field(body,'Name',name,v=>name=v,{max:80});
    button(body,'Create checkpoint',()=>act('createCheckpoint',{name}),!data.available);
    button(body,'Refresh restoration points',()=>render());
    for(const row of [...data.records,...(data.safety?[data.safety]:[])]){
      const card=el('div',null,'class-feature-card');card.append(el('strong',row.name),el('p',new Date(row.createdAt).toLocaleString(),'empty'));
      button(card,'Restore',()=>confirmed('Restore '+row.name+'?','Restore','Replaces gameplay state with this snapshot. A safety snapshot of the current state is retained.','restoreCheckpoint',{checkpointId:row.id,confirm:true}),!row.canRestore);
      if(row.id!==data.safety?.id)button(card,'Delete',()=>confirmed('Delete checkpoint?','Delete','This named snapshot will be removed.','deleteCheckpoint',{checkpointId:row.id}),!data.available);
      body.append(card);
    }
    if(data.undo)button(body,'Undo last '+data.undo.name,()=>confirmed('Undo combat action?','Undo','Rewinds the last immediate combat action and saves a safety snapshot.','undoCombatAction',{checkpointId:data.undo.id,confirm:true}),!data.undo.available);
    else paragraph('No immediate combat action can be safely undone.');
    return;
  }
  if(tab==='conditions'){
    paragraph('Track a condition separately from manually applied conditions. Turn expiry counts completed turns of the selected anchor; round expiry counts round boundaries. Concentration links expire when the source loses or replaces concentration.');
    const target=pick('Target',actorOptions);
    const source=pick('Source (optional)',[['','None'],...actors.map(a=>[a.id,a.name])]);
    const condition=pick('Condition',conditions.map(c=>[c,c]),'blinded');
    const duration=pick('Expiry',[['manual','Manual removal'],['turn','Completed turns'],['round','Round boundaries'],['rest','Target long rest']],'manual');
    const count=numeric('Number of turns / rounds',1,1,100);
    const anchor=pick('Turn anchor',[['target','Target'],['source','Source']],'target');
    const link=el('label',null,'recap-choice'),check=el('input');check.type='checkbox';link.append(check,el('span','Requires current source concentration'));body.append(link);
    button(body,'Apply tracked condition',()=>act('addTimedCondition',{targetId:target.value,sourceId:source.value||null,condition:condition.value,duration:duration.value,count:Number(count.value),anchor:anchor.value,concentration:check.checked}),wait);
    button(body,'Refresh tracked effects',()=>render());
    for(const row of (view.timedConditions??[]).filter(e=>e.mapId===map?.id)){
      const card=el('div',null,'class-feature-card');
      card.append(el('strong',(actors.find(a=>a.id===row.targetId)?.name??'Creature')+' · '+row.condition));
      card.append(el('p',row.duration+(row.remaining?' · '+row.remaining+' remaining':'')+(row.concentration?' · Concentration':'')+(row.manualBefore?' · Also manually applied':''),'empty'));
      if(['turn','round'].includes(row.duration)){
        const input=el('input');input.type='number';input.min='1';input.max='100';input.value=String(row.remaining);input.setAttribute('aria-label','Remaining duration');card.append(input);
        button(card,'Update remaining duration',()=>act('editTimedCondition',{effectId:row.id,count:Number(input.value)}),wait);
      }
      button(card,'Remove tracked effect',()=>act('removeTimedCondition',{effectId:row.id}),wait);body.append(card);
    }
    return;
  }
  paragraph('Apply damage manually to a selected creature. No automatic falling, suffocation or terrain survival system. Choose damage type, dice and optional save; damage uses the normal resistance, immunity and concentration rules.');
  const target=pick('Target',actorOptions);
  const list=[...(view.hazardDefaults??[]),...(view.hazards??[])];
  const profile=pick('Hazard',[['','Custom'],...list.map(h=>[h.id,h.name])]);
  const name=field(body,'Name','Environmental hazard',()=>{},{max:60});
  const dice=field(body,'Damage dice','1d6',()=>{},{max:50});
  const damageType=pick('Damage type',types.map(t=>[t,t]),'bludgeoning');
  const ability=pick('Saving throw',[['','None'],...abilities.map(a=>[a,a.toUpperCase()])]);
  const dc=numeric('DC',12,1,40);
  const success=pick('On successful save',[['half','Half damage'],['none','No damage']],'half');
  profile.addEventListener('change',()=>{const h=list.find(row=>row.id===profile.value);if(!h)return;name.value=h.name;dice.value=h.dice;damageType.value=h.type;ability.value=h.save?.ability??'';dc.value=String(h.save?.dc??12);success.value=h.save?.success??'half';});
  const fields=()=>({name:name.value,dice:dice.value,damageType:damageType.value,save:ability.value?{ability:ability.value,dc:Number(dc.value),success:success.value}:null});
  button(body,'Apply damage',()=>confirmed('Apply environmental damage?','Apply damage','The selected dice and saving throw will resolve on the server.', 'applyHazard',{actorId:target.value,...fields(),confirm:true}),wait);
  button(body,'Save as new hazard',()=>act('saveHazard',fields()),wait);
  button(body,'Update selected saved hazard',()=>{if((view.hazards??[]).some(h=>h.id===profile.value))act('saveHazard',{...fields(),hazardId:profile.value});},wait);
  button(body,'Delete selected saved hazard',()=>{if((view.hazards??[]).some(h=>h.id===profile.value))confirmed('Delete hazard?','Delete','Removes the saved template.','deleteHazard',{hazardId:profile.value});},wait);
}
