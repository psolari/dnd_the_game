import { spaceTiles } from './creature-size.mjs';
import { isAirborne } from './flight.mjs';
import { propCovers, propType } from './prop-catalog.mjs';

export function deepWaterAt(map, x, y) {
  return map?.tiles[y]?.[x] === 'water' && !(map.objects ?? [])
    .some(object => propType(object.type)?.bridge && propCovers(object, x, y));
}

export function swimmingAt(map, actor) {
  return Boolean(map && !isAirborne(actor) && spaceTiles(actor).some(tile => deepWaterAt(map, tile.x, tile.y)));
}
