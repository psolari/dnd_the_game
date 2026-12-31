import { validateOverworld } from './overworld.mjs';
import { isPrivatePlayerEntry } from './campaign-journal.mjs';
import { canRotateMechanism, validMechanism, validRopeCheck } from '../public/prop-mechanics.mjs';
import { configureEnvironmentalAttack } from './environmental-attacks.mjs';
import { canConfigureEnvironmentalAttack, canDamageProp, canMoveProp, propTiles } from '../public/prop-catalog.mjs';
import { durabilityConfig, validMoveWeight } from '../public/object-interactions.mjs';
import { validFireWall } from './damaging-spell-areas.mjs';
import { obscurementRadius, spellObscurement } from '../public/spell-area.mjs';
import { SIZE_CATEGORIES } from '../public/creature-size.mjs';
import { customRitualDuration, customSpellAnimations, customSpellConditions, customSpellDurationLimit, customSpellSaveAbilities, customSpellSchools, isCustomSpellId, normalizeCustomSpells } from '../public/custom-spells.mjs';

export function portableState(state){
  const keys=['version','creatureSpaceVersion','name','mapId','maps','actors','outOfPlay','playerAccounts','encounters','combat','log','journal','rollRequests','rollGroups','exploration','dungeonPieces','enemyGroups','tavernGames','timedConditions','spellAreas','hazards','triggerQueue','gamePaused','playerRoofs','musicLibrary','overworld'];
  const s=JSON.parse(JSON.stringify(Object.fromEntries(keys.filter(k=>Object.hasOwn(state,k)).map(k=>[k,state[k]]))));
  s.playerAccounts=Object.fromEntries(Object.entries(s.playerAccounts??{}).map(([id,a])=>[id,{id:a.id,role:a.role,name:a.name,characterId:a.characterId??null,inactiveCharacters:a.inactiveCharacters??[],...(a.removed?{removed:true}:{})}]));
  const privateEntries = new Set((s.journal ?? []).filter(isPrivatePlayerEntry).map(entry => entry.id));
  if (privateEntries.size) {
    s.journal = s.journal.filter(entry => !privateEntries.has(entry.id));
    for (const marker of s.overworld?.markers ?? []) {
      if (privateEntries.has(marker.journalId)) marker.journalId = null;
    }
  }
  return s;
}

