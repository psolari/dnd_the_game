import { propTiles } from './prop-catalog.mjs';
import { spaceTiles } from './creature-size.mjs';

export const ELEVATION_MIN = -3;
export const ELEVATION_MAX = 8;
export const ELEVATION_LINKS = Object.freeze(['stairs', 'ladder', 'slope']);
export const DUNGEON_FLOORS = Object.freeze(['stone', 'wood', 'grate', 'rubble', 'shallow-water', 'ice', 'sand', 'road', 'grass']);
const difficultTerrain = new Set(['sand', 'rubble', 'ice', 'shallow-water']);
export const isDifficultTerrain = tile => difficultTerrain.has(tile);
export const CARDINAL_DIRECTIONS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);

export const elevationKey = (x, y) => `${x},${y}`;
export const elevationAt = (map, x, y) => map?.elevations?.[elevationKey(x, y)] ?? 0;

export function linkKey(from, to) {
  const first = from.y < to.y || (from.y === to.y && from.x <= to.x) ? from : to;
  const last = first === from ? to : from;
  return `${elevationKey(first.x, first.y)}:${elevationKey(last.x, last.y)}`;
}

export function elevationLinkAt(map, from, to) {
  return map.elevationLinks?.[linkKey(from, to)];
}

export function linkSpansRise(type, rise) {
  return rise > 0 && (type === 'ladder' || (type === 'stairs' && rise <= 2) || (type === 'slope' && rise === 1));
}

const blockedConnectionTiles = new Set(['unseen', 'wall', 'tree', 'water', 'lava', 'pit', 'void']);

export function getElevationConnections(map) {
  return Object.entries(map.elevationLinks ?? {}).flatMap(([key, type]) => {
    const points = key.split(':').map(point => {
      const [x, y] = point.split(',').map(Number);
      return { x, y, height: elevationAt(map, x, y) };
    });
    if (points.length !== 2 || !linkSpansRise(type, Math.abs(points[0].height - points[1].height))
      || points.some(({ x, y }) => !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= map.width || y < 0 || y >= map.height
        || blockedConnectionTiles.has(map.tiles[y]?.[x]))
      || Math.abs(points[0].x - points[1].x) + Math.abs(points[0].y - points[1].y) !== 1) return [];
    const [low, high] = points.sort((a, b) => a.height - b.height);
    return [{ low, high, type }];
  });
}

// Stairs and slopes occupy the entire lower tile, up to the higher tile's edge.
export function surfaceAt(map, x, z) {
  const tile = { x: Math.floor(x), y: Math.floor(z) };
  const base = elevationAt(map, tile.x, tile.y);
  if (!map.elevationLinks || blockedConnectionTiles.has(map.tiles[tile.y]?.[tile.x])) return base;
  const offsetX = x - tile.x - .5;
  const offsetZ = z - tile.y - .5;
  let level = base;
  for (const [dx, dy] of CARDINAL_DIRECTIONS) {
    const next = { x: tile.x + dx, y: tile.y + dy };
    const type = elevationLinkAt(map, tile, next);
    const rise = elevationAt(map, next.x, next.y) - base;
    const along = offsetX * dx + offsetZ * dy;
    if (!linkSpansRise(type, rise) || (type === 'ladder' && (along <= .34 || Math.abs(offsetX * dy - offsetZ * dx) > .37))
      || blockedConnectionTiles.has(map.tiles[next.y]?.[next.x])) continue;
    const progress = type === 'ladder' ? Math.max(0, (along - .34) / .16) : along + .5;
    level = Math.max(level, base + progress * rise);
  }
  return level;
}

