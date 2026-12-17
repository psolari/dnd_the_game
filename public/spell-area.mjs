import { gridWidth } from './creature-size.mjs';
import { actorLevel } from './flight.mjs';
import { elevationAt } from './map-geometry.mjs';

const EPSILON = 1e-6;
const closedTiles = new Set(['wall', 'tree', 'void', 'unseen']);
const noSurface = new Set([...closedTiles, 'water', 'pit', 'lava']);

const obscurementSpells = new Map([
  ['darkness', { name: 'Darkness', duration: 100, baseRadius: 15, extraRadius: 0 }],
  ['fog-cloud', { name: 'Fog Cloud', duration: 600, baseRadius: 20, extraRadius: 20 }],
]);
export const spellObscurement = id => obscurementSpells.get(id);
export const obscurementRadius = (id, slot) => {
  const spell = spellObscurement(id);
  return spell && spell.baseRadius + spell.extraRadius * (slot - 1);
};

export const isAreaSpell = spell => ['area-save', 'persistent-area', 'dispel-area'].includes(spell?.type);
export const hasSpellSurface = (map, x, y) => Boolean(map.tiles[y]?.[x] && !noSurface.has(map.tiles[y][x]));
export const WEB_PLACEMENTS = [
  ['floor', 'Floor layer'], ['cube', 'Suspended cube'], ['ceiling', 'Ceiling layer'],
  ['wall-north', 'North wall'], ['wall-east', 'East wall'], ['wall-south', 'South wall'], ['wall-west', 'West wall'],
];

export function spellFootprint(map, caster, spell, { x, y }) {
  const tile = map.tiles[y]?.[x];
  const { type, size, width, direction } = spell.area;
  if (!Number.isInteger(x) || !Number.isInteger(y) || !tile || (!direction && closedTiles.has(tile))) return;
  const length = size / 5;
  const span = gridWidth(caster);
  const level = actorLevel(map, caster);
  if (!direction) {
    const height = elevationAt(map, x, y);
    const distance = 5 * Math.max(0, caster.x - x, x - caster.x - span + 1,
      caster.y - y, y - caster.y - span + 1, Math.abs(level - height));
    if (type === 'square' || type === 'web') {
      if (!hasSpellSurface(map, x, y) || x + length > map.width || y + length > map.height) return;
      const contains = (tx, ty, floor) => tx >= x && ty >= y && tx < x + length && ty < y + length
        && floor === height && hasSpellSurface(map, tx, ty);
      return { range: spell.range, distance, origin: { x, y }, contains, minX: x, maxX: x + length - 1, minY: y, maxY: y + length - 1 };
    }
    const contains = (tx, ty, floor) => Math.hypot(tx - x, ty - y, floor - height) <= length + EPSILON;
    return { range: spell.range, distance, origin: { x, y }, contains, minX: x - length, maxX: x + length, minY: y - length, maxY: y + length };
  }

  if (x >= caster.x && x < caster.x + span && y >= caster.y && y < caster.y + span) return;
  const centerX = caster.x + span / 2, centerY = caster.y + span / 2;
  const dx = x + .5 - centerX, dy = y + .5 - centerY;
  const aim = Math.hypot(dx, dy);
  const fx = dx / aim, fy = dy / aim;
  const edge = span / 2 / Math.max(Math.abs(fx), Math.abs(fy));
  const startX = centerX + fx * edge, startY = centerY + fy * edge;
  const origin = { x: Math.floor(startX - fx * EPSILON), y: Math.floor(startY - fy * EPSILON), altitude: caster.altitude };
  const spread = type === 'line' ? width / 10 : length / 2;
  const endX = startX + fx * length, endY = startY + fy * length;
  const contains = (tx, ty, height) => {
    const px = tx + .5 - startX, py = ty + .5 - startY;
    const along = px * fx + py * fy;
    if (along < EPSILON || along > length + EPSILON) return false;
    const side = px * fy - py * fx, up = height - level;
    if (type === 'cone') return Math.hypot(side, up) <= along / 2 + EPSILON;
    if (type === 'cube') return Math.abs(side) < spread + EPSILON && up >= -EPSILON && up < length;
    // The half-open side keeps a ray down a grid seam from filling two lanes.
    return side >= -spread - EPSILON && side < spread - EPSILON && Math.abs(up) <= spread + EPSILON;
  };
  return {
    range: size, distance: null, origin, contains, direction: { x: fx, y: fy },
    originX: startX, originY: startY,
    minX: Math.min(startX, endX) - spread, maxX: Math.max(startX, endX) + spread,
    minY: Math.min(startY, endY) - spread, maxY: Math.max(startY, endY) + spread,
  };
}

export function footprintTiles(map, area, allowed = () => true) {
  const tiles = [];
  for (let y = Math.max(0, Math.floor(area.minY)); y <= Math.min(map.height - 1, Math.ceil(area.maxY)); y++) {
    for (let x = Math.max(0, Math.floor(area.minX)); x <= Math.min(map.width - 1, Math.ceil(area.maxX)); x++) {
      if (closedTiles.has(map.tiles[y][x]) || !area.contains(x, y, elevationAt(map, x, y))) continue;
      if (allowed({ x, y })) tiles.push({ x, y });
    }
  }
  return tiles;
}
