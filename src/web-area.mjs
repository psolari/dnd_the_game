import { WEB_PLACEMENTS, hasSpellSurface } from '../public/spell-area.mjs';
import { actorLevel, MAX_FLIGHT_LEVEL } from '../public/flight.mjs';
import { elevationAt } from '../public/map-geometry.mjs';
import { propBlocks, propTiles } from '../public/prop-catalog.mjs';
import { spaceTiles } from '../public/creature-size.mjs';
import { describeAirspace } from './airspace.mjs';
import { hasLineOfSight } from './maps.mjs';

const directions = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const options = new Set(WEB_PLACEMENTS.map(([value]) => value));

export function spellCellPosition(map, cell) {
  return cell.elevation > elevationAt(map, cell.x, cell.y)
    ? { x: cell.x, y: cell.y, altitude: cell.elevation } : { x: cell.x, y: cell.y };
}

export function planWeb(map, caster, spell, point, { placement = 'floor', height = 0 } = {}) {
  const { x, y } = point;
  if (!options.has(placement) || !Number.isInteger(height) || height < 0 || height > 12) return { reason: 'Choose a valid Web placement and height.' };
  if (x + 4 > map.width || y + 4 > map.height) return { reason: 'Choose room for a 20-foot Web on this map.' };
  const airspace = describeAirspace(map);
  const ground = elevationAt(map, x, y);
  const band = placement === 'ceiling' ? Math.ceil(airspace.ceilingAt(x, y, ground)) - 1 : ground + (placement === 'cube' ? height : 0);
  if (!Number.isFinite(band) || band > MAX_FLIGHT_LEVEL) return { reason: 'Choose a reachable surface for Web.' };
  const origin = spellCellPosition(map, { x, y, elevation: band });
  const clear = (from, to) => hasLineOfSight(map, from, to, { fromSeat: true, airspace, checkRoofs: true });
  const closeTiles = spaceTiles(caster);
  const distance = 5 * Math.min(...closeTiles.map(from => Math.max(Math.abs(x - from.x), Math.abs(y - from.y),
    Math.abs(actorLevel(map, caster) - band))));
  const shape = { origin, distance, range: spell.range };
  if (distance > spell.range) return { shape, reason: `That point is out of range (${spell.range} ft).` };
  if (!closeTiles.some(from => clear({ ...from, altitude: caster.altitude }, origin))) return { shape, reason: 'Terrain blocks the path to that point.' };

  const walls = new Set((map.objects ?? []).filter(propBlocks).flatMap(propTiles).map(tile => `${tile.x},${tile.y}`));
  const solid = (tx, ty, level) => {
    const floor = elevationAt(map, tx, ty);
    const tile = map.tiles[ty]?.[tx];
    return (tile === 'wall' || tile === 'tree' || walls.has(`${tx},${ty}`)) && level >= floor && level < floor + 2;
  };
  const face = directions[placement.slice(5)];
  const cells = [];
  for (let cy = y; cy < y + 4; cy++) for (let cx = x; cx < x + 4; cx++) {
    const bottom = elevationAt(map, cx, cy);
    if (placement === 'floor' && (band !== bottom || !hasSpellSurface(map, cx, cy))) continue;
    if (placement === 'ceiling' && Math.ceil(airspace.ceilingAt(cx, cy, bottom)) - 1 !== band) continue;
    for (let elevation = band; elevation < band + (placement === 'cube' || face ? 4 : 1); elevation++) {
      if (face && !solid(cx + face[0], cy + face[1], elevation)) continue;
      if (elevation < bottom || solid(cx, cy, elevation)) continue;
      const at = { x: cx, y: cy, elevation };
      const to = spellCellPosition(map, at);
      if (to.altitude == null ? !hasSpellSurface(map, cx, cy) : !airspace.canHover(to)) continue;
      if (clear(origin, to)) cells.push(at);
    }
  }
  if (!cells.length) return { shape, reason: 'No clear Web cells touch that placement.' };
  const strikesSupport = ([dx, dy]) => cells.some(cell => solid(cell.x + dx, cell.y + dy, cell.elevation));
  const collapse = placement === 'cube' && !(
    strikesSupport(directions.west) && strikesSupport(directions.east)
    || strikesSupport(directions.north) && strikesSupport(directions.south));
  return { shape, collapse, tiles: () => cells };
}
