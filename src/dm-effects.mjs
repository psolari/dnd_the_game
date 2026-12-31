import { randomUUID } from 'node:crypto';
import { customSpellDurationLimit } from '../public/custom-spells.mjs';
import { isAirborne } from '../public/flight.mjs';
import { gridWidth } from '../public/creature-size.mjs';
import { groundSpaceOpen, nearestGroundSpace } from './creature-space.mjs';
import { describeAirspace } from './airspace.mjs';
import { sameLevelOccupied } from './flight.mjs';
import { parseDice } from '../public/dice-notation.mjs';

const actorFor=(state,id)=>state.actors.find(a=>a.id===id);
const effects=state=>state.timedConditions??=[];
const storedActor = (state, id) => actorFor(state, id) ?? state.outOfPlay?.find(a => a.id === id)
  ?? Object.values(state.playerAccounts ?? {}).flatMap(a => a.inactiveCharacters ?? []).find(a => a.id === id);
function restoreSpellSize(state, actor, size) {
  const map = state.maps.find(map => map.id === actor.mapId);
  const restored = { ...actor, size };
  if (map && actorFor(state, actor.id) && gridWidth(restored) > gridWidth(actor)) {
    const fits = isAirborne(actor)
      ? describeAirspace(map).canHover(restored) && !sameLevelOccupied(state, map, restored, actor.id)
      : groundSpaceOpen(state, map, restored);
    if (!fits) {
      const space = nearestGroundSpace(state, map, restored);
      if (!space) {
        actor.pendingSpellSize = size;
        return;
      }
      Object.assign(actor, space);
      delete actor.altitude;
    }
  }
  actor.size = size;
  delete actor.pendingSpellSize;
  delete actor.lastMove;
  if (gridWidth(actor) > 1) {
    delete actor.seatedAt;
    delete actor.lyingDown;
  }
}

export function removeEffect(state,id){
  const list=effects(state), row=list.find(e=>e.id===id);
  if(!row)return false;
  state.timedConditions=list.filter(e=>e.id!==id);
  const actor=storedActor(state,row.targetId);
  if (actor?.sizeSpell?.id === row.id) {
    delete actor.sizeSpell;
    if (actor.size === row.sizeChange?.size) restoreSpellSize(state, actor, row.sizeChange.original);
  }
  if(actor&&!row.sizeChange&&!row.manualBefore&&!state.timedConditions.some(e=>e.targetId===row.targetId&&e.condition===row.condition))
    actor.conditions=(actor.conditions??[]).filter(c=>c!==row.condition);
  if (row.duration === 'spell' && row.concentrationId) {
    const source = storedActor(state, row.sourceId);
    const stillConcentrating = state.timedConditions.some(other => other.sourceId === row.sourceId && other.concentrationId === row.concentrationId)
      || state.spellAreas?.some(area => area.sourceId === row.sourceId && area.concentrationId === row.concentrationId);
    if (source?.concentrationId === row.concentrationId && !stillConcentrating) {
      delete source.concentration;
      delete source.concentrationId;
    }
  }
  return true;
}
export const MAX_AUTOMATED_CONDITIONS = 1024;
export const canTrackSpellCondition = state => effects(state).length < MAX_AUTOMATED_CONDITIONS;

