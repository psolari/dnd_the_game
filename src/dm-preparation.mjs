import { randomUUID } from 'node:crypto';
import { storeyOf, storeysOf } from '../public/storeys.mjs';
import { renewLock } from './special-locks.mjs';

// Copy a static floor group without actors, exploration, journal, combat or undo history.
export function duplicateScene(state, sourceId, name, requireGame, makeId = randomUUID) {
  const source = state.maps.find(map => map.id === sourceId);
  requireGame(source, 'Choose a scene to duplicate.', 404);
  const floors = storeysOf(state.maps, source);
  requireGame(floors.length && !floors.some(map => map.travel), 'Duplicate a static scene; scrolling travel routes must be created separately.', 409);
  requireGame(state.maps.length + floors.length <= 24, 'The duplicate would exceed the 24-map limit.', 409);
  requireGame(typeof name === 'string' && name.trim().length >= 1 && name.trim().length <= 64, 'Enter a scene name of 1–64 characters.');
  const mapIds = new Map(floors.map(map => [map.id, makeId()]));
  const objectIds = new Map(floors.flatMap(map => (map.objects ?? []).map(object => [object.id, makeId()])));
  const newRoot = mapIds.get(storeyOf(source).rootId);
  requireGame(newRoot, 'The original floor group has no ground floor.', 409);
  const copies = floors.map(original => {
    const map = structuredClone(original);
    map.id = mapIds.get(original.id);
    const level = storeyOf(original).level;
    const suffix = level === 0 ? '' : level < 0 ? ' · Basement ' + -level : ' · Floor ' + (level + 1);
    map.name = name.trim().slice(0,64-suffix.length) + suffix;
    if (original.storey || floors.length > 1) map.storey = { rootId: newRoot, level };
    const localIds = new Set((original.objects ?? []).map(object => object.id));
    for (const object of map.objects ?? []) {
      object.id = objectIds.get(object.id);
      renewLock(object);
      if (object.ropeLink) {
        const end = objectIds.get(object.ropeLink.targetId);
        if (end) object.ropeLink.targetId = end;
        else delete object.ropeLink;
      }
      if(object.trigger?.condition){if(localIds.has(object.trigger.condition.targetId))object.trigger.condition.targetId=objectIds.get(object.trigger.condition.targetId);else delete object.trigger;}
      if(object.switchPuzzle){if(object.switchPuzzle.order.every(id=>localIds.has(id))){object.switchPuzzle.order=object.switchPuzzle.order.map(id=>objectIds.get(id));object.switchPuzzle.failureEffects=(object.switchPuzzle.failureEffects??[]).filter(e=>localIds.has(e.targetId)).map(e=>({...e,targetId:objectIds.get(e.targetId)}));}else {delete object.switchPuzzle;if(object.trigger?.event==='sequence')delete object.trigger;}}
      if (object.linkId) {
        if (localIds.has(object.linkId)) object.linkId = objectIds.get(object.linkId);
        else delete object.linkId;
      }
      if (object.trigger?.effects) {
        object.trigger.effects = object.trigger.effects.filter(effect => localIds.has(effect.targetId))
          .map(effect => ({ ...effect, targetId: objectIds.get(effect.targetId) }));
        if (!object.trigger.effects.length) { delete object.trigger; delete object.triggerFired; }
      }
      if (object.targetMapId) {
        if (mapIds.has(object.targetMapId)) {
          const destination = floors.find(floor => floor.id === object.targetMapId);
          object.targetMapId = mapIds.get(object.targetMapId);
          if (object.targetStairId) {
            if (destination.objects?.some(stair => stair.id === object.targetStairId)) object.targetStairId = objectIds.get(object.targetStairId);
            else { delete object.targetMapId; delete object.targetStairId; delete object.targetPoint; }
          }
        } else { delete object.targetMapId; delete object.targetStairId; delete object.targetPoint; }
      }
      if (object.light?.startedAt != null) { object.light.startedAt = null; object.lit = false; }
    }
    if (map.soundscape) {
      map.soundscape.layers = [];
      map.soundscape.emitters = (map.soundscape.emitters ?? []).flatMap(emitter => {
        const target = emitter.target;
        if (target?.objectId && !localIds.has(target.objectId)) return [];
        return [{ ...emitter, id: makeId(), startedAt: null,
          target: target?.objectId ? { ...target, objectId: objectIds.get(target.objectId) } : target }];
      });
    }
    return map;
  });
  state.maps.push(...copies);
  return { id: mapIds.get(source.id), count: copies.length };
}

export function recapHistory(state) {
  // Omit private and audience-limited events rather than widening an audience.
  return (state.log ?? []).filter(entry => !entry.dmOnly && !entry.privateTo
    && !entry.playerPrivateRoll && !entry.audience && !entry.areaResults
    && typeof entry.text === 'string' && ['system','combat','magic','chat','dice'].includes(entry.kind))
    .map(({id,text,kind,mapId})=>({id,text,kind,mapId}));
}

export function pauseAllows(session, paused, action) {
  return !paused || session.role === 'dm' || action === 'chat';
}
