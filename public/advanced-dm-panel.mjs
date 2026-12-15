import { propType } from './prop-catalog.mjs';
const conditions=['blinded','charmed','deafened','frightened','incapacitated','invisible','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious'];
const types=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder','untyped'];
const abilities=['str','dex','con','int','wis','cha'];
export function renderAdvancedDm(tab,{view,map,body,el,button,field,act,confirmAction,render,transfer,actorId,objectId}){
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
  if(tab==='portable'){
    paragraph('Export versioned JSON including current game content, player ownership, private DM game content and uploaded music. Browser credentials, checkpoints, undo and map-edit history are excluded. Keep exports private and import trusted files only.');
    paragraph('End combat, stop journeys and resolve pending rolls. Limits: 8 MiB state and 32 MiB combined music. Import replaces this campaign after confirmation, saves a host-side backup and signs out other browsers. Existing music is never overwritten.');
    button(body,'Export portable campaign',()=>transfer('export'),wait);
    const file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','Choose portable campaign JSON');body.append(file);
    button(body,'Import and replace campaign',async()=>{const selected=file.files?.[0];if(!selected){paragraph('Choose a JSON file first.');return;}const revision=view.revision;
      if(await confirmAction('Replace the entire campaign?','Replace campaign','Import '+selected.name+', save a server-side backup and sign out all other browsers. Only import a trusted export.'))await transfer('import',selected,revision);
    },wait);return;
  }
  if(tab==='legendary'||tab==='legendary-actions'){
    paragraph('Configure a DM-controlled creature outside combat. The server tracks action costs, resistance uses and the initiative-20 lair window. Named effects are DM-adjudicated; no attack, damage or save outcome is applied automatically.');
    const monsters=actors.filter(a=>a.kind!=='player');
    if(tab==='legendary'){
    const actor=pick('Legendary creature',[['','Choose creature'],...monsters.map(a=>[a.id,a.name])]);
    const actions=numeric('Actions per turn',3,0,10),resists=numeric('Resistances per long rest',3,0,10);
    const options=field(body,'Action options (name:cost; name:cost)','Tail attack:1; Roar:2',()=>{},{max:720});
    const lair=field(body,'Lair action name (optional)','',()=>{},{max:80});
    const combat=view.encounters?.[map?.id];
    const fill=()=>{const c=monsters.find(a=>a.id===actor.value)?.legendary;actions.value=c?.actions??3;resists.value=c?.resistances??3;options.value=c?c.options.map(o=>o.name+':'+o.cost).join('; '):'Tail attack:1; Roar:2';lair.value=c?.lair??'';};
    actor.addEventListener('change',fill); if(actorId && monsters.some(a=>a.id===actorId)){actor.value=actorId;fill();}
    button(body,'Save configuration',()=>act('configureLegendary',{actorId:actor.value,actions:Number(actions.value),resistances:Number(resists.value),lair:lair.value,options:options.value.split(';').map(s=>s.trim()).filter(Boolean).map(s=>{const i=s.lastIndexOf(':');return {name:s.slice(0,i).trim(),cost:Number(s.slice(i+1))};})}),wait||Boolean(combat));
    button(body,'Remove configuration',()=>act('configureLegendary',{actorId:actor.value,enabled:false}),wait||Boolean(combat));
    return;
    }
    const combat=view.encounters?.[map?.id];
    const window=combat?.legendaryWindow;
    for(const a of monsters.filter(a=>a.legendary)){
      const c=a.legendary;
      paragraph(a.name+' · '+c.remaining+'/'+c.actions+' actions · '+c.resistanceRemaining+'/'+c.resistances+' resistances');
      const unavailable=wait||Boolean(combat?.reaction)||a.hp<=0;
      button(body,'Use resistance — '+a.name,()=>confirmed('Declare failed save successful?','Use resistance','Spend one resistance after a failed save. Resolve the outcome manually; this does not undo prior damage or conditions.','legendaryResistance',{actorId:a.id,failedSave:true,confirm:true}),unavailable||!c.resistanceRemaining);
      const eligible=combat?.order.some(t=>t.id===a.id)&&window?.endedId&&window.endedId!==a.id&&!window.used.includes(a.id);
      for(const option of c.options)button(body,'Use '+option.name+' ('+option.cost+')',()=>confirmed('Use '+option.name+'?','Spend action','Record this action at the end of another creature’s turn, then adjudicate its effects separately.','legendaryAction',{actorId:a.id,option:option.name,turnId:combat.legendaryTurnId,confirm:true}),unavailable||!eligible||(window?.budgets[a.id]??0)<option.cost);
      if(c.lair)button(body,'Use lair action — '+c.lair,()=>confirmed('Use lair action?','Use lair action','Record the initiative-20 action, then resolve its effects manually.','lairAction',{actorId:a.id,turnId:combat.legendaryTurnId,confirm:true}),unavailable||window?.lairRound==null||window?.lairUsed.includes(a.id)||!combat?.order.some(t=>t.id===a.id));
    }
    button(body,'Refresh timing and resources',()=>render());
    return;
  }
  if(tab==='puzzles'){
    paragraph('Configure the source object in the normal object editor first. Set its linked trigger event to Correct item placed or Switch sequence solved, choose ordered effects, optional condition and delay. Delays advance only through the DM step button below.');
    const objects=map?.objects??[];
    const sources=objects.filter(o=>['place','sequence'].includes(o.trigger?.event));
    const source=pick('Puzzle source',[['','Choose configured source'],...sources.map(o=>[o.id,o.name])]);
    const items=(view.actors??[]).flatMap(a=>a.inventory??[]);
    const item=field(body,'Required equipment ID',items[0]??'',()=>{},{max:100});
    paragraph('Use the equipment catalog ID (for example torch or rope). The server validates the ID.');
    const check=el('input');check.type='checkbox';const wrap=el('label',null,'recap-choice');wrap.append(check,el('span','Consume the correct item'));body.append(wrap);
    button(body,'Save item puzzle',()=>act('configurePlacementPuzzle',{mapId:map.id,objectId:source.value,itemId:item.value,consume:check.checked}),wait||!map);
    const levers=objects.filter(o=>o.type==='lever');
    const order=Array.from({length:8},(_,i)=>pick('Switch '+(i+1),[['','None'],...levers.map(o=>[o.id,o.name])]));
    const failure=pick('Wrong sequence effect target',[['','None'],...objects.map(o=>[o.id,o.name])]);
    const action=pick('Wrong sequence effect',[['close','Close'],['open','Open'],['toggle','Toggle'],['hide','Hide'],['reveal','Reveal'],['arm','Arm'],['disarm','Disarm'],['reset','Reset']],'reset');
    const fillSource=()=>{const o=sources.find(o=>o.id===source.value);item.value=o?.placementPuzzle?.itemId??'';check.checked=o?.placementPuzzle?.consume??false;order.forEach((n,i)=>n.value=o?.switchPuzzle?.order[i]??'');failure.value=o?.switchPuzzle?.failureEffects?.[0]?.targetId??'';action.value=o?.switchPuzzle?.failureEffects?.[0]?.action??'reset';};source.addEventListener('change',fillSource);if(sources.some(o=>o.id===objectId)){source.value=objectId;fillSource();}
    button(body,'Save switch sequence',()=>act('configureSwitchPuzzle',{mapId:map.id,objectId:source.value,order:order.map(n=>n.value).filter(Boolean),failureEffects:failure.value?[{targetId:failure.value,action:action.value}]:[]}),wait||!map);
    button(body,'Reset selected puzzle',()=>act('resetPuzzle',{mapId:map.id,objectId:source.value}),wait||!map);
    button(body,'Remove selected puzzle',()=>{const o=sources.find(o=>o.id===source.value);if(o)act(o.trigger.event==='place'?'configurePlacementPuzzle':'configureSwitchPuzzle',{mapId:map.id,objectId:o.id,enabled:false});},wait||!map);
    for(const o of sources){const puzzle=o.placementPuzzle??o.switchPuzzle;if(puzzle)paragraph(o.name+' · '+(puzzle.completed?'Solved':puzzle.order?'Progress '+(puzzle.progress??0)+' / '+puzzle.order.length:'Awaiting placement'));}
    const queued=(view.triggerQueue??[]).filter(q=>q.mapId===map?.id);
    paragraph(queued.length+' delayed trigger(s) queued in this scene.');
    button(body,'Advance delayed triggers one step',()=>act('advanceTriggers',{mapId:map.id}),wait||!map||!queued.length);
    button(body,'Refresh puzzle state',()=>render());
    return;
  }
  if(tab==='locks'){
    paragraph('Configure a specific key or secret combination for a door or container. Keys are named character possessions, granted explicitly by the DM; they are not consumed. Normal lock checks can remain available.');
    const fixtures=(map?.objects??[]).filter(o=>['door','loot'].includes(propType(o.type)?.interaction)&&!o.illusion);
    const object=pick('Door or container',[['','Choose object'],...fixtures.map(o=>[o.id,o.name])]);
    const mode=pick('Lock mode',[['none','Normal lock'],['key','Specific key'],['combination','Secret combination']],'key');
    const label=field(body,'Key name','Iron key',()=>{},{max:60});
    const code=field(body,'Secret combination','',()=>{},{max:64,type:'password'});code.autocomplete='off';
    const check=el('input');check.type='checkbox';check.checked=true;const wrap=el('label',null,'recap-choice');wrap.append(check,el('span','Allow normal lock checks'));body.append(wrap);
    const fillLock=()=>{const o=fixtures.find(o=>o.id===object.value);mode.value=o?.specialLock?.mode??'none';label.value=o?.specialLock?.label??'Iron key';code.value=o?.specialLock?.code??'';check.checked=o?.specialLock?.pickAllowed??true;};object.addEventListener('change',fillLock);if(fixtures.some(o=>o.id===objectId)){object.value=objectId;fillLock();}
    button(body,'Save lock configuration',()=>act('configureSpecialLock',{mapId:map.id,objectId:object.value,mode:mode.value,label:label.value,code:code.value,pickAllowed:check.checked}),wait||!map);
    const actor=pick('Give key to',actorOptions);
    button(body,'Grant matching key',()=>act('grantLockKey',{mapId:map.id,objectId:object.value,actorId:actor.value}),wait||!map);
    for(const a of actors.filter(a=>a.keys?.length))paragraph(a.name+' · '+a.keys.map(k=>k.label).join(', '));
    return;
  }
  if(tab==='discoveries'){
    paragraph('Magical mirrors are available in the Dungeon object library. Set the mirror text in its normal editor; use a linked trigger to reveal a hidden portal or operate another mechanism. Reading is handled by the existing private handout system.');
    paragraph('Disguised creatures: configure an empty container, choose a creature catalog ID (such as mimic), and select use or linked/manual reveal. The creature appears only if its footprint fits; start combat and award loot separately.');
    const disguises=(map?.objects??[]).filter(o=>['chest','ornate-chest','barrel','crate','sack','urn','strongbox','wardrobe','sarcophagus','cart','weapon-rack'].includes(o.type));
    const disguise=pick('Disguise',[['','Choose empty container'],...disguises.map(o=>[o.id,o.name])]);
    const monster=field(body,'Creature catalog ID','mimic',()=>{},{max:100});
    const mimicName=field(body,'Creature name (optional)','',()=>{},{max:48});
    const event=pick('Reveal event',[['use','When interacted with'],['manual','Linked trigger or DM reveal']],'use');
    const fillDisguise=()=>{const m=disguises.find(o=>o.id===disguise.value)?.mimic;monster.value=m?.monsterId??'mimic';mimicName.value=m?.name??'';event.value=m?.event??'use';};disguise.addEventListener('change',fillDisguise);if(disguises.some(o=>o.id===objectId)){disguise.value=objectId;fillDisguise();}
    button(body,'Configure disguised creature',()=>act('configureMimic',{mapId:map.id,objectId:disguise.value,monsterId:monster.value,name:mimicName.value,event:event.value}),wait||!map);
    button(body,'Remove disguise configuration',()=>act('configureMimic',{mapId:map.id,objectId:disguise.value,enabled:false}),wait||!map);
    button(body,'Reveal creature now',()=>confirmed('Reveal disguised creature?','Reveal','Replace this empty container with the configured creature. No automatic attack or loot.', 'revealMimic',{mapId:map.id,objectId:disguise.value}),wait||!map);
    paragraph('Conceal a loot container as a discoverable compartment, or configure a stone/secret door as an illusory wall. Existing object editor defines compartment contents. Players search nearby; a successful Perception check reveals the compartment or opens the illusion.');
    const containers=(map?.objects??[]).filter(o=>propType(o.type)?.interaction==='loot');
    const container=pick('Compartment',[['','Choose container'],...containers.map(o=>[o.id,o.name])]);
    const dc=numeric('Compartment discovery DC',13,1,40);if(containers.some(o=>o.id===objectId))container.value=objectId;
    button(body,'Conceal compartment',()=>act('configureCompartment',{mapId:map.id,objectId:container.value,dc:Number(dc.value),enabled:true}),wait||!map);
    button(body,'Reveal compartment',()=>act('configureCompartment',{mapId:map.id,objectId:container.value,dc:Number(dc.value),enabled:false}),wait||!map);
    const wall=pick('Stone or secret door',[['','Choose wall'],...(map?.objects??[]).filter(o=>['stone-door','secret-door'].includes(o.type)).map(o=>[o.id,o.name])]);
    const wallDc=numeric('Illusion discovery DC',13,1,40);if([...wall.options].some(o=>o.value===objectId))wall.value=objectId;
    for(const [mode,name] of [['conceal','Conceal as illusory wall'],['reveal','Reveal illusion'],['remove','Remove illusion configuration']])button(body,name,()=>act('configureIllusion',{mapId:map.id,objectId:wall.value,dc:Number(wallDc.value),mode}),wait||!map);
    return;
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
  const profile=pick('Damage template',[['','Custom'],...list.map(h=>[h.id,h.name])]);
  const name=field(body,'Name','Damage',()=>{},{max:60});
  const dice=field(body,'Damage amount or dice','1d6',()=>{},{max:50});
  const damageType=pick('Damage type',types.map(t=>[t,t]),'bludgeoning');
  const ability=pick('Saving throw',[['','None'],...abilities.map(a=>[a,a.toUpperCase()])]);
  const dc=numeric('DC',12,1,40);
  const success=pick('On successful save',[['half','Half damage'],['none','No damage']],'half');
  profile.addEventListener('change',()=>{const h=list.find(row=>row.id===profile.value);if(!h)return;name.value=h.name;dice.value=h.dice;damageType.value=h.type;ability.value=h.save?.ability??'';dc.value=String(h.save?.dc??12);success.value=h.save?.success??'half';});
  const fields=()=>({name:name.value,dice:dice.value,damageType:damageType.value,save:ability.value?{ability:ability.value,dc:Number(dc.value),success:success.value}:null});
  button(body,'Apply damage',()=>confirmed('Apply damage?','Apply damage','The selected dice and saving throw will resolve on the server.', 'applyHazard',{actorId:target.value,...fields(),confirm:true}),wait);
  button(body,'Save damage template',()=>act('saveHazard',fields()),wait);
  button(body,'Update selected template',()=>{if((view.hazards??[]).some(h=>h.id===profile.value))act('saveHazard',{...fields(),hazardId:profile.value});},wait);
  button(body,'Delete selected template',()=>{if((view.hazards??[]).some(h=>h.id===profile.value))confirmed('Delete hazard?','Delete','Removes the saved template.','deleteHazard',{hazardId:profile.value});},wait);
}
