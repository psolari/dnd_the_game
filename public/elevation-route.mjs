import { spaceTiles } from './creature-size.mjs';
import { ELEVATION_LINKS, elevationAt, elevationKey, linkKey, linkSpansRise } from './map-geometry.mjs';
import { propBlocks, propTiles } from './prop-catalog.mjs';

const obstructed = new Set(['unseen', 'wall', 'tree', 'water', 'lava', 'pit', 'void']);

export function planElevationRoute(map, start, finish, type, actors = []) {
  const inside = ({ x, y }) => Number.isInteger(x) && Number.isInteger(y)
    && x >= 0 && y >= 0 && x < map.width && y < map.height;
  if (!inside(start) || !inside(finish)) return { tiles: [], error: 'Choose endpoints on the map.' };
  if ((start.x !== finish.x && start.y !== finish.y) || (start.x === finish.x && start.y === finish.y)) {
    return { tiles: [start, finish], error: 'Choose two different tiles on the same row or column.' };
  }
  const lowFirst = elevationAt(map, start.x, start.y) <= elevationAt(map, finish.x, finish.y);
  const [from, to] = lowFirst ? [start, finish] : [finish, start];
  const dx = Math.sign(to.x - from.x), dy = Math.sign(to.y - from.y);
  const distance = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
  const tiles = Array.from({ length: distance + 1 }, (_, i) => ({ x: from.x + dx * i, y: from.y + dy * i }));
  const invalid = error => ({ tiles, error });
  if (!ELEVATION_LINKS.includes(type)) return invalid('Choose stairs, a ladder, or a slope.');
  if (tiles.some(({ x, y }) => obstructed.has(map.tiles[y][x]))) return invalid('Every tile in the route needs a walkable surface.');

  const current = tiles.map(({ x, y }) => elevationAt(map, x, y));
  if (current[0] === current.at(-1)) return invalid('Choose endpoints at different heights.');
  const anchors = current.map((_, i) => i === 0 || i === distance || Object.hasOwn(map.elevations ?? {}, elevationKey(tiles[i].x, tiles[i].y)) ? i : -1)
    .filter(i => i !== -1);
  const heights = [...current];
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1], b = anchors[i];
    if (current[b] < current[a]) return invalid('Existing elevations reverse direction along this route.');
    for (let j = a + 1; j < b; j++) {
      heights[j] = Math.round(current[a] + (current[b] - current[a]) * (j - a) / (b - a));
    }
  }

  const links = [];
  for (let i = 1; i < tiles.length; i++) {
    const rise = heights[i] - heights[i - 1];
    if (rise && !linkSpansRise(type, rise)) return invalid('That height change is too steep for the selected connector. Choose a longer route or a different connector.');
    if (rise) links.push({ from: tiles[i - 1], to: tiles[i], key: linkKey(tiles[i - 1], tiles[i]) });
  }
  const tileKey = ({ x, y }) => elevationKey(x, y);
  const changes = tiles.flatMap((tile, i) => current[i] === heights[i] ? [] : [{ ...tile, height: heights[i] }]);
  const props = map.objects ?? [];
  const blocked = new Set(props.filter(propBlocks).flatMap(propTiles).map(tileKey));
  if (tiles.some(tile => blocked.has(tileKey(tile)))) return invalid('Move obstructing objects clear of the route.');
  const occupied = new Set([...props.flatMap(propTiles), ...actors.flatMap(spaceTiles), ...(map.spawn ? [map.spawn] : [])].map(tileKey));
  if (changes.some(tile => occupied.has(tileKey(tile)))) return invalid('Move objects, creatures or the party spawn off tiles that need a height change.');
  const changedKeys = new Set(changes.map(tileKey));
  const routeLinks = new Set(links.map(link => link.key));
  if (Object.keys(map.elevationLinks ?? {}).some(key => !routeLinks.has(key) && key.split(':').some(point => changedKeys.has(point)))) {
    return invalid('The height change would affect an existing connection outside this route.');
  }
  return { tiles, changes, links };
}
