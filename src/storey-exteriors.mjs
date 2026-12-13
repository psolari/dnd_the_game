import { CARDINAL_DIRECTIONS, elevationKey } from '../public/map-geometry.mjs';
import { storeyOf, storeysOf } from '../public/storeys.mjs';
import { SIGHT } from './vision.mjs';

const air = new Set(['void', 'unseen', 'pit']);

function exteriorAir(map) {
  const { width, height, tiles } = map;
  const outside = new Uint8Array(width * height);
  const queue = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = y * width + x;
    if (outside[index] || !air.has(tiles[y][x])) return;
    outside[index] = 1;
    queue.push([x, y]);
  };
  for (let x = 0; x < width; x++) {
    visit(x, 0);
    visit(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    visit(0, y);
    visit(width - 1, y);
  }
  for (const [x, y] of queue) {
    for (const [dx, dy] of CARDINAL_DIRECTIONS) visit(x + dx, y + dy);
  }
  return (x, y) => x < 0 || y < 0 || x >= width || y >= height || outside[y * width + x];
}

function projectFloor(map, level, field) {
  const outside = exteriorAir(map);
  const remaining = new Map();
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (outside(x, y) || field && field.at(x, y) < SIGHT.darkvision) continue;
      let edges = 0;
      for (const [direction, [dx, dy]] of CARDINAL_DIRECTIONS.entries()) {
        if (outside(x + dx, y + dy)) edges |= 1 << direction;
      }
      remaining.set(elevationKey(x, y), [x, y, edges]);
    }
  }

  const sections = [];
  while (remaining.size) {
    const [key, start] = remaining.entries().next().value;
    remaining.delete(key);
    const cells = [start];
    let enclosed = false;
    for (const [x, y, edges] of cells) {
      enclosed ||= Boolean(edges && map.tiles[y][x] === 'wall' || map.roofOverrides?.[elevationKey(x, y)] === 'cover');
      for (const [dx, dy] of CARDINAL_DIRECTIONS) {
        const next = elevationKey(x + dx, y + dy);
        const cell = remaining.get(next);
        if (cell) {
          cells.push(cell);
          remaining.delete(next);
        }
      }
    }
    sections.push({ level, enclosed, cells });
  }
  return sections;
}

export function projectStoreyExterior(maps, active, field) {
  if (!active || active.travel) return undefined;
  const { level } = storeyOf(active);
  if (level < 0) return undefined;
  // Send the visible outside silhouette of each floor. Enclosed air and
  // partitions are indistinguishable from the rest of the footprint.
  const sections = storeysOf(maps, active)
    .filter(map => storeyOf(map).level > level)
    .flatMap(map => projectFloor(map, storeyOf(map).level - level, field));
  return sections.length ? sections : undefined;
}
