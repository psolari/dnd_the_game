import { itemLight, remainingLightMs } from '../public/light-sources.mjs';
import { propType } from '../public/prop-catalog.mjs';

export function clearSeat(actor) {
  delete actor.seatedAt;
  delete actor.lyingDown;
}

export { TRIGGER_EVENTS, TRIGGER_RESETS, triggerActionsFor, configureTrigger } from '../public/trigger-schema.mjs';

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
