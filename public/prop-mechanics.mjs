import { elevationAt } from './map-geometry.mjs';

export const ROPE_MAX_FEET = 30;

export function ropeSpan(map, from, to) {
  const dx = Math.abs(from.x - to.x);
  const dy = Math.abs(from.y - to.y);
  const rise = Math.abs(elevationAt(map, from.x, from.y) - elevationAt(map, to.x, to.y));
  const feet = Math.max(dx, dy, rise) * 5;
  if (!feet || feet > ROPE_MAX_FEET) return null;
  if (rise) return dx + dy === 1 ? { mode: 'climb', feet } : null;
  return !dx || !dy || dx === dy ? { mode: 'cross', feet } : null;
}

export function validRopeCheck(dc) {
  return dc == null || Number.isInteger(dc) && dc >= 1 && dc <= 40;
}

export function canRotateMechanism(object) {
  return ['statue', 'pillar', 'rotary-dial'].includes(object.type) && !object.illusion && !object.mimic;
}

export function isPuzzleSwitch(object) {
  return object.type === 'lever' || Boolean(object.mechanism);
}

export function validMechanism({ steps, start, activation, position } = {}) {
  return Number.isInteger(steps) && steps >= 2 && steps <= 8
    && [start, activation, position].every(value => Number.isInteger(value) && value >= 0 && value < steps);
}