export function planDungeon(map, from, to, tool = 'room', floor = 'stone', corridorWidth = 1, { wallSides = true, roomAt = () => 0, actors = [] } = {}) {
  const inside = ({ x, y }) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height;
  if (!from || !to || !inside(from) || !inside(to) || !['room', 'corridor', 'cavern'].includes(tool) || !DUNGEON_FLOORS.includes(floor)) return [];
  const points = new Map();
  const add = (x, y, tile) => {
    if (inside({ x, y })) points.set(elevationKey(x, y), { x, y, tile });
  };
  if (tool === 'corridor') {
    const radius = Math.floor(Math.max(1, Math.min(5, Number(corridorWidth) || 1)) / 2);
    const widen = (x, y) => {
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) add(x + dx, y + dy, floor);
      }
    };
    for (let x = Math.min(from.x, to.x); x <= Math.max(from.x, to.x); x += 1) widen(x, from.y);
    for (let y = Math.min(from.y, to.y); y <= Math.max(from.y, to.y); y += 1) widen(to.x, y);
    if (!wallSides) return [...points.values()];
    const path = [...points.values()];
    const protectedPoints = new Set([
      ...(map.objects ?? []).flatMap(propTiles),
      ...actors.flatMap(spaceTiles),
      ...(map.spawn ? [map.spawn] : []),
    ].map(({ x, y }) => elevationKey(x, y)));
    for (const key of Object.keys(map.elevationLinks ?? {})) {
      for (const end of key.split(':')) protectedPoints.add(end);
    }
    const protectedTile = (x, y) => {
      const key = elevationKey(x, y);
      return protectedPoints.has(key) || roomAt(x, y) || Object.hasOwn(map.roofOverrides ?? {}, key)
        || Object.hasOwn(map.elevations ?? {}, key);
    };
    const background = new Map([['grass', 0], ['stone', 0], ['sand', 0], ['wood', 0], ['void', 0]]);
    for (const row of map.tiles) for (const tile of row) {
      if (background.has(tile)) background.set(tile, background.get(tile) + 1);
    }
    const [baseTile] = [...background].sort((a, b) => b[1] - a[1])[0];
    const wall = (x, y) => map.tiles[y]?.[x] === 'wall';
    const opening = (x, y) => (wall(x - 1, y) && wall(x + 1, y)) || (wall(x, y - 1) && wall(x, y + 1));
    const cap = new Set();
    const capAt = (anchor, dx, dy) => {
      for (let offset = -radius; offset <= radius; offset++) {
        cap.add(elevationKey(anchor.x + dx * (radius + 1) + dy * offset, anchor.y + dy * (radius + 1) + dx * offset));
      }
    };
    const dx = Math.sign(to.x - from.x), dy = Math.sign(to.y - from.y);
    if (dx || dy) {
      capAt(from, -dx, dx ? 0 : -dy);
      capAt(to, dy ? 0 : dx, dy);
    }
    for (const { x, y } of path) {
      for (const [sideX, sideY] of CARDINAL_DIRECTIONS) {
        const next = { x: x + sideX, y: y + sideY };
        const key = elevationKey(next.x, next.y);
        if (!inside(next) || points.has(key) || cap.has(key) || protectedTile(next.x, next.y)
          || opening(next.x, next.y) || map.tiles[next.y][next.x] !== baseTile) continue;
        add(next.x, next.y, 'wall');
      }
    }
    return [...points.values()].filter(point => !protectedTile(point.x, point.y));
  }

  const left = Math.min(from.x, to.x), right = Math.max(from.x, to.x);
  const top = Math.min(from.y, to.y), bottom = Math.max(from.y, to.y);
  if (right - left < 2 || bottom - top < 2) return [];
  const centerX = (left + right) / 2, centerY = (top + bottom) / 2;
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (tool === 'room') {
        add(x, y, x === left || x === right || y === top || y === bottom ? 'wall' : floor);
        continue;
      }
      const distance = Math.hypot((x - centerX) / (centerX - left + .5), (y - centerY) / (centerY - top + .5));
      const rockEdge = .82 + .13 * Math.sin(x * 2.5 + y * 3.1);
      if (distance <= 1.09) add(x, y, distance > rockEdge ? 'wall' : floor);
    }
  }
  return [...points.values()];
}
