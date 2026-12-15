import { generateNpc,npcNotes,makeRecap,createTurnTracker } from './dm-preparation.mjs';
import { renderAdvancedDm } from './advanced-dm-panel.mjs';
export function createPreparationPanel(root,{run,confirmAction,transfer}) {
  root.innerHTML='<details data-prep-details><summary>DM preparation</summary><div data-prep-body class="class-feature-list"></div></details>';
  const details=root.querySelector('details'),body=root.querySelector('[data-prep-body]');
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  let view,map,active=false,tab='npc',draft=null,recap='',selection=new Set(),journalSelection=new Set(),busy=false,generation=0;
  function clear(){generation++;active=false;view=map=null;tab='npc';draft=null;recap='';selection.clear();journalSelection.clear();busy=false;details.open=false;root.hidden=true;body.replaceChildren();}
  function button(parent,label,fn,disabled=false){const n=el('button',label,'button compact ghost');n.type='button';n.disabled=disabled||busy;n.addEventListener('click',()=>{if(active&&!busy&&!n.disabled)fn();});parent.append(n);return n;}
  function field(parent,label,value,change,{max=120,type='text'}={}){
    const l=el('label',null,'field');l.append(el('span',label));const n=el('input');n.type=type;n.value=value??'';n.maxLength=max;n.addEventListener('input',()=>change(n.value));l.append(n);parent.append(l);return n;
  }
  async function act(type,payload,after){if(busy||!active)return;const epoch=generation;busy=true;try{const ok=await run(type,payload);if(ok&&active&&epoch===generation)after?.();}finally{if(epoch===generation){busy=false;render();}}}
  function render(){
    body.replaceChildren();if(!active)return;
    const tabs=el('div',null,'dm-screen-tabs');for(const [key,label] of [['npc','NPC generator'],['copy','Duplicate scene'],['recap','Session recap'],['checkpoints','Checkpoints / undo'],['conditions','Condition durations'],['hazards','Environmental damage'],['locks','Keys and combinations'],['discoveries','Hidden discoveries'],['puzzles','Puzzle logic'],['legendary','Legendary creatures'],['portable','Campaign import / export']]){const n=button(tabs,label,()=>{tab=key;render();});n.setAttribute('aria-pressed',String(key===tab));}body.append(tabs);
    if(['checkpoints','conditions','hazards','locks','discoveries','puzzles','legendary','portable'].includes(tab))return renderAdvancedDm(tab,{view,map,body,el,button,field,act,confirmAction,render,transfer});
    if(tab==='npc'){
      body.append(el('p','Generate an original NPC idea, then edit it. Nothing is placed or saved without your approval.','empty'));
      button(body,draft?'Regenerate suggestion':'Generate NPC',()=>{draft=generateNpc();render();});
      if(!draft)return;
      for(const [key,label,max] of [['name','Name',48],['occupation','Occupation',120],['appearance','Appearance',180],['personality','Personality',180],['motivation','Motivation',180]])field(body,label,draft[key],v=>draft[key]=v,{max});
      const colors=el('div',null,'encounter-row-fields');field(colors,'Body colour',draft.bodyColor,v=>draft.bodyColor=v,{type:'color'});field(colors,'Accent colour',draft.accentColor,v=>draft.accentColor=v,{type:'color'});body.append(colors);
      button(body,'Save private NPC note',()=>act('saveJournalEntry',{category:'npc',title:draft.name,body:npcNotes(draft),location:map?{mapId:map.id}:null}));
      if(map&&!map.travel){
        body.append(el('p','Optional: explicitly place a Commoner using these colours and your edited description. Choose the exact grid coordinates.','empty'));
        const position=el('div',null,'encounter-row-fields');let x=map.spawn?.x??0,y=map.spawn?.y??0;
        const xi=field(position,'Column (0–'+(map.width-1)+')',String(x),v=>x=Number(v),{type:'number'});xi.min='0';xi.max=String(map.width-1);
        const yi=field(position,'Row (0–'+(map.height-1)+')',String(y),v=>y=Number(v),{type:'number'});yi.min='0';yi.max=String(map.height-1);
        body.append(position);let hidden=false;const label=el('label');const check=el('input');check.type='checkbox';check.addEventListener('change',()=>hidden=check.checked);label.append(check,el('span','Hidden NPC'));body.append(label);
        button(body,'Place NPC',async()=>{const snapshot={...draft};const destination=map.id;
          if(!await confirmAction('Place '+snapshot.name+'?','Place NPC','A Commoner will be placed on the selected tile; no autonomous behaviour.'))return;
          if(!active||map?.id!==destination)return;
          await act('spawnActor',{mapId:destination,x,y,kind:'npc',monsterId:'commoner',name:snapshot.name,notes:npcNotes(snapshot),hidden,color:snapshot.bodyColor,
            creatureAppearance:{model:'humanoid',bodyColor:snapshot.bodyColor,accentColor:snapshot.accentColor,scale:'standard',details:true}},()=>{draft=null;});
        });
      }
      return;
    }
    if(tab==='copy'){
      body.append(el('p','Duplicate the viewed static scene and all of its floors. Copies objects and terrain with new IDs. External destination links, actors, combat, journal, exploration and active audio are excluded.','empty'));
      if(!map||map.travel){body.append(el('p','Choose a static map.','empty'));return;}
      let name=(map.name+' — Copy').slice(0,64);
      field(body,'New scene name',name,v=>name=v,{max:64});
      button(body,'Duplicate viewed scene',async()=>{const source=map.id;if(!await confirmAction('Duplicate scene?','Duplicate','The active party and original map are unchanged.'))return;if(!active||map?.id!==source)return;await act('duplicateScene',{mapId:source,name});});
      return;
    }
    body.append(el('p','Select retained public Chronicle events and shared journal entries. Private rolls, notes and limited-audience events are excluded. Drafts never publish automatically.','empty'));
    const events=view.recapHistory??[],entries=(view.journal??[]).filter(entry=>entry.shared===true);
    function pick(rows,ids,label,format){
      const list=el('details');list.append(el('summary',label+' ('+rows.length+')'));button(list,'Select all',()=>{for(const row of rows)ids.add(row.id);render();});
      button(list,'Clear selection',()=>{ids.clear();render();});
      for(const row of rows){const l=el('label',null,'recap-choice'),n=el('input');n.type='checkbox';n.checked=ids.has(row.id);n.addEventListener('change',()=>n.checked?ids.add(row.id):ids.delete(row.id));l.append(n,el('span',format(row)));list.append(l);}body.append(list);
    }
    pick(events,selection,'Chronicle events',row=>row.text);pick(entries,journalSelection,'Shared journal entries',row=>row.title);
    button(body,'Refresh available events',()=>render());
    button(body,'Build draft',()=>{recap=makeRecap((view.recapHistory??[]).filter(e=>selection.has(e.id)),(view.journal??[]).filter(e=>e.shared===true&&journalSelection.has(e.id)));render();});
    const draftBox=el('textarea');draftBox.rows=8;draftBox.maxLength=4000;draftBox.value=recap;draftBox.setAttribute('aria-label','Editable recap');draftBox.addEventListener('input',()=>recap=draftBox.value);body.append(draftBox);
    button(body,'Save private recap to journal',()=>{if(recap.trim())act('saveJournalEntry',{category:'note',title:'Session recap',body:recap.trim(),location:null},()=>{recap='';selection.clear();journalSelection.clear();});});
  }
  return {reset:clear,update(next,scene){
    if(next?.role!=='dm'||next.previewActorId){if(active)clear();else root.hidden=true;return;}
    const was=active,changed=map?.id!==scene?.id;view=next;map=scene;active=true;root.hidden=false;
    if(!was||changed||(tab==='legendary'&&details.open&&!busy))render();
  },open(key){if(!active)return;tab=key??tab;details.open=true;render();root.scrollIntoView({block:'nearest'});details.querySelector('summary').focus();}};
}
export function createTurnNotification(root){
  const tracker=createTurnTracker(),label=root.querySelector('[data-turn-label]'),pref=root.querySelector('[data-turn-pref]');
  let enabled=true;
  try{enabled=localStorage.getItem('tablebound-turn-notices')!=='off';}catch{}
  pref.checked=enabled;
  pref.addEventListener('change',()=>{enabled=pref.checked;try{localStorage.setItem('tablebound-turn-notices',enabled?'on':'off');}catch{}});
  return {reset(){tracker.reset();root.hidden=true;label.textContent='';},update(view,notify){
    const state=tracker.update(view);root.hidden=view?.role!=='player'||!view.combat;
    label.textContent=state.status==='now'?'Your turn':state.status==='next'?'You are next in the visible order':'Waiting for your turn';
    if(enabled&&state.notify&&!view.gamePaused)notify(state.notify==='now'?'It is your turn.':'Your turn is coming up.');
  }};
}