export function validatePortableState(s,tiles,check){
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const arr=(v,n)=>Array.isArray(v)&&v.length<=n;
  const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,160}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
  const name=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
  const point=(m,v)=>obj(v)&&Number.isInteger(v.x)&&Number.isInteger(v.y)&&v.x>=0&&v.y>=0&&v.x<m.width&&v.y<m.height;
  let nodes=0;
  function walk(v,depth){
    check(++nodes<=1000000&&depth<=32,'Campaign exceeds structural limits.');
    if(v===null||typeof v==='boolean')return;
    if(typeof v==='number'){check(Number.isFinite(v),'Invalid number.');return;}
    if(typeof v==='string'){check(v.length<=65536,'Campaign string too long.');return;}
    check(typeof v==='object','Invalid value.');
    if(Array.isArray(v)){check(v.length<=100000,'Collection too large.');for(const x of v)walk(x,depth+1);}
    else for(const [k,x] of Object.entries(v)){check(!['__proto__','constructor','prototype'].includes(k)&&k.length<=200,'Unsafe campaign key.');walk(x,depth+1);}
  }
  check(obj(s),'Missing campaign.');walk(s,0);
  const allowed=new Set(['version','creatureSpaceVersion','name','mapId','maps','actors','outOfPlay','playerAccounts','encounters','combat','log','journal','rollRequests','rollGroups','exploration','dungeonPieces','enemyGroups','tavernGames','timedConditions','spellAreas','hazards','triggerQueue','gamePaused','playerRoofs','musicLibrary','overworld']);
  check(Object.keys(s).every(k=>allowed.has(k)),'Unrecognised or private campaign field.');
  check(s.version===1&&name(s.name,120)&&[undefined,1].includes(s.creatureSpaceVersion),'Unsupported save version or invalid name.');
  check(arr(s.maps,24),'Invalid scenes.');
  const maps=new Map();
  for(const m of s.maps){
    check(obj(m)&&id(m.id)&&!maps.has(m.id)&&name(m.name,120),'Invalid or duplicate scene.');
    check(Number.isInteger(m.width)&&Number.isInteger(m.height)&&m.width>=1&&m.height>=1&&m.width<=48&&m.height<=48,'Invalid dimensions.');
    check(arr(m.tiles,48)&&m.tiles.length===m.height&&m.tiles.every(row=>Array.isArray(row)&&row.length===m.width&&row.every(t=>tiles.includes(t))),'Invalid terrain.');
    check(point(m,m.spawn)&&arr(m.objects??[],3000),'Invalid scene spawn or objects.');
    const ids = new Set();
    for (const o of m.objects ?? []) {
      check(obj(o) && id(o.id) && !ids.has(o.id) && name(o.type, 100) && point(m, o), 'Invalid or duplicate scene object.');
      ids.add(o.id);
      if (o.durability !== undefined) {
        try { durabilityConfig(o.durability); }
        catch (error) { check(false, error.message); }
        check(canDamageProp(o) && (o.durability.hp === 0) === (o.destroyed === true), 'Invalid object durability state.');
      }
      check(o.destroyed === undefined || typeof o.destroyed === 'boolean' && (!o.destroyed || o.durability), 'Invalid object destruction state.');
      check(o.movable === undefined || typeof o.movable === 'boolean' && (!o.movable || canMoveProp({ ...o, destroyed: false })),
        'Invalid object movement permission.');
      check(o.moveWeight === undefined || validMoveWeight(o.moveWeight), 'Invalid object weight.');
      check(o.slideId == null || id(o.slideId), 'Invalid object movement stamp.');
      if (o.mechanism !== undefined) check(obj(o.mechanism) && canRotateMechanism(o) && validMechanism(o.mechanism), 'Invalid rotating mechanism.');
      if (o.ropeLink !== undefined) {
        const end = (m.objects ?? []).find(other => other?.id === o.ropeLink?.targetId);
        check(o.type === 'rope-anchor' && end?.type === 'rope-anchor' && end.id !== o.id
          && end.ropeLink?.targetId === o.id && end.ropeLink.dc === o.ropeLink.dc && validRopeCheck(o.ropeLink.dc), 'Invalid rope anchors.');
      }
      if (o.environmentAttack !== undefined) {
        configureEnvironmentalAttack({ ...o.environmentAttack, damageType: o.environmentAttack.type }, check, o);
        check(canConfigureEnvironmentalAttack(o), 'Invalid environmental attack source.');
      }
      check(o.environmentSpent === undefined || Boolean(o.environmentAttack) && typeof o.environmentSpent === 'boolean',
        'Invalid environmental attack state.');
      if (o.durability || o.movable) check(propTiles(o).every(tile => point(m, tile)), 'Object footprint extends beyond this map.');
    }
    check(m.travel?.startedAt==null,'Stop active travel first.');maps.set(m.id,m);
  }
  validateOverworld(s.overworld, s.maps, check);
  check(maps.size ? maps.has(s.mapId) : s.mapId === null,'Missing active scene.');
  check(!s.combat&&(!s.encounters||obj(s.encounters)&&!Object.values(s.encounters).some(Boolean)),'End encounters first.');
  check(arr(s.actors,240)&&arr(s.outOfPlay??[],1000)&&obj(s.playerAccounts??{}),'Invalid actors or accounts.');
  const seen=new Set(),active=new Set(),owned=new Set(),names=new Set();
  function actor(a,placed,playerOnly){
    check(obj(a)&&id(a.id)&&!seen.has(a.id)&&name(a.name,120)&&['player','npc','enemy'].includes(a.kind),'Invalid or duplicate actor.');
    check(!playerOnly||a.kind==='player','Stored character must be a player.');
    check(maps.has(a.mapId)&&(!placed||point(maps.get(a.mapId),a)),'Invalid actor scene or position.');
    check(Number.isFinite(a.hp)&&Number.isFinite(a.maxHp)&&a.hp>=0&&a.maxHp>=1&&a.hp<=a.maxHp&&!a.shortRest?.pendingDie,'Invalid HP or pending rest dice.');
    if (a.customSpellDefinitions !== undefined) {
      try { a.customSpellDefinitions = normalizeCustomSpells(a.customSpellDefinitions); }
      catch (error) { check(false, error.message); }
    }
    const spellIds = new Set(a.customSpellDefinitions?.map(spell => spell.id));
    for (const list of [a.knownSpellIds, a.spellIds]) {
      check(list == null || Array.isArray(list) && list.every(id => !isCustomSpellId(id) || spellIds.has(id)),
        'Custom spell list references an unknown definition.');
    }
    if (a.companionOwnerId !== undefined || a.companionFollow !== undefined || a.companionExpiresAt !== undefined) {
      check(placed === true && a.kind !== 'player' && (a.companionOwnerId === undefined || id(a.companionOwnerId))
        && (a.companionFollow === undefined || typeof a.companionFollow === 'boolean' && a.companionOwnerId)
        && (a.companionExpiresAt === undefined || Number.isSafeInteger(a.companionExpiresAt) && a.companionExpiresAt > 0),
      'Invalid companion assignment or duration.');
    }
    if (a.ghostSpectator !== undefined) {
      const grant = a.ghostSpectator;
      check(placed === true && a.kind === 'player' && a.hp === 0 && a.deathSaves?.dead === true
        && obj(grant) && grant.mapId === a.mapId && id(grant.witnessId) && grant.witnessId !== a.id,
      'Invalid ghost spectator grant.');
    }
    check(a.bodyMovable === undefined || typeof a.bodyMovable === 'boolean', 'Invalid body movement permission.');
    check(a.bodyWeight === undefined || validMoveWeight(a.bodyWeight), 'Invalid body weight.');
    if (a.partyFollow !== undefined) {
      check(placed === true && a.kind === 'player' && obj(a.partyFollow) && id(a.partyFollow.leaderId) && a.partyFollow.mapId === a.mapId
        && ['following', 'waiting', 'blocked'].includes(a.partyFollow.status), 'Invalid party follow setting.');
    }
    if (a.sizeSpell !== undefined) {
      check(placed && obj(a.sizeSpell) && id(a.sizeSpell.id) && ['enlarge', 'reduce'].includes(a.sizeSpell.mode)
        && s.timedConditions?.some(row => row?.id === a.sizeSpell.id && row.targetId === a.id
          && row.sizeChange?.mode === a.sizeSpell.mode), 'Invalid creature size effect.');
    }
    check(a.pendingSpellSize === undefined || SIZE_CATEGORIES.includes(a.pendingSpellSize), 'Invalid pending size.');
    if (a.spellRitual !== undefined) {
      const ritual = a.spellRitual;
      check(placed === true && obj(ritual) && id(ritual.id) && ritual.id === a.concentrationId
        && ritual.mapId === a.mapId && a.hp > 0 && a.customSpellDefinitions?.some(spell => spell.id === ritual.spellId
          && spell.ritual && a.concentration === `Ritual · ${spell.name}`)
        && (a.knownSpellIds?.includes(ritual.spellId) || a.spellIds?.includes(ritual.spellId))
        && Number.isSafeInteger(ritual.startedAt) && Number.isSafeInteger(ritual.readyAt)
        && ritual.startedAt > 0 && ritual.readyAt >= ritual.startedAt && ritual.readyAt <= ritual.startedAt + customRitualDuration,
      'Invalid pending ritual.');
    }
    seen.add(a.id);if(a.kind==='player'&&placed!==null)active.add(a.id);
  }
  for(const a of s.actors)actor(a,true,false);
  for(const a of s.outOfPlay??[])actor(a,false,true);
  const accounts=Object.entries(s.playerAccounts??{});check(accounts.length<=128,'Too many player accounts.');
  for(const [k,a] of accounts){
    check(obj(a)&&id(k)&&k===a.id&&a.role==='player'&&name(a.name,40)&&Object.keys(a).every(x=>['id','role','name','characterId','inactiveCharacters','removed'].includes(x)),'Invalid account.');
    const normalized=a.name.normalize('NFKC').trim().toLowerCase();check(!names.has(normalized),'Duplicate player name.');names.add(normalized);
    check(a.characterId==null||active.has(a.characterId)&&!owned.has(a.characterId),'Invalid character ownership.');
    if(a.characterId!=null)owned.add(a.characterId);
    check(arr(a.inactiveCharacters,1000),'Invalid inactive characters.');for(const c of a.inactiveCharacters)actor(c,null,true);
  }
  const possibleOwners = new Set([...s.actors, ...(s.outOfPlay ?? []),
    ...accounts.flatMap(([, account]) => account.inactiveCharacters)].filter(actor => actor.kind === 'player').map(actor => actor.id));
  check(s.actors.every(actor => !actor.companionOwnerId || possibleOwners.has(actor.companionOwnerId)), 'Invalid companion owner.');
  const party = new Map(s.actors.filter(a => a.kind === 'player' && a.hp > 0).map(a => [a.id, a]));
  for (const actor of s.actors.filter(a => a.partyFollow)) {
    const visited = new Set([actor.id]);
    for (let next = actor; next.partyFollow;) {
      const leader = party.get(next.partyFollow.leaderId);
      check(actor.hp > 0 && leader?.mapId === actor.mapId && !visited.has(leader.id), 'Invalid party follow route.');
      visited.add(leader.id);
      next = leader;
    }
  }
  check(seen.size<=1500&&[...active].every(x=>owned.has(x)),'Invalid or unowned player character.');
  for(const key of ['log','journal','rollRequests','dungeonPieces','enemyGroups','tavernGames','timedConditions','hazards','triggerQueue','musicLibrary'])if(s[key]!==undefined)check(arr(s[key],key==='musicLibrary'?64:5000),'Invalid '+key);
  check(!(s.rollRequests??[]).some(r=>r?.review),'Resolve roll reviews first.');
  check(s.spellAreas === undefined || arr(s.spellAreas, 128), 'Invalid spell areas.');
  const areas = new Map();
  for (const area of s.spellAreas ?? []) {
    const map = maps.get(area?.mapId);
    const web = area?.spellId === 'web';
    const custom = area?.custom;
    const fireWall = area?.spellId === 'wall-of-fire';
    const guardians = area?.spellId === 'spirit-guardians';
    const obscuring = spellObscurement(area?.spellId);
    const volume = area?.obscurement;
    const duration = obscuring?.duration ?? (guardians ? 100 : web || custom ? customSpellDurationLimit : 10);
    const maxCells = custom ? 600 : web || fireWall ? 64 : 4;
    check(obj(area) && id(area.id) && !areas.has(area.id) && map && !map.travel && id(area.sourceId)
      && (web || obscuring || fireWall || guardians ? id(area.concentrationId) : custom
        ? isCustomSpellId(area.spellId) && (area.concentrationId === undefined || id(area.concentrationId))
        : area.spellId === 'grease')
      && Number.isInteger(area.remaining) && area.remaining >= 1 && area.remaining <= duration
      && (area.slot === undefined && !custom && !obscuring && !fireWall && !guardians || Number.isInteger(area.slot)
        && area.slot >= (custom ? 0 : fireWall ? 4 : guardians ? 3 : web || area.spellId === 'darkness' ? 2 : 1) && area.slot <= 9)
      && Number.isFinite(area.saveDc) && arr(area.cells, maxCells) && (obscuring || guardians ? area.cells.length === 0 : area.cells.length > 0)
      && (area.checked === undefined || arr(area.checked, 240) && area.checked.every(id) && id(area.turnId))
      && area.cells.every(cell => point(map, cell) && Number.isInteger(cell.elevation)
        && (cell.fire === undefined || web && obj(cell.fire) && (cell.fire.anchorId === null || id(cell.fire.anchorId)))), 'Invalid spell area.');
    check(fireWall ? !custom && validFireWall(area.wall, map) : area.wall === undefined, 'Invalid Wall of Fire layout.');
    check(guardians ? !custom && obj(area.guardians) && ['radiant', 'necrotic'].includes(area.guardians.damageType)
      && arr(area.guardians.exempt, 240) && area.guardians.exempt.every(id)
      && new Set(area.guardians.exempt).size === area.guardians.exempt.length
      : area.guardians === undefined, 'Invalid Spirit Guardians area.');
    if (guardians || fireWall) {
      const source = s.actors.find(actor => actor.id === area.sourceId);
      check(source?.concentrationId === area.concentrationId && (!guardians || source.mapId === map.id)
        && (area.damaged === undefined || arr(area.damaged, 240) && area.damaged.every(id) && id(area.damageTurnId)),
      'Invalid damaging spell area.');
    }
    if (obscuring) {
      const source = s.actors.find(actor => actor.id === area.sourceId);
      check(!custom && point(map, volume) && Number.isInteger(volume.elevation)
        && volume.elevation >= -20 && volume.elevation <= 100
        && volume.radius === obscurementRadius(area.spellId, area.slot)
        && source?.concentrationId === area.concentrationId && source.concentration === obscuring.name
        && !['wall', 'tree', 'void', 'unseen'].includes(map.tiles[volume.y][volume.x]), 'Invalid obscuring spell volume.');
    } else check(volume === undefined, 'Invalid obscuring spell volume.');
    if (custom !== undefined) {
      check(obj(custom) && name(custom.name, 60) && typeof custom.difficult === 'boolean'
        && customSpellAnimations.includes(custom.animation) && customSpellSchools.includes(custom.school)
        && (custom.difficult || custom.condition) && (custom.condition === undefined && custom.save === undefined
          || customSpellConditions.includes(custom.condition) && customSpellSaveAbilities.includes(custom.save)), 'Invalid custom spell area.');
    }
    areas.set(area.id, area);
  }
  for (const effect of s.timedConditions ?? []) {
    if (effect?.spellAreaId) {
      const area = areas.get(effect.spellAreaId);
      check(area && effect.condition === (area.custom?.condition ?? (area.spellId === 'web' ? 'restrained' : undefined))
        && typeof effect.condition === 'string' && effect.duration === 'manual' && seen.has(effect.targetId)
        && (!area.custom || effect.spellEffect?.id === area.spellId), 'Invalid spell restraint.');
    }
    if (effect?.sizeChange !== undefined) {
      const { sizeChange, spellEffect } = effect;
      const source = s.actors.find(actor => actor.id === effect.sourceId);
      const target = s.actors.find(actor => actor.id === effect.targetId);
      check(obj(sizeChange) && ['enlarge', 'reduce'].includes(sizeChange.mode)
        && SIZE_CATEGORIES.includes(sizeChange.original) && SIZE_CATEGORIES.includes(sizeChange.size)
        && typeof sizeChange.unwilling === 'boolean'
        && effect.condition === (sizeChange.mode === 'enlarge' ? 'enlarged' : 'reduced')
        && effect.duration === 'spell' && Number.isInteger(effect.remaining) && effect.remaining >= 1 && effect.remaining <= 10
        && spellEffect?.id === 'enlarge-reduce' && name(spellEffect.name, 60)
        && Number.isInteger(spellEffect.slot) && spellEffect.slot >= 2 && spellEffect.slot <= 9
        && id(effect.id) && id(effect.concentrationId) && source?.concentrationId === effect.concentrationId
        && source.concentration === effect.concentration && source.mapId === effect.mapId && target?.mapId === effect.mapId
        && target.sizeSpell?.id === effect.id && target.sizeSpell.mode === sizeChange.mode, 'Invalid size spell effect.');
      continue;
    }
    if (effect?.duration === 'spell' || effect?.spellEffect !== undefined) {
      const spell = effect.spellEffect;
      const zone = effect.spellAreaId && areas.get(effect.spellAreaId);
      check(obj(spell) && isCustomSpellId(spell.id) && name(spell.name, 60)
        && Number.isInteger(spell.slot) && spell.slot >= 0 && spell.slot <= 9
        && id(effect.id) && seen.has(effect.targetId) && maps.has(effect.mapId) && customSpellConditions.includes(effect.condition)
        && (zone ? zone.spellId === spell.id && zone.mapId === effect.mapId
          : effect.duration === 'spell' && seen.has(effect.sourceId) && Number.isInteger(effect.remaining)
            && effect.remaining >= 1 && effect.remaining <= customSpellDurationLimit), 'Invalid custom spell condition.');
    }
  }
  const tracks=new Set();
  for(const t of s.musicLibrary??[]){
    check(obj(t)&&typeof t.id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(t.id)&&!tracks.has(t.id)&&name(t.name,80)&&['.mp3','.ogg','.opus','.wav','.m4a','.flac'].includes(t.extension)&&Object.keys(t).every(k=>['id','name','extension'].includes(k)),'Invalid music metadata.');
    tracks.add(t.id);
  }
  return s;
}
