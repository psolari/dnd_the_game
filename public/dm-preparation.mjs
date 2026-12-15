// Original fictional suggestions. No external generation or automatic spawning.
const first=['Alden','Mira','Tess','Rowan','Neris','Bram','Elin','Orin','Sable','Dara','Finn','Rhea'];
const last=['Ashbrook','Fenwick','Stonevale','Reed','Briar','Holloway','Thorne','Rook','Cairn','Wren'];
const jobs=['Innkeeper','Cartographer','Farrier','Herbalist','Watchkeeper','Scribe','Ferryman','Tailor','Miller','Courier'];
const traits=['Dry humour; speaks slowly','Curious and easily distracted','Reserved but generous','Enthusiastic storyteller','Practical and cautious','Soft-spoken and determined'];
const looks=['Weathered coat and copper clasp','Braided hair and travel-worn boots','Neatly pressed tunic and ink-stained fingers','Scarred gloves and a faded scarf','Bright vest and a small silver pendant','Plain cloak with carefully mended seams'];
const goals=['Find a missing family keepsake','Save enough to repair their home','Earn the trust of the local community','Learn about a distant town','Keep a promise to an old friend','Find an apprentice'];
const palettes=['#777d96','#92664b','#56785d','#976d80','#a48a50','#64798c'];
export function generateNpc(random=Math.random) {
  const choose=rows=>rows[Math.min(rows.length-1,Math.max(0,Math.floor(random()*rows.length)))];
  return {name:choose(first)+' '+choose(last),occupation:choose(jobs),personality:choose(traits),appearance:choose(looks),
    motivation:choose(goals),bodyColor:choose(palettes),accentColor:choose(palettes),model:'humanoid'};
}
export function npcNotes(npc) {
  return [['Occupation',npc.occupation],['Appearance',npc.appearance],['Personality',npc.personality],['Motivation',npc.motivation]]
    .map(([label,value])=>label+': '+String(value??'').trim()).join('\n');
}
export function makeRecap(events,entries) {
  const lines=['Session recap'];
  if(events.length) lines.push('', 'Events', ...events.map(event=>'- '+event.text));
  if(entries.length) lines.push('', 'Journal', ...entries.filter(entry=>entry.shared===true).map(entry=>'- '+entry.title+': '+entry.body));
  return lines.join('\n').slice(0,4000);
}
export function turnStatus(view) {
  const c=view?.combat;
  if(view?.role!=='player'||!view.characterId||view.characterOutOfPlay)return null;
  const context={mapId:view.mapId,actorId:view.characterId};
  if(!c||!c.activeId)return {...context,key:null,status:null};
  const i=c.order.findIndex(row=>row.id===c.activeId);
  if(i<0)return {...context,key:null,status:null};
  const upcoming=c.order.length>1&&c.order[(i+1)%c.order.length]?.id===view.characterId;
  return {key:[view.mapId,c.turnId??c.round+':'+c.activeId,view.characterId].join('/'),
    status:c.activeId===view.characterId?'now':upcoming?'next':null, mapId:view.mapId,actorId:view.characterId};
}
export function createTurnTracker() {
  let last=null;
  return {reset(){last=null;},update(view) {
    const current=turnStatus(view),previous=last;last=current;
    const changed=Boolean(current&&previous&&current.mapId===previous.mapId&&current.actorId===previous.actorId&&current.key!==previous.key);
    return {status:current?.status??null,notify:changed&&current.status?current.status:null};
  }};
}
