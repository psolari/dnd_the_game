import { actorPosition } from './flight.mjs';

const minute = 60_000;
const hours = hours => hours * 60 * minute;
const flame = '#ffb45f';
const oily = { durationMs: hours(6), oil: true, color: flame };
const carried = Object.freeze({
  candle: { bright: 5, dim: 10, durationMs: hours(1), color: flame },
  torch: { bright: 20, dim: 40, durationMs: hours(1), color: flame },
  lamp: { ...oily, bright: 15, dim: 45 },
  'lantern-hooded': { ...oily, bright: 30, dim: 60, hood: true },
  'lantern-bullseye': { ...oily, bright: 60, dim: 120, cone: 2 * Math.atan(.5) * (180 / Math.PI) },
  'lantern-of-revealing': { ...oily, bright: 30, dim: 60, hood: true, revealsInvisible: true },
});

const propItems = Object.freeze({
  candle: 'candle', torch: 'torch', lamp: 'lamp', lantern: 'lantern-hooded',
  'bullseye-lantern': 'lantern-bullseye', 'revealing-lantern': 'lantern-of-revealing',
});
const itemProps = Object.fromEntries(Object.entries(propItems).map(([prop, item]) => [item, prop]));
// The rules give no universal radius for these fixtures. These are scene defaults.
const fixtures = Object.freeze({
  campfire: { bright: 20, dim: 40, color: '#ff9a54' },
  brazier: { bright: 20, dim: 40, color: flame },
  'magic-crystal': { bright: 10, dim: 25, color: '#9daaff' },
});

export function itemLight(id) {
  return Object.hasOwn(carried, id) ? carried[id] : undefined;
}

export function lightItemForProp(id) {
  return Object.hasOwn(propItems, id) ? propItems[id] : undefined;
}

export function lightPropForItem(id) {
  return Object.hasOwn(itemProps, id) ? itemProps[id] : undefined;
}

export function remainingLightMs(light, now = Date.now()) {
  if (!light || typeof light.fuelMs !== 'number') return 0;
  const elapsed = light.lit && Number.isFinite(light.startedAt) ? Math.max(0, now - light.startedAt) : 0;
  return Math.max(0, light.fuelMs - elapsed);
}

export function fuelTimeLabel(milliseconds) {
  const minutes = Math.ceil(Math.max(0, milliseconds) / minute);
  if (!minutes) return 'Empty';
  if (minutes < 60) return `${minutes} min left`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m left`;
}

const coneDirections = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

export function inLightCone(source, x, y) {
  if (!source.cone) return true;
  const dx = x - source.x;
  const dy = y - source.y;
  const [fx, fy] = coneDirections[((Math.round((source.rotation ?? 0) * 2) % 8) + 8) % 8];
  const forward = dx * fx + dy * fy;
  const side = dx * fy - dy * fx;
  return forward >= 0 && Math.abs(side) <= forward / 2;
}

// Prop footprints use quarter turns. The lantern carries the extra half-step
// so rotating a template by a quarter turn also rotates its lantern beam.
export function placedPropRotation(object) {
  const turn = object.rotation ?? 0;
  return object.type === 'bullseye-lantern' && object.lightDiagonal === true ? turn + .5 : turn;
}

export function nextPropRotation(type, rotation) {
  return (rotation + (type === 'bullseye-lantern' ? .5 : 1)) % 4;
}

function sourceFor(profile, state, point, now) {
  if (!profile || !state.lit || (state.light && remainingLightMs(state.light, now) <= 0)) return null;
  const reduced = profile.hood && (state.light?.hooded ?? state.hooded);
  return {
    ...point, color: profile.color, bright: reduced ? 0 : profile.bright, dim: reduced ? 5 : profile.dim,
    cone: profile.cone, rotation: state.light?.rotation ?? state.rotation ?? 0,
    revealsInvisible: !reduced && Boolean(profile.revealsInvisible),
  };
}

export function lightSourcesForScene(map, actors = [], now = Date.now()) {
  const sources = [];
  for (const object of map.objects ?? []) {
    if (object.hidden) continue;
    const profile = itemLight(lightItemForProp(object.type)) ?? fixtures[object.type];
    const source = sourceFor(profile, object, { x: object.x, y: object.y, objectId: object.id }, now);
    if (source?.cone) source.rotation = placedPropRotation(object);
    if (source) sources.push(source);
  }
  for (const actor of actors) {
    if (actor.hidden || actor.mapId !== map.id || !actor.light) continue;
    if (Array.isArray(actor.inventory) && !actor.inventory.includes(actor.light.itemId)) continue;
    const source = sourceFor(itemLight(actor.light.itemId), { lit: actor.light.lit, light: actor.light },
      { ...actorPosition(actor), actorId: actor.id }, now);
    if (source) sources.push(source);
  }
  return sources;
}
