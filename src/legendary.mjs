export function configureLegendary(actor,data,check){
  check(actor.kind!=='player','Choose a DM-controlled creature.');
  if(data.enabled===false){delete actor.legendary;return;}
  const whole=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  check(whole(data.actions,10)&&whole(data.resistances,10),'Choose budgets from 0 to 10.');
  check(Array.isArray(data.options)&&data.options.length<=8,'Choose up to eight legendary action options.');
  const validName=s=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=80;
  check(data.options.every(o=>o&&validName(o.name)&&Number.isInteger(o.cost)&&o.cost>=1&&o.cost<=data.actions),'Action names and costs must fit the budget.');
  check(new Set(data.options.map(o=>o.name.trim().toLowerCase())).size===data.options.length,'Use distinct action names.');
  check(!data.actions||data.options.length>0,'Configure at least one action when a budget is enabled.');
  check(data.lair===''||validName(data.lair),'Enter a lair action name (up to 80 characters).');
  actor.legendary={actions:data.actions,remaining:data.actions,resistances:data.resistances,resistanceRemaining:data.resistances,
    options:data.options.map(o=>({name:o.name.trim(),cost:o.cost})),lair:data.lair.trim()};
}

export function openLegendaryWindow(state,combat,actor,round,index){
  const previous=combat.order.find(t=>t.id===combat.activeId);
  const current=combat.order[index];
  const previousRound=combat.round;
  const participants=state.actors.filter(a=>a.mapId===actor.mapId&&a.legendary&&combat.order.some(t=>t.id===a.id));
  const budgets=Object.fromEntries(participants.filter(a=>a.id!==previous?.id).map(a=>[a.id,a.legendary.remaining]));
  let lairRound=null;
  // Initiative count 20 loses ties. On wrap, the old round's slot is reached
  // if every remaining turn was initiative 20 or higher.
  if(!previous){if(current.initiative<20)lairRound=round;}
  else if(round===previousRound&&previous.initiative>=20&&current.initiative<20)lairRound=round;
  else if(round>previousRound){
    if(previous.initiative>=20)lairRound=previousRound;
    else if(current.initiative<20)lairRound=round;
  }
  if(lairRound!=null&&(combat.legendaryLairRound??0)>=lairRound)lairRound=null;
  if(lairRound!=null)combat.legendaryLairRound=lairRound;
  combat.legendaryWindow={endedId:previous?.id??null,budgets,used:[],lairRound,lairUsed:[]};
  if(actor.legendary)actor.legendary.remaining=actor.legendary.actions;
}

export function spendLegendary(actor,combat,data,check,incapacitated){
  const c=actor.legendary;
  check(c&&actor.kind!=='player','Creature has no legendary configuration.',409);
  check(data.confirm===true,'Confirm the DM-adjudicated outcome.',409);
  if(data.type==='legendaryResistance'){
    check(actor.hp>0,'Creature is at 0 HP.',409);
    check(data.failedSave===true&&c.resistanceRemaining>0,'Confirm a failed saving throw and an available resistance.',409);
    c.resistanceRemaining--;
    return 'uses Legendary Resistance (DM rules the failed save a success).';
  }
  check(combat&&!combat.reaction&&combat.order.some(t=>t.id===actor.id),'Choose an encounter participant without a pending reaction.',409);
  check(actor.hp>0&&!incapacitated(actor),'Creature cannot take actions.',409);
  const w=combat.legendaryWindow;
  check(w&&data.turnId===combat.turnId,'That timing window has closed.',409);
  if(data.type==='legendaryAction'){
    check(w.endedId&&w.endedId!==actor.id&&!w.used.includes(actor.id),'Use only one legendary action after another creature’s turn.',409);
    const option=c.options.find(o=>o.name===data.option);
    const budget=w.budgets[actor.id]??0;
    check(option&&budget>=option.cost&&(combat.activeId===actor.id||c.remaining>=option.cost),'Not enough legendary actions remaining.',409);
    w.budgets[actor.id]-=option.cost;
    if(combat.activeId!==actor.id)c.remaining-=option.cost;
    w.used.push(actor.id);
    return 'uses legendary action: '+option.name+'.';
  }
  check(data.type==='lairAction'&&c.lair&&w.lairRound!=null&&!w.lairUsed.includes(actor.id),'Lair action unavailable; wait for initiative count 20.',409);
  w.lairUsed.push(actor.id);
  return 'uses lair action: '+c.lair+'.';
}

export function resetLegendary(actor){if(actor.legendary){actor.legendary.remaining=actor.legendary.actions;actor.legendary.resistanceRemaining=actor.legendary.resistances;}}
