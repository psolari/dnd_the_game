import { MAX_FLIGHT_LEVEL, isAirborne } from '../public/flight.mjs';
import { CARDINAL_DIRECTIONS, elevationAt, surfaceAt } from '../public/map-geometry.mjs';
import { propBlocks, propTiles } from '../public/prop-catalog.mjs';
import { describeRooms, roomRoofBase, MAX_ROOF_RISE, ROOM_CEILING_HEIGHT } from '../public/world-lighting.mjs';
import { propAnchor } from '../public/world-props.mjs';
import { spaceTiles } from '../public/creature-size.mjs';

// Round visual heights up to leave room for the edges of walls and canopies.
const terrainClearance = { wall: 1.25, tree: 2.85 };

export function describeAirspace(map) {
  const inBounds = (x, y) => Number.isInteger(x) && Number.isInteger(y)
    && x >= 0 && y >= 0 && x < map.width && y < map.height;
  const keyAt = (x, y) => y * map.width + x;
  const roofs = new Map();
  const props = new Map();
  const layout = describeRooms(map);

  for (const room of layout.rooms) {
    const floor = roomRoofBase(map, layout, room);
    const bottom = floor + ROOM_CEILING_HEIGHT;
    const roof = { bottom, top: bottom + MAX_ROOF_RISE };
    const cover = (x, y) => {
      const key = keyAt(x, y);
      let segments = roofs.get(key);
      if (!segments) roofs.set(key, segments = []);
      if (!segments.includes(roof)) segments.push(roof);
    };
    for (const [x, y] of room.cells) {
      cover(x, y);
      for (const [dx, dy] of CARDINAL_DIRECTIONS) {
        const nx = x + dx;
        const ny = y + dy;
        if (inBounds(nx, ny) && layout.boundaries[keyAt(nx, ny)]) cover(nx, ny);
      }
    }
  }
  for (const object of map.objects ?? []) {
    if (!propBlocks(object)) continue;
    const top = propAnchor(object, elevationAt(map, object.x, object.y)).height + .06;
    for (const { x, y } of propTiles(object)) {
      if (!inBounds(x, y)) continue;
      const key = keyAt(x, y);
      props.set(key, Math.max(props.get(key) ?? -Infinity, top));
    }
  }

  function crossesRoof(x, y, a, b) {
    const range = inBounds(x, y) ? roofs.get(keyAt(x, y)) : undefined;
    return Boolean(range?.some(({ bottom, top }) => Math.min(a, b) < top && Math.max(a, b) > bottom));
  }

  function clearTile(point) {
    const { x, y, altitude } = point;
    if (!isAirborne(point) || altitude > MAX_FLIGHT_LEVEL || !inBounds(x, y)) return false;
    const tile = map.tiles[y]?.[x];
    if (!tile || tile === 'void' || tile === 'unseen') return false;
    const terrain = elevationAt(map, x, y) + (terrainClearance[tile] ?? 0);
    const floor = surfaceAt(map, x + .5, y + .5);
    const obstruction = props.get(keyAt(x, y)) ?? -Infinity;
    return altitude > Math.max(terrain, floor, obstruction) && !crossesRoof(x, y, altitude, altitude);
  }

  function canHover(point) {
    return spaceTiles(point).every(tile => clearTile({ ...tile, altitude: point.altitude }));
  }

  function ceilingAt(x, y, above) {
    const segments = roofs.get(keyAt(x, y)) ?? [];
    return Math.min(...segments.filter(roof => roof.bottom > above).map(roof => roof.bottom));
  }

  function jumpClearance(x, y, foot, head) {
    if (!inBounds(x, y) || ['void', 'unseen'].includes(map.tiles[y][x])) return 'blocked';
    const floor = elevationAt(map, x, y);
    const terrain = terrainClearance[map.tiles[y][x]] ?? 0;
    const obstacle = props.get(keyAt(x, y));
    if (foot < floor || terrain && foot <= floor + terrain || obstacle !== undefined && foot <= obstacle
      || crossesRoof(x, y, foot, head)) return 'blocked';
    return obstacle !== undefined ? 'obstacle' : 'clear';
  }

  return { canHover, crossesRoof, ceilingAt, jumpClearance };
}
