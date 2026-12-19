import { spaceTiles, gridWidth } from '../public/creature-size.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { swimmingAt } from '../public/swimming.mjs';
import { describeAirspace } from './airspace.mjs';
import { movementCost } from './maps.mjs';

export function jumpPlan(map, actor, destination, { running, high, override }) {
  const from = { x: actor.x, y: actor.y };
  const dx = destination.x - from.x, dy = destination.y - from.y;
  const tiles = Math.max(Math.abs(dx), Math.abs(dy));
  const feet = tiles * 5;
  const start = elevationAt(map, from.x, from.y), end = elevationAt(map, destination.x, destination.y);
  const rise = (end - start) * 5;
  const strength = actor.abilities?.str ?? 10;
  const highFeet = Math.max(0, 3 + Math.floor((strength - 10) / 2)) / (running ? 1 : 2);
  const longFeet = strength / (running ? 1 : 2);
  if (!tiles || swimmingAt(map, actor)) return { reason: 'Jump from solid ground to a different tile.' };
  if (high && (tiles > 1 || rise <= 0)) return { reason: 'Choose an adjacent higher tile for a high jump.' };
  if (!override && (high ? rise > highFeet : feet > longFeet || rise > highFeet)) {
    return { reason: `A ${running ? 'running' : 'standing'} ${high ? 'high' : 'long'} jump reaches ${high ? highFeet : longFeet} ft.` };
  }
  if (rise < -5 && !override) return { reason: 'Choose a landing no more than 5 ft below you or ask the DM to adjudicate the drop.' };
  const arc = Math.max(.32, high ? .45 : Math.min(.95, highFeet / 5), override ? .85 : 0);
  const clearance = describeAirspace(map).jumpClearance;
  let obstacle = false;
  const samples = Math.max(8, tiles * 8);
  let previous = from;
  const blocked = (anchor, foot) => spaceTiles({ ...anchor, size: actor.size })
    .some(tile => clearance(tile.x, tile.y, foot, foot + headroom) === 'blocked');
  const headroom = Math.min(2.2, .68 + .27 * gridWidth(actor));
  for (let step = 1; step < samples; step++) {
    const t = step / samples;
    const anchor = { x: Math.round(from.x + dx * t), y: Math.round(from.y + dy * t), size: actor.size };
    const foot = start + (end - start) * (high ? 1 - (1 - t) ** 3 : t) + 4 * arc * t * (1 - t);
    if (anchor.x !== previous.x && anchor.y !== previous.y
      && blocked({ x: anchor.x, y: previous.y }, foot) && blocked({ x: previous.x, y: anchor.y }, foot)) {
      return { reason: 'An obstacle or ceiling blocks that jump.' };
    }
    previous = anchor;
    for (const tile of spaceTiles(anchor)) {
      const result = clearance(tile.x, tile.y, foot, foot + headroom);
      if (result === 'blocked') return { reason: 'An obstacle or ceiling blocks that jump.' };
      obstacle ||= result === 'obstacle';
    }
  }
  const difficultLanding = spaceTiles({ ...destination, size: actor.size }).some(tile => movementCost(map, tile.x, tile.y) > 5);
  return { from, to: destination, feet: Math.max(feet, high ? rise : 0), arc, obstacle, difficultLanding };
}
