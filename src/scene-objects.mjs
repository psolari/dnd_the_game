import { itemLight, remainingLightMs } from '../public/light-sources.mjs';
import { propType } from '../public/prop-catalog.mjs';

export function clearSeat(actor) {
  delete actor.seatedAt;
  delete actor.lyingDown;
}

export const TRIGGER_EVENTS = Object.freeze(['use', 'enter', 'leave', 'place', 'sequence']);
export const TRIGGER_RESETS = Object.freeze(['auto', 'once', 'manual']);

const triggerActions = Object.freeze({
  door: ['open', 'close', 'toggle', 'unlock'],
  loot: ['open', 'close', 'toggle', 'unlock'],
  light: ['ignite', 'extinguish', 'toggle'],
  trap: ['arm', 'disarm', 'reset'],
  lever: ['reset'],
  drink: ['reset'],
  consume: ['reset'],
});

export function triggerActionsFor(target) {
  if (!target) return [];
  const interaction = propType(target.type)?.interaction;
  return [...(triggerActions[interaction] ?? []), 'reveal', 'hide', ...(target.mimic?['reveal-mimic']:[])];
}

export function configureTrigger(map, source, input, actors) {
  if (input === null) return null;
  const effects = input?.effects;
  if (!TRIGGER_EVENTS.includes(input?.event) || !TRIGGER_RESETS.includes(input?.reset)
    || !Array.isArray(effects) || effects.length < 1 || effects.length > 8) {
    throw new Error('Choose a trigger event, reset mode, and one to eight effects.');
  }
  let condition;
  if(input.condition!=null){const c=input.condition;const target=map.objects?.find(o=>o.id===c.targetId);if(!target||!['open','locked','lit','armed','on','spent','hidden'].includes(c.field)||typeof c.value!=='boolean')throw new Error('Choose a valid trigger condition.');condition={targetId:c.targetId,field:c.field,value:c.value};}
  return {
    event: input.event, reset: input.reset, ...(condition?{condition}:{}),
    effects: effects.map(effect => {
      const target = [...(map.objects ?? []), ...actors.filter(actor => actor.mapId === map.id && actor.kind !== 'player')]
        .find(candidate => candidate.id === effect?.targetId && candidate.id !== source.id);
      if (!target || !triggerActionsFor(target).includes(effect.action)) throw new Error('Choose a valid target and effect for this trigger.');
      const delay=effect.delay??0;if(!Number.isInteger(delay)||delay<0||delay>20)throw new Error('Use a delay of 0–20 DM steps.');
      return { targetId: target.id, action: effect.action, ...(delay?{delay}:{}) };
    }),
  };
}

export function clearTargetLinks(map, targetId) {
  for (const object of map.objects ?? []) {
    if (object.linkId === targetId) delete object.linkId;
    if(object.placementPuzzle&&object.id===targetId)delete object.placementPuzzle;
    if(object.switchPuzzle?.failureEffects)object.switchPuzzle.failureEffects=object.switchPuzzle.failureEffects.filter(e=>e.targetId!==targetId);
    if(object.switchPuzzle?.order.includes(targetId)){delete object.switchPuzzle;if(object.trigger?.event==='sequence')delete object.trigger;}
    if (!object.trigger) continue;
    if(object.trigger.condition?.targetId===targetId){delete object.trigger;delete object.triggerFired;continue;}
    object.trigger.effects = object.trigger.effects.filter(effect => effect.targetId !== targetId);
    if (!object.trigger.effects.length) {
      delete object.trigger;
      delete object.triggerFired;
    }
  }
}

export function newLight(itemId, { fuelMs, lit = false, hooded = false, rotation = 0, now = Date.now() } = {}) {
  const profile = itemLight(itemId);
  return {
    itemId, lit, hooded, rotation,
    fuelMs: fuelMs ?? (profile?.oil ? 0 : profile?.durationMs ?? 0),
    startedAt: lit ? now : null,
  };
}

export function setLightBurning(light, lit, now = Date.now()) {
  light.fuelMs = remainingLightMs(light, now);
  light.lit = lit;
  light.startedAt = lit ? now : null;
}

export function pruneCarriedLights(actor) {
  const inventory = actor.inventory ?? [];
  if (actor.light && !inventory.includes(actor.light.itemId)) delete actor.light;
  for (const itemId of Object.keys(actor.lightReserves ?? {})) {
    if (!inventory.includes(itemId)) delete actor.lightReserves[itemId];
  }
}

function* timedLights(state) {
  for (const actor of state.actors) if (actor.light?.lit) yield actor;
  for (const actor of state.outOfPlay ?? []) if (actor.light?.lit) yield actor;
  for (const account of Object.values(state.playerAccounts ?? {})) {
    for (const actor of account.inactiveCharacters) if (actor.light?.lit) yield actor;
  }
  for (const map of state.maps) {
    for (const object of map.objects ?? []) if (object.light?.lit) yield object;
  }
}

export function nextLightExpiry(state) {
  let next = Infinity;
  for (const { light } of timedLights(state)) next = Math.min(next, (light.startedAt ?? 0) + light.fuelMs);
  return next;
}

export function expireLights(state, now = Date.now()) {
  let changed = false;
  for (const source of timedLights(state)) {
    if (remainingLightMs(source.light, now) > 0) continue;
    setLightBurning(source.light, false, now);
    if (source.type) source.lit = false;
    else if (!itemLight(source.light.itemId)?.oil) {
      const index = source.inventory?.indexOf(source.light.itemId) ?? -1;
      if (index >= 0) source.inventory.splice(index, 1);
      delete source.light;
    }
    changed = true;
  }
  return changed;
}
