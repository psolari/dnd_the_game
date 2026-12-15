import { elevationAt, surfaceAt } from './map-geometry.mjs';
import { propTiles } from './prop-catalog.mjs';
import { describeRooms, roomRoofBase, ROOM_CEILING_HEIGHT } from './world-lighting.mjs';

const wallHeight = 1.05;
const doorHeight = 1.55;
const floorLoss = 1.25;
const maxLoss = 3;
const doorLoss = new Map([['wood-door', .8], ['stone-door', 1.1], ['secret-door', 1.1], ['iron-gate', .25]]);
const airTiles = new Set(['void', 'unseen', 'pit', 'chasm']);

function overheadFloors(map) {
  const layout = describeRooms(map);
  const ceilings = new Map(layout.rooms.map(room => [room.id, roomRoofBase(map, layout, room) + ROOM_CEILING_HEIGHT]));
  const upperFloors = new Map();
  for (const { sections } of layout.exteriors) {
    for (const { cells, floor, level } of sections) {
      for (const [x, z] of cells) {
        const key = z * map.width + x;
        const levels = upperFloors.get(key) ?? new Map();
        levels.set(level, floor);
        upperFloors.set(key, levels);
      }
    }
  }
  return (x, z, low, high) => {
    const levels = upperFloors.get(z * map.width + x);
    const crosses = height => low < height && height <= high;
    let count = 0;
    for (const floor of levels?.values() ?? []) if (crosses(floor)) count++;
    if (!levels?.has(1) && crosses(ceilings.get(layout.roomAt(x, z)))) count++;
    return count * floorLoss;
  };
}

export function createAudioOcclusion(map) {
  const doors = new Map();
  const inBounds = (x, z) => x >= 0 && z >= 0 && x < map.width && z < map.height;
  for (const object of map.objects ?? []) {
    const loss = doorLoss.get(object.type);
    if (!loss || object.open || object.hidden) continue;
    for (const { x, y: z } of propTiles(object)) {
      if (inBounds(x, z)) doors.set(z * map.width + x, loss);
    }
  }
  let crossings;

  function wallOrDoor(x, z, bottom, top) {
    const base = elevationAt(map, x, z);
    if (top < base || !inBounds(x, z)) return 0;
    if (map.tiles[z][x] === 'wall' && bottom < base + wallHeight) return 1;
    return bottom < base + doorHeight ? doors.get(z * map.width + x) ?? 0 : 0;
  }

  return (listener, source) => {
    if (listener.mapId !== map.id || source.mapId !== map.id) return 0;
    const dx = source.x - listener.x;
    const dy = source.y - listener.y;
    const dz = source.z - listener.z;
    const stepX = Math.sign(dx);
    const stepZ = Math.sign(dz);
    const startX = Math.floor(listener.x), startZ = Math.floor(listener.z);
    const endX = Math.floor(source.x), endZ = Math.floor(source.z);
    let x = startX, z = startZ;
    let nextX = dx ? (x + Number(dx > 0) - listener.x) / dx : Infinity;
    let nextZ = dz ? (z + Number(dz > 0) - listener.z) / dz : Infinity;
    const yAt = t => listener.y + t * dy;
    const aboveSurface = t => yAt(t) >= surfaceAt(map, listener.x + t * dx, listener.z + t * dz);
    let enter = 0;
    let loss = 0;

    // Use the continuous ray so a moving listener crosses each doorway at the tile edge.
    while (loss < maxLoss) {
      const exit = Math.min(nextX, nextZ, 1);
      if (exit > enter && inBounds(x, z)) {
        const y0 = yAt(enter), y1 = yAt(exit);
        const bottom = Math.min(y0, y1), top = Math.max(y0, y1);
        const endpoint = (x === startX && z === startZ) || (x === endX && z === endZ);
        const tile = map.tiles[z][x];
        const inset = Math.min(.00001, (exit - enter) / 4);
        const belowFloor = !airTiles.has(tile) && (!aboveSurface(enter + inset) || !aboveSurface(exit - inset));
        loss += belowFloor ? floorLoss : endpoint ? 0 : wallOrDoor(x, z, bottom, top);
        if (top > bottom) loss += (crossings ??= overheadFloors(map))(x, z, bottom, top);
      }
      if (exit === 1) break;
      const crossX = nextX <= nextZ + 1e-9;
      const crossZ = nextZ <= nextX + 1e-9;
      if (crossX && crossZ) {
        const y = yAt(exit);
        loss += Math.min(wallOrDoor(x + stepX, z, y, y), wallOrDoor(x, z + stepZ, y, y));
      }
      if (crossX) { x += stepX; nextX += 1 / Math.abs(dx); }
      if (crossZ) { z += stepZ; nextZ += 1 / Math.abs(dz); }
      enter = exit;
    }
    return Math.min(maxLoss, loss);
  };
}
