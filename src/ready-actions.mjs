export function readyView(combat,actors,viewerId,full,canReact,companionIds = []){
  return Object.fromEntries(Object.entries(combat.readyActions??{}).flatMap(([id,r])=>{
    const a=actors.find(x=>x.id===id);
    if(!a||(!full&&id!==viewerId&&!companionIds.includes(id)))return [];
    return [[id,{id:r.id,kind:r.kind,trigger:r.trigger,description:r.description,spellId:r.spellId,slot:r.prepared?.slot,pact:r.prepared?.pact,available:!combat.reaction&&canReact(combat,a)}]];
  }));
}

export function clearReady(combat,actor,id=actor?.id){
  const r=combat.readyActions?.[id];if(!r)return;
  if(actor&&r.concentrationId&&actor.concentrationId===r.concentrationId){delete actor.concentration;delete actor.concentrationId;}
  delete combat.readyActions[id];
}

export function readyValid(combat,actor,r,incapacitated){
  return Boolean(actor&&actor.mapId===r.mapId&&actor.hp>0&&!incapacitated(actor)&&combat.order.some(t=>t.id===actor.id)&&(!r.concentrationId||actor.concentration&&actor.concentrationId===r.concentrationId));
}

export function cleanReady(state,incapacitated){
  const combats=new Set([...Object.values(state.encounters??{}),state.combat].filter(Boolean));
  for(const c of combats)for(const [id,r] of Object.entries(c.readyActions??{})){
    const a=state.actors.find(x=>x.id===id)??(state.outOfPlay??[]).find(x=>x.id===id);
    if(!readyValid(c,a,r,incapacitated))clearReady(c,a,id);
  }
}

export function consumeReady(combat,actor,r,check,canReact){
  check(combat?.readyActions?.[actor.id]===r,'Ready action expired.',409);
  check(canReact(combat,actor)&&!combat.reaction,'Reaction unavailable.',409);
  (combat.reactionsUsed??=[]).push(actor.id);clearReady(combat,actor);
}
