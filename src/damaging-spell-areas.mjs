import { spaceTiles } from '../public/creature-size.mjs';
import { actorLevel } from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { hasSpellSurface } from '../public/spell-area.mjs';
import { describeAirspace } from './airspace.mjs';
import { hasLineOfSight, hasSpaceLineOfSight } from './maps.mjs';

const directions = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
export const isDamagingArea = id => id === 'wall-of-fire' || id === 'spirit-guardians';

export function planFireWall(map, caster, point, options, canSee) {
  const { form = 'line', direction = 'east', side = 'left', length = form === 'ring' ? 20 : 30 } = options ?? {};
  if (!['line', 'ring'].includes(form) || !Object.hasOwn(directions, direction)
    || !(form === 'line' ? ['left', 'right'] : ['inside', 'outside']).includes(side)
    || !Number.isInteger(length) || length % 5 || length < (form === 'ring' ? 10 : 5) || length > (form === 'ring' ? 20 : 60)) {
    return { reason: 'Choose a valid wall shape, size and hot side.' };
  }
  const [dx, dy] = directions[direction];
  const elevation = elevationAt(map, point.x, point.y);
  const cells = [];
  if (form === 'line') {
    for (let i = 0; i < length / 5; i++) cells.push({ x: point.x + i * dx, y: point.y + i * dy, elevation });
  } else {
    const radius = length / 10;
    for (let y = -radius; y <= radius; y += .5) for (let x = -radius; x <= radius; x += .5) {
      if (Math.abs(Math.hypot(x, y) - radius) >= .45) continue;
      const tx = point.x + Math.round(x), ty = point.y + Math.round(y);
      if (!cells.some(cell => cell.x === tx && cell.y === ty)) cells.push({ x: tx, y: ty, elevation });
    }
  }
  const airspace = describeAirspace(map);
  if (!cells.every(cell => (!canSee || canSee(cell)) && hasSpellSurface(map, cell.x, cell.y)
    && elevationAt(map, cell.x, cell.y) === elevation
    && spaceTiles(caster).some(tile => Math.max(Math.abs(tile.x - cell.x), Math.abs(tile.y - cell.y),
      Math.abs(actorLevel(map, caster) - elevation)) <= 24
      && hasLineOfSight(map, { ...tile, altitude: caster.altitude }, cell, { fromSeat: true, checkRoofs: true, airspace })))) {
    return { reason: 'Place the whole wall within range on visible, level ground with a clear path.' };
  }
  return { cells, wall: { form, side, direction, length, x: point.x, y: point.y } };
}

export function wallTouches(map, area, actor, hotSide = false) {
  const { form, side, direction, length, x, y } = area.wall;
  const [dx, dy] = directions[direction];
  const level = actorLevel(map, actor);
  return spaceTiles(actor).some(tile => {
    if (area.cells.some(cell => cell.x === tile.x && cell.y === tile.y
      && level >= cell.elevation && level < cell.elevation + 4)) return true;
    if (!hotSide) return false;
    const tx = tile.x - x, ty = tile.y - y;
    const signed = form === 'ring' ? Math.hypot(tx, ty) - length / 10 : dx * ty - dy * tx;
    if ((side === 'inside' || side === 'left') ? signed >= 0 : signed <= 0) return false;
    return area.cells.some(cell => level >= cell.elevation && level < cell.elevation + 4
      && Math.hypot(cell.x - tile.x, cell.y - tile.y) <= 2
      && hasLineOfSight(map, { x: cell.x, y: cell.y, altitude: level }, { ...tile, altitude: level }, { checkRoofs: true }));
  });
}

export function wallHeatTiles(map, area, canSee) {
  const points = new Map();
  const occupied = new Set(area.cells.map(cell => `${cell.x},${cell.y}`));
  for (const cell of area.cells) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const tile = { x: cell.x + dx, y: cell.y + dy };
    const key = `${tile.x},${tile.y}`;
    if (points.has(key) || occupied.has(key) || !hasSpellSurface(map, tile.x, tile.y)
      || canSee && !canSee(tile) || !wallTouches(map, area, tile, true)) continue;
    points.set(key, tile);
  }
  return [...points.values()];
}

export function guardianTouches(map, area, source, actor) {
  if (!source || actor.mapId !== map.id || source.mapId !== map.id || actor.id === source.id || area.guardians.exempt.includes(actor.id)) return false;
  const reach = 3;
  if (Math.abs(actorLevel(map, actor) - actorLevel(map, source)) > reach) return false;
  return hasSpaceLineOfSight(map, source, actor, { reach: reach * 5, fromSeat: true, checkRoofs: true });
}

export function guardianCells(map, source) {
  if (!source) return [];
  const tiles = spaceTiles(source);
  const elevation = actorLevel(map, source);
  const cells = [];
  const airspace = describeAirspace(map);
  for (let y = Math.max(0, source.y - 3); y <= Math.min(map.height - 1, tiles.at(-1).y + 3); y++) {
    for (let x = Math.max(0, source.x - 3); x <= Math.min(map.width - 1, tiles.at(-1).x + 3); x++) {
      if (tiles.some(tile => Math.max(Math.abs(x - tile.x), Math.abs(y - tile.y)) <= 3
        && hasLineOfSight(map, { ...tile, altitude: source.altitude }, { x, y, altitude: source.altitude },
          { fromSeat: true, checkRoofs: true, airspace }))) cells.push({ x, y, elevation: source.altitude ?? elevationAt(map, x, y) });
    }
  }
  return cells;
}

export function validFireWall(wall, map) {
  return wall && Number.isInteger(wall.x) && Number.isInteger(wall.y) && map.tiles[wall.y]?.[wall.x] !== undefined
    && ['line', 'ring'].includes(wall.form) && Object.hasOwn(directions, wall.direction)
    && (wall.form === 'line' ? ['left', 'right'] : ['inside', 'outside']).includes(wall.side)
    && Number.isInteger(wall.length) && wall.length % 5 === 0 && wall.length >= (wall.form === 'ring' ? 10 : 5)
    && wall.length <= (wall.form === 'ring' ? 20 : 60);
}
