import { randomUUID } from 'node:crypto';

export function configureLock(object,data,requireGame){
  requireGame(['none','key','combination'].includes(data.mode),'Choose a lock mode.');
  if(data.mode==='none'){delete object.specialLock;return;}
  requireGame(typeof data.pickAllowed==='boolean','Choose whether normal lock checks remain available.');
  if(data.mode==='key'){
    requireGame(typeof data.label==='string'&&data.label.trim().length>=1&&data.label.trim().length<=60,'Enter a key name.');
    object.specialLock={mode:'key',keyId:object.specialLock?.mode==='key'?object.specialLock.keyId:randomUUID(),label:data.label.trim(),pickAllowed:data.pickAllowed};
  }else{
    requireGame(typeof data.code==='string'&&data.code.trim().length>=1&&data.code.trim().length<=64,'Enter a combination of 1–64 characters.');
    object.specialLock={mode:'combination',code:data.code.trim(),pickAllowed:data.pickAllowed};
  }
  object.locked=true;object.open=false;
}
export function grantKey(actor,object,requireGame){
  const lock=object.specialLock;
  requireGame(lock?.mode==='key','Choose a keyed lock.',409);
  const keys=actor.keys??=[];
  if(keys.some(k=>k.id===lock.keyId))return false;
  requireGame(keys.length<100,'This character has too many keys.',409);
  keys.push({id:lock.keyId,label:lock.label});
  return true;
}
export function keyMatches(actor,object){return Boolean(object.specialLock?.mode==='key'&&actor?.keys?.some(k=>k.id===object.specialLock.keyId));}
export function trySpecialLock(actor,object,action,code,requireGame){
  const lock=object.specialLock;
  requireGame(object.locked&&lock,'That lock is unavailable.',409);
  if(action==='use-key'){
    requireGame(lock.mode==='key','That lock does not accept a key.',409);
    return keyMatches(actor,object);
  }
  requireGame(action==='combination'&&lock.mode==='combination','That lock does not accept a combination.',409);
  requireGame(typeof code==='string'&&code.length<=64,'Enter a combination of 1–64 characters.');
  return code.trim()===lock.code;
}
export function lockView(object,actor){
  const lock=object.specialLock;
  return lock?{lockMode:lock.mode,canPickLock:lock.pickAllowed,hasKey:keyMatches(actor,object)}:{};
}
export function renewLock(object){
  if(object.specialLock?.mode==='key')object.specialLock.keyId=randomUUID();
}
