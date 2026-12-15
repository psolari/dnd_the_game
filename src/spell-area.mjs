import { footprintTiles, spellFootprint } from '../public/spell-area.mjs';
import { spaceTiles } from '../public/creature-size.mjs';
import { actorLevel } from '../public/flight.mjs';
import { describeAirspace } from './airspace.mjs';
import { hasLineOfSight } from './maps.mjs';

export const canBeAffected = actor => actor.hp > 0 || (actor.kind === 'player' && !actor.deathSaves?.dead);

export function planSpellArea(map, caster, spell, point) {
  const shape = spellFootprint(map, caster, spell, point);
  if (!shape) return { reason: spell.area.direction ? 'Choose an aim tile beyond the caster’s space.' : 'Choose a ground tile for the spell.' };
  if (shape.distance > shape.range) return { shape, reason: `That point is out of range (${shape.range} ft).` };
  const airspace = describeAirspace(map);
  const clear = (from, to) => hasLineOfSight(map, from, to, { fromSeat: true, airspace, checkRoofs: true });
  if (!spell.area.direction && !spaceTiles(caster).some(tile => clear({ ...tile, altitude: caster.altitude }, shape.origin))) {
    return { shape, reason: 'Terrain blocks the path to that point.' };
  }
  const pathFromOrigin = tile => hasLineOfSight(map, shape.origin, tile,
    { fromSeat: Boolean(spell.area.direction), airspace, checkRoofs: true });
  return {
    shape,
    tiles: () => footprintTiles(map, shape, pathFromOrigin),
    affects: actor => actor.mapId === caster.mapId && canBeAffected(actor) && (!spell.area.direction || actor.id !== caster.id)
      && spaceTiles(actor).some(tile => {
        const sample = { ...tile, altitude: actor.altitude };
        return shape.contains(tile.x, tile.y, actorLevel(map, sample)) && pathFromOrigin(sample);
      }),
  };
}
