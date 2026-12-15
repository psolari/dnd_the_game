import { footprintTiles, spellFootprint } from '../public/spell-area.mjs';
import { spaceTiles } from '../public/creature-size.mjs';
import { actorLevel } from '../public/flight.mjs';
import { pointCover } from './cover.mjs';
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
  const origin = { ...shape.origin, originX: shape.originX, originY: shape.originY,
    ...(spell.area.direction ? { id: caster.id, seatedAt: caster.seatedAt } : {}) };

  function cover(actor, actors = [], forced = false) {
    if (actor.mapId !== caster.mapId || !canBeAffected(actor) || (!forced && spell.area.direction && actor.id === caster.id)) return null;
    const tiles = spaceTiles(actor).filter(tile => shape.contains(tile.x, tile.y, actorLevel(map, { ...tile, altitude: actor.altitude })));
    if (!tiles.length && !forced) return null;
    return pointCover(map, origin, actor, actors, { airspace, tiles: tiles.length ? tiles : undefined });
  }

  return {
    shape,
    cover,
    tiles: () => footprintTiles(map, shape, tile => pointCover(map, origin, tile, [], { airspace }) !== 'total'),
    affects: (actor, actors) => {
      const level = cover(actor, actors);
      return level != null && level !== 'total';
    },
  };
}
