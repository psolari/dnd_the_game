// Deterministic, explicitly DM-advanced delays. No timers, scripts or recursive triggers.
export function conditionPasses(map,trigger){
  const c=trigger.condition;if(!c)return true;
  const target=map.objects?.find(o=>o.id===c.targetId);
  return Boolean(target)&&Boolean(target[c.field])===c.value;
}
export function triggerReady(state,map,object,event){
  const t=object.trigger;
  return Boolean(t&&t.event===event&&!object.triggerFired&&conditionPasses(map,t)
    &&!(state.triggerQueue??[]).some(q=>q.mapId===map.id&&q.sourceId===object.id)
    &&(!t.effects.some(e=>e.delay>0)||(state.triggerQueue??[]).length<100));
}
export function executeTrigger(state,map,source,trigger,apply){
  let applied=false;
  const effects=trigger.effects;
  for(let i=0;i<effects.length;i++){
    const effect=effects[i],delay=effect.delay??0;
    if(delay>0){
      const queue=state.triggerQueue??=[];
      if(queue.length>=100)return applied;
      queue.push({mapId:map.id,sourceId:source.id,signature:JSON.stringify(trigger),effects:effects.slice(i).map((e,index)=>index===0?{...e,delay:0}:{...e}),remaining:delay});
      return true;
    }
    applied=apply(state,map,effect)||applied;
  }
  return applied;
}
export function advanceTriggers(state,map,apply){
  const queue=state.triggerQueue??=[];
  const active=queue.filter(q=>q.mapId===map.id);
  state.triggerQueue=queue.filter(q=>q.mapId!==map.id);
  let completed=0;
  for(const q of active){
    const source=map.objects?.find(o=>o.id===q.sourceId);
    if (!source?.trigger || JSON.stringify(source.trigger) !== q.signature || (source.trigger.event === 'destroy' && !source.destroyed)) continue;
    q.remaining--;
    if(q.remaining>0){state.triggerQueue.push(q);continue;}
    const effects=q.effects;
    for(let i=0;i<effects.length;i++){
      const e=effects[i];
      if(e.delay>0){
        state.triggerQueue.push({...q,remaining:e.delay,effects:effects.slice(i).map((v,j)=>j===0?{...v,delay:0}:v)});
        break;
      }
      if(apply(state,map,e))completed++;
    }
  }
  return completed;
}
export function cleanTriggerQueue(state){
  if(!state.triggerQueue)return;
  state.triggerQueue=state.triggerQueue.filter(q=>{
    const source=state.maps.find(m=>m.id===q.mapId)?.objects?.find(o=>o.id===q.sourceId);
    return source?.trigger && JSON.stringify(source.trigger) === q.signature && (source.trigger.event !== 'destroy' || source.destroyed);
  });
}
export function advanceSequence(puzzle,switchId){
  if(!puzzle.order.includes(switchId)||puzzle.completed)return 'ignored';
  if(puzzle.order[puzzle.progress??0]!==switchId){
    puzzle.progress=0;return 'failure';
  }
  puzzle.progress=(puzzle.progress??0)+1;
  if(puzzle.progress===puzzle.order.length){puzzle.progress=0;return 'success';}
  return 'progress';
}
