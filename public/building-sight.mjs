import { spaceTiles } from './creature-size.mjs';
import { elevationAt } from './map-geometry.mjs';
import { propOccludes, propTiles, propType } from './prop-catalog.mjs';

export function buildingSight(map) {
  const doors = new Set((map.objects ?? []).filter(object => propType(object.type)?.interaction === 'door' && propOccludes(object))
    .flatMap(propTiles).map(({ x, y }) => `${x},${y}`));
  const blocked = (x, z, eye) => {
    const tile = map.tiles[z]?.[x];
    if (tile === undefined) return true;
    const height = tile === 'wall' ? 1.05 : doors.has(`${x},${z}`) ? 1.55 : 0;
    return height > 0 && eye < elevationAt(map, x, z) + height;
  };

  function ray(from, to, allowTarget) {
    let x = Math.floor(from.x), z = Math.floor(from.z);
    const endX = Math.floor(to.x), endZ = Math.floor(to.z);
    const dx = Math.sign(to.x - from.x), dz = Math.sign(to.z - from.z);
    const strideX = 1 / Math.abs(to.x - from.x), strideZ = 1 / Math.abs(to.z - from.z);
    let edgeX = dx ? Math.abs(x + Number(dx > 0) - from.x) * strideX : Infinity;
    let edgeZ = dz ? Math.abs(z + Number(dz > 0) - from.z) * strideZ : Infinity;
    const eyeAt = progress => from.eye + (to.eye - from.eye) * progress;
    let enter = 0;
    while (x !== endX || z !== endZ) {
      if (x === endX) edgeX = Infinity;
      if (z === endZ) edgeZ = Infinity;
      const exit = Math.min(edgeX, edgeZ);
      if (blocked(x, z, Math.min(eyeAt(enter), eyeAt(exit)))) return false;
      if (Math.abs(edgeX - edgeZ) < 1e-9) {
        if (blocked(x + dx, z, eyeAt(exit)) && blocked(x, z + dz, eyeAt(exit))) return false;
        x += dx;
        z += dz;
        edgeX += strideX;
        edgeZ += strideZ;
      } else if (edgeX < edgeZ) {
        x += dx;
        edgeX += strideX;
      } else {
        z += dz;
        edgeZ += strideZ;
      }
      enter = exit;
    }
    return allowTarget || !blocked(x, z, Math.min(eyeAt(enter), to.eye));
  }

  function eyes({ x, z, size, floor }) {
    return spaceTiles({ x, y: z, size }).map(({ x, y }) => ({
      x, z: y, eye: (floor ?? elevationAt(map, Math.floor(x), Math.floor(y))) + .75,
    }));
  }

  return (from, to, allowTarget = false) => {
    const targets = eyes(to);
    return eyes(from).some(start => targets.some(end => ray(start, end, allowTarget)));
  };
}

export function roomPropVisible(roomAt, trace, observer, object) {
  const tiles = propTiles(object);
  const outside = !observer || roomAt(Math.floor(observer.x), Math.floor(observer.z)) === 0;
  if (outside && tiles.every(({ x, y }) => roomAt(x, y) === 0)) return true;
  return Boolean(observer && tiles.some(({ x, y }) => trace(observer, { x: x + .5, z: y + .5 }, true)));
}
