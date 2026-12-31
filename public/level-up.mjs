import { fixedHitDie } from './starting-hp.mjs';

export function levelGain(original, next) {
  const old=original.classLevels??[{classId:original.classId,level:original.level,subclassName:original.subclassName??''}];
  if(!Array.isArray(next)||next.length<old.length||next.length>old.length+1||new Set(next.map(c=>c.classId)).size!==next.length)return null;
  let gained=null;
  for(let i=0;i<next.length;i++){
    const row=next[i],previous=old[i];
    if(!row||typeof row.classId!=='string'||!Number.isInteger(row.level)||row.level<1||row.level>20)return null;
    if(previous&&row.classId!==previous.classId)return null;
    if(previous?.subclassName&&row.subclassName!==previous.subclassName)return null;
    const delta=row.level-(previous?.level??0);
    if(delta<0||delta>1||delta&&gained)return null;
    if(delta)gained=row.classId;
  }
  if(!gained||next.reduce((sum,c)=>sum+c.level,0)>20)return null;
  return gained;
}
export function fixedLevelHp(actor,classDefinition,con=actor.abilities?.con??10){
  const oldCon=Math.floor(((actor.abilities?.con??10)-10)/2),newCon=Math.floor((con-10)/2);
  const increase=Math.max(1,fixedHitDie(classDefinition.hitDie)+newCon)+(actor.ancestryId==='dwarf'?1:0)+(actor.level??1)*(newCon-oldCon);
  const maxHp=Math.max(1,Math.min(2000,actor.maxHp+increase));
  return {maxHp,hp:actor.hp===0?0:Math.max(1,Math.min(maxHp,actor.hp+maxHp-actor.maxHp))};
}
