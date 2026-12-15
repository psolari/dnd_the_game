import { SIZE_CATEGORIES, sizeCategory, gridWidth, spacesOverlap } from '../public/creature-size.mjs';
import { actorLevel, isAirborne } from '../public/flight.mjs';

export function sizeRank(actor) { return SIZE_CATEGORIES.indexOf(sizeCategory(actor.size) ?? 'Medium'); }
export function canGrappleSize(source, target) { return sizeRank(target) <= sizeRank(source) + 1; }
export function grappleDC(actor) { return 8 + Math.floor(((actor.abilities?.str ?? 10) - 10) / 2) + (actor.proficiency ?? 2); }
export function dragExtra(source, target) { return sizeRank(target) === 0 || sizeRank(source) - sizeRank(target) >= 2 ? 0 : 5; }
export function heldCreature(state, source) { return state.actors.find(actor => actor.grapple?.sourceId === source.id); }
export function clearGrapple(actor) {
  if (!actor.grapple) return false;
  delete actor.grapple;
  actor.conditions = (actor.conditions ?? []).filter(condition => condition !== 'grappled');
  return true;
}
export function applyGrapple(target, source) {
  target.grapple = { sourceId: source.id, dc: grappleDC(source) };
  target.conditions = [...new Set([...(target.conditions ?? []), 'grappled'])];
}
export function freeHand(actor) {
  return !actor.shieldId || !actor.weaponId || actor.weaponId === 'unarmed-strike';
}
export function cleanGrapples(state, { distance, incapacitated }) {
  for (const actor of state.actors) {
    if (!actor.grapple) continue;
    const source = state.actors.find(other => other.id === actor.grapple.sourceId);
    const map = state.maps.find(map => map.id === actor.mapId);
    if (!source || !map || source.mapId !== actor.mapId || source.hp <= 0 || incapacitated(source)
      || actor.deathSaves?.dead || !actor.conditions?.includes('grappled') || actor.conditionImmunities?.includes('grappled')
      || !canGrappleSize(source, actor) || !freeHand(source) || isAirborne(source) || isAirborne(actor)
      || distance(map, source, actor) > 5 || spacesOverlap(source, actor)) clearGrapple(actor);
  }
}
// Push direction is calculated from footprint centres, not anchor squares.
export function pushPoint(source, target) {
  const dx = target.x + gridWidth(target)/2 - source.x - gridWidth(source)/2;
  const dy = target.y + gridWidth(target)/2 - source.y - gridWidth(source)/2;
  const angle = Math.round(Math.atan2(dy, dx)/(Math.PI/4))*Math.PI/4;
  return { x: target.x + Math.round(Math.cos(angle)), y: target.y + Math.round(Math.sin(angle)) };
}
export function dragPoint(map, source, target, destination) {
  if (isAirborne(source) || isAirborne(target) || isAirborne(destination)) return null;
  const point = { x: target.x + destination.x-source.x, y: target.y + destination.y-source.y, size: target.size };
  if (spacesOverlap({ ...source, ...destination },point)) return null;
  // Carrying across different elevations is not simulated: use DM relocation.
  if (actorLevel(map,source)!==actorLevel(map,destination) || actorLevel(map,target)!==actorLevel(map,point)) return null;
  return point;
}