export function addEffect(state,data,{requireGame,conditions,encounterAt,spell=false,sizeChange}){
  const target=actorFor(state,data.targetId),source=data.sourceId?actorFor(state,data.sourceId):null;
  requireGame(target&&(!data.sourceId||source&&source.mapId===target.mapId),'Choose valid creatures in the same scene.',404);
  requireGame(sizeChange && spell || conditions.has(data.condition)&&data.condition!=='grappled','Choose a condition other than tracked Grappled.');
  requireGame(!target.conditionImmunities?.includes(data.condition),'That creature is immune to the condition.',409);
  requireGame(['manual','turn','round','rest'].includes(data.duration) || spell && data.duration === 'spell','Choose a duration.');
  const combat=encounterAt(state,target.mapId);
  const timed=['turn','round'].includes(data.duration);
  requireGame(!timed||combat,'Turn/round durations require an encounter.',409);
  const count=timed||data.duration==='spell'?data.count:0;
  requireGame(data.duration!=='spell'||Number.isInteger(count)&&count>=1&&count<=customSpellDurationLimit,'Choose a spell duration.');
  requireGame(!timed||Number.isInteger(count)&&count>=1&&count<=100,'Choose 1–100 turns or rounds.');
  const anchor=data.anchor==='source'?source:target;
  requireGame(data.duration!=='turn'||anchor&&combat.order.some(t=>t.id===anchor.id),'Choose a participating turn anchor.',409);
  requireGame(!data.concentration||source?.concentration,'Choose a concentrating source.',409);
  requireGame(spell ? canTrackSpellCondition(state) : effects(state).filter(row => !row.spellEffect && !row.spellAreaId).length < 200, 'Too many tracked conditions.', 409);
  const previous=effects(state).find(e=>e.targetId===target.id&&e.condition===data.condition);
  const row={id:randomUUID(),targetId:target.id,sourceId:source?.id??null,mapId:target.mapId,condition:data.condition,duration:data.duration,
    remaining:count,anchorId:data.duration==='turn'?anchor.id:null,manualBefore:previous?.manualBefore??Boolean(target.conditions?.includes(data.condition)),
    ...(data.concentration?{concentration:source.concentration,concentrationId:source.concentrationId??null}:{})};
  effects(state).push(row);
  if (sizeChange) {
    row.sizeChange = sizeChange;
    target.sizeSpell = { id: row.id, mode: sizeChange.mode };
  } else {
    target.conditions = [...new Set([...(target.conditions??[]), row.condition])];
  }
  return row;
}
export function expireEffects(state,{mapId,actorId,rounds=0,end=false,rest=false}={}){
  for(const row of [...effects(state)]){
    if(rest&&row.duration==='rest'&&row.targetId===actorId){removeEffect(state,row.id);continue;}
    if(row.mapId!==mapId)continue;
    if(end&&['turn','round'].includes(row.duration)){removeEffect(state,row.id);continue;}
    if(row.duration==='turn'&&row.anchorId===actorId)row.remaining--;
    if(row.duration==='round'&&rounds)row.remaining-=rounds;
    if(['turn','round'].includes(row.duration)&&row.remaining<=0)removeEffect(state,row.id);
  }
}
export function tickSpellConditions(state, mapId, applies) {
  for (const row of effects(state)) {
    if (row.duration === 'spell' && row.mapId === mapId && applies(row) && --row.remaining <= 0) removeEffect(state, row.id);
  }
}

export function cleanEffects(state,encounterAt){
  for (const actor of state.actors) {
    if (actor.pendingSpellSize) restoreSpellSize(state, actor, actor.pendingSpellSize);
  }
  for(const row of [...effects(state)]){
    const target=actorFor(state,row.targetId),source=actorFor(state,row.sourceId);
    if(!target||row.spellEffect&&(target.deathSaves?.dead||target.hp===0&&target.kind!=='player')||!row.sizeChange&&!target.conditions?.includes(row.condition)||target.conditionImmunities?.includes(row.condition)
      ||target.mapId!==row.mapId||row.sourceId&&(!source||source.mapId!==row.mapId)
      ||row.concentration&&(source?.concentration!==row.concentration||(source.concentrationId??null)!==row.concentrationId||source.hp<=0||source.conditions?.some(c=>['incapacitated','stunned','paralyzed','petrified','unconscious'].includes(c)))
      ||['turn','round'].includes(row.duration)&&!encounterAt(state,row.mapId))removeEffect(state,row.id);
  }
}
const damageTypes=['acid','bludgeoning','cold','fire','force','lightning','necrotic','piercing','poison','psychic','radiant','slashing','thunder'];
export const hazardDefaults=[
  {id:'fall',name:'Falling (10 ft)',dice:'1d6',type:'bludgeoning',save:null},
  {id:'lava',name:'Lava exposure (DM-set severity)',dice:'10d10',type:'fire',save:null},
  {id:'drowning',name:'Drowning / suffocation (manual damage ruling)',dice:'1',type:'untyped',save:null}
];
export function validateHazard(data,requireGame){
  requireGame(typeof data.name==='string'&&data.name.trim().length>=1&&data.name.trim().length<=60,'Enter a hazard name.');
  requireGame(typeof data.dice==='string'&&data.dice.length<=50,'Enter damage dice.');
  let parsed;
  try { parsed = parseDice(data.dice); }
  catch (error) { requireGame(false, error.message); }
  requireGame(parsed.modifier>=0&&parsed.modifier<=2000&&parsed.dice.every(d=>d.sign===1)&&parsed.dice.reduce((n,d)=>n+d.count*d.sides,parsed.modifier)<=2000,'Use nonnegative damage up to 2,000.');
  requireGame([...damageTypes,'untyped'].includes(data.damageType),'Choose a damage type.');
  requireGame(data.save==null||(['str','dex','con','int','wis','cha'].includes(data.save.ability)&&Number.isInteger(data.save.dc)&&data.save.dc>=1&&data.save.dc<=40&&['half','none'].includes(data.save.success)),'Choose a valid saving throw.');
  return {name:data.name.trim(),dice:parsed.expression,type:data.damageType,save:data.save?{ability:data.save.ability,dc:data.save.dc,success:data.save.success}:null};
}
