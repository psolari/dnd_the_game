export function eligibleReactionResource(combat,actor,source,kind,canReact,canCast){
  return Boolean(combat&&actor&&source&&actor.mapId===source.mapId&&canReact(combat,actor)
    &&!(combat.activeId===actor.id&&combat.spellSlotSpent)&&canCast(actor,kind)
    &&(actor.id!==source.id||kind==='feather-fall')&&(kind!=='hellish-rebuke'||source.hp>0));
}

export function refundInterruptedSpell(actor,prepared){
  if(prepared.pact)actor.pactMagic.current+=1;
  else if(prepared.slot>0)actor.slots[prepared.slot]+=1;
}

export function rebukeDice(slot){return (slot+1)+'d10';}

export function rebukeRaw(total,passed){return passed?Math.floor(total/2):total;}
