import { randomUUID, createHash } from 'node:crypto';

const OMIT=new Set(['sessions','revision','checkpoints','checkpointSafety','combatUndo','playerAccountRequests']);
const clone=structuredClone;
const maxBytes=4*1024*1024;
const bytes=value=>Buffer.byteLength(JSON.stringify(value),'utf8');
const roster=state=>JSON.stringify(Object.values(state.playerAccounts??{}).map(a=>[a.id,a.name,Boolean(a.removed),a.characterId,(a.inactiveCharacters??[]).map(c=>c.id).sort()]).sort((a,b)=>a[0].localeCompare(b[0])));
export function restorable(state){
  return !state.gameplayRollReview && !Object.values(state.encounters??{}).some(c=>c?.reaction||c?.interruptedMove)
    && !state.combat?.reaction && !state.maps.some(m=>m.travel?.startedAt!=null)
    && !(state.rollRequests??[]).some(r=>r.review)
    && !state.actors.some(a=>a.shortRest?.pendingDie);
}
export function campaignSnapshot(state){
  return clone(Object.fromEntries(Object.entries(state).filter(([key])=>!OMIT.has(key))));
}
function digest(state){return createHash('sha256').update(JSON.stringify(campaignSnapshot(state))).digest('hex');}
function compatible(state,snapshot){
  return roster(state)===roster(snapshot)
    && (snapshot.musicLibrary??[]).every(track=>(state.musicLibrary??[]).some(current=>current.id===track.id));
}
function restore(state,snapshot){
  // Never replace browser authentication, revision, backup records or account permissions.
  const accounts=state.playerAccounts??{};
  for(const key of Object.keys(state))if(!OMIT.has(key))delete state[key];
  Object.assign(state,clone(snapshot));
  for(const [id,account] of Object.entries(accounts)){
    const old=state.playerAccounts[id];
    state.playerAccounts[id]={...account,inactiveCharacters:old.inactiveCharacters};
  }
}
export function checkpointView(state){
  const describe=record=>({id:record.id,name:record.name,createdAt:record.createdAt,canRestore:restorable(state)&&compatible(state,record.snapshot)});
  return {available:restorable(state),records:(state.checkpoints??[]).map(describe),safety:state.checkpointSafety?describe(state.checkpointSafety):null,
    undo:state.combatUndo?{id:state.combatUndo.id,name:state.combatUndo.name,available:restorable(state)&&state.combatUndo.digest===digest(state)&&compatible(state,state.combatUndo.snapshot)}:null};
}
const tracked=new Set(['attack','attackObject','shiftObject','releaseEnvironmentalAttack','traverseRope','rotateMechanism','advanceTriggers','cast','move','step','jump','fly','endTurn','combatAction','unarmedControl','escapeGrapple','releaseGrapple','escapeWeb','endConcentration','useClassFeature','useItem','deathSave','stand','resolveReaction','readyAction','resolveReady']);
export function beforeCombatUndo(state,session,data){
  if(!tracked.has(data?.type)||!restorable(state))return null;
  const actor=state.actors.find(a=>a.id===(session.role==='player'?session.characterId:data.actorId));
  const mapId=actor?.mapId??data.mapId??state.mapId;
  if(!state.encounters?.[mapId]&&!(state.combat&&state.mapId===mapId))return null;
  const snapshot=campaignSnapshot(state);
  return bytes(snapshot)<=maxBytes?{snapshot,name:data.type}:null;
}
export function afterCombatUndo(state,before){
  if(before&&restorable(state)&&compatible(state,before.snapshot)){
    state.combatUndo={id:randomUUID(),name:before.name,snapshot:before.snapshot,digest:digest(state)};
  }else delete state.combatUndo;
}
export function checkpointAction(state,session,data,requireGame){
  requireGame(session.role==='dm'&&!session.previewActorId,'Only the Dungeon Master can manage restoration.',403);
  requireGame(restorable(state),'Stop travel and resolve pending reactions and roll reviews first.',409);
  if(data.type==='createCheckpoint'){
    requireGame(typeof data.name==='string'&&data.name.trim().length>=1&&data.name.trim().length<=80,'Enter a checkpoint name (1–80 characters).');
    requireGame((state.checkpoints??[]).length<4,'Delete a checkpoint before creating another (maximum four).',409);
    const snapshot=campaignSnapshot(state);
    requireGame(bytes(snapshot)<=maxBytes,'Campaign exceeds the 4 MiB checkpoint limit.',409);
    (state.checkpoints??=[]).push({id:randomUUID(),name:data.name.trim(),createdAt:Date.now(),snapshot});
  }else if(data.type==='deleteCheckpoint'){
    requireGame(state.checkpoints?.some(r=>r.id===data.checkpointId),'Checkpoint not found.',404);
    state.checkpoints=state.checkpoints.filter(r=>r.id!==data.checkpointId);
  }else if(data.type==='restoreCheckpoint'||data.type==='undoCombatAction'){
    requireGame(data.confirm===true,'Explicitly confirm restoration.',409);
    const undo=data.type==='undoCombatAction';
    const record=undo?state.combatUndo:[...(state.checkpoints??[]),state.checkpointSafety].find(r=>r?.id===data.checkpointId);
    requireGame(record&&record.id===data.checkpointId,'That restoration point is unavailable.',404);
    requireGame(!undo||record.digest===digest(state),'The campaign has changed since that action. Undo is unsafe.',409);
    requireGame(compatible(state,record.snapshot),'Account roster or music assets changed. Restoration is unsafe.',409);
    const current=campaignSnapshot(state);
    requireGame(bytes(current)<=maxBytes,'Campaign exceeds the safety backup limit.',409);
    const safety={id:randomUUID(),name:'Before '+(undo?'combat undo':'checkpoint restore'),createdAt:Date.now(),snapshot:current};
    restore(state,record.snapshot);
    state.checkpointSafety=safety;
  }else throw new Error('Unknown checkpoint action.');
  delete state.combatUndo;
  return true;
}
