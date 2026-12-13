import { ELEVATION_MAX, elevationAt } from './map-geometry.mjs';

export const FLIGHT_STEP_FEET = 5;
export const MAX_FLIGHT_LEVEL = ELEVATION_MAX + 12;

export const isAirborne = point => Number.isInteger(point?.altitude);

export function flightSpeed(actor) {
  const speed = actor?.flySpeed ?? actor?.speeds?.fly;
  return Number.isFinite(speed) && speed > 0 ? speed : 0;
}

export function actorLevel(map, point) {
  return isAirborne(point) ? point.altitude : elevationAt(map, point.x, point.y);
}

export function actorPosition(actor) {
  const { x, y, altitude } = actor;
  return isAirborne(actor) ? { x, y, altitude } : { x, y };
}

export function flightHeight(map, actor) {
  return isAirborne(actor) ? (actor.altitude - elevationAt(map, actor.x, actor.y)) * FLIGHT_STEP_FEET : 0;
}
