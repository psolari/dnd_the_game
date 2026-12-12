import { color, Mesh } from './world-mesh.mjs';
import { propOccludes, propTiles } from './prop-catalog.mjs';
import { propAnchor } from './world-props.mjs';
import { inLightCone, lightSourcesForScene } from './light-sources.mjs';
import { elevationAt } from './map-geometry.mjs';

export const SCENE_LIGHTS = { day: 'Daylight', dusk: 'Dusk', night: 'Night' };
const CARDINALS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const ARCHITECTURE = new Set(['wood-door', 'stone-door', 'secret-door', 'iron-gate', 'arch']);
const ambiance = {
  day: [.82, .87, .89],
  dusk: [.50, .45, .53],
  night: [.26, .34, .50],
};
const sceneAmbient = { bright: ambiance.day, dim: ambiance.dusk, darkness: [.05, .07, .10] };

const clamp = (number, range = 1) => Math.min(range, Math.max(0, number));

function propagate(width, height, seeds, passes, visit) {
  const queue = [];
  const push = (x, y) => {
    if (x >= 0 && y >= 0 && x < width && y < height && passes(x, y)) {
      queue.push([x, y]);
      visit(x, y);
    }
  };
  for (const [x, y] of seeds) push(x, y);
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of CARDINALS) push(x + dx, y + dy);
  }
  return queue;
}

export function describeRooms(map) {
  const { width, height, tiles } = map;
  const length = width * height;
  const index = (x, y) => y * width + x;
  const edges = [];
  const boundaries = new Uint8Array(length);
  for (let x = 0; x < width; x++) edges.push([x, 0], [x, height - 1]);
  for (let y = 1; y < height - 1; y++) edges.push([0, y], [width - 1, y]);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) boundaries[index(x, y)] = Number(tiles[y]?.[x] === 'wall');
  }
  for (const object of map.objects ?? []) {
    if (ARCHITECTURE.has(object.type)) {
      for (const { x, y } of propTiles(object)) boundaries[index(x, y)] = 1;
    }
  }
  const outside = new Uint8Array(length);
  propagate(width, height, edges, (x, y) => !outside[index(x, y)] && !boundaries[index(x, y)], (x, y) => {
    outside[index(x, y)] = 1;
  });
  const covered = new Uint8Array(length);
  for (let i = 0; i < length; i++) covered[i] = Number(!boundaries[i] && !outside[i]);

  // A continuous timber floor bounded by masonry can also describe an open-front building.
  const inspected = new Uint8Array(length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const floor = (cx, cy) => tiles[cy]?.[cx] === 'wood' && !boundaries[index(cx, cy)];
      if (inspected[index(x, y)] || !floor(x, y)) continue;
      const cells = propagate(width, height, [[x, y]], (cx, cy) => !inspected[index(cx, cy)] && floor(cx, cy), (cx, cy) => {
        inspected[index(cx, cy)] = 1;
      });
      if (cells.some(([cx, cy]) => cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1)) continue;
      let perimeter = 0;
      let walls = 0;
      for (const [cx, cy] of cells) {
        for (const [dx, dy] of CARDINALS) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (floor(tx, ty)) continue;
          perimeter++;
          if (tx >= 0 && ty >= 0 && tx < width && ty < height && boundaries[index(tx, ty)]) walls++;
        }
      }
      if (cells.length >= 4 && walls >= 5 && walls >= perimeter * .40) {
        for (const [cx, cy] of cells) covered[index(cx, cy)] = 1;
      }
    }
  }
  for (const [key, value] of Object.entries(map.roofOverrides ?? {})) {
    const [x, y] = key.split(',').map(Number);
    if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height) {
      covered[index(x, y)] = Number(value === 'cover' && tiles[y][x] !== 'wall');
    }
  }

  const membership = new Int16Array(length);
  const rooms = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!covered[index(x, y)] || membership[index(x, y)]) continue;
      const id = rooms.length + 1;
      const cells = propagate(width, height, [[x, y]], (cx, cy) => covered[index(cx, cy)] && !membership[index(cx, cy)], (cx, cy) => {
        membership[index(cx, cy)] = id;
      });
      const minX = Math.min(...cells.map(([cx]) => cx));
      const minY = Math.min(...cells.map(([, cy]) => cy));
      const maxX = Math.max(...cells.map(([cx]) => cx)) + 1;
      const maxY = Math.max(...cells.map(([, cy]) => cy)) + 1;
      rooms.push({ id, cells, minX, minY, maxX, maxY });
    }
  }
  const roomAt = (x, y) => x >= 0 && y >= 0 && x < width && y < height ? membership[index(x, y)] : 0;
  return { rooms, roomAt, boundaries };
}

function roofFaces(map, layout, rooms, addFace) {
  const tint = [[.31, .22, .22], [.39, .27, .26], [.44, .31, .28], [.34, .24, .23], [.42, .28, .27]];
  for (const room of rooms) {
    const { minX, minY, maxX, maxY, id } = room;
    const acrossX = maxX - minX < maxY - minY;
    const middle = acrossX ? (maxX + minX) * .5 : (maxY + minY) * .5;
    const half = acrossX ? (maxX - minX) * .5 : (maxY - minY) * .5;
    const rise = Math.min(1.17, .37 * half + .19);
    const boundary = (x, z) => x >= 0 && z >= 0 && x < map.width && z < map.height && layout.boundaries[z * map.width + x];
    let roofBase = -Infinity;
    for (const [x, z] of room.cells) {
      roofBase = Math.max(roofBase, elevationAt(map, x, z));
      for (const [dx, dz] of CARDINALS) if (boundary(x + dx, z + dz)) roofBase = Math.max(roofBase, elevationAt(map, x + dx, z + dz));
    }
    const point = (x, z) => [x, roofBase + 1.65 + rise * Math.max(0, 1 - Math.abs((acrossX ? x : z) - middle) / (half + .32)), z];
    const overhang = (x, z) => layout.roomAt(x, z) === id ? 0 : boundary(x, z) ? .59 : .13;
    for (const [x, z] of room.cells) {
      const left = x - overhang(x - 1, z);
      const right = x + 1 + overhang(x + 1, z);
      const top = z - overhang(x, z - 1);
      const bottom = z + 1 + overhang(x, z + 1);
      // Split along the ridge as well as shingle seams, including odd room widths.
      const xs = acrossX && left < middle && middle < right ? [left, middle, right] : [left, right];
      const zs = !acrossX && top < middle && middle < bottom ? [top, middle, bottom] : [top, bottom];
      for (let i = 1; i < xs.length; i++) {
        for (let j = 1; j < zs.length; j++) {
          const x0 = xs[i - 1];
          const x1 = xs[i];
          const z0 = zs[j - 1];
          const z1 = zs[j];
          for (let row = 0; row < 3; row++) {
            const near = z0 + row * (z1 - z0) / 3;
            const far = z0 + (row + 1) * (z1 - z0) / 3;
            const seam = x0 + (x1 - x0) * (row % 2 ? .41 : .63);
            addFace([point(x0, near), point(x0, far), point(seam, far), point(seam, near)], tint[(x * 3 + z * 2 + row + i) % tint.length]);
            addFace([point(seam, near), point(seam, far), point(x1, far), point(x1, near)], tint[(x * 3 + z * 2 + row + i + 2) % tint.length]);
          }
        }
      }
      for (const [dx, dz] of CARDINALS) {
        const neighborX = x + dx;
        const neighborZ = z + dz;
        if (layout.roomAt(neighborX, neighborZ) === id) continue;
        const a = point(dx === 1 ? right : left, dz === 1 ? bottom : top);
        const b = point(dx === -1 ? left : right, dz === -1 ? top : bottom);
        addFace([a, b, [b[0], b[1] - .10, b[2]], [a[0], a[1] - .10, a[2]]], [.19, .15, .15]);
        if (!boundary(neighborX, neighborZ)) continue;
        const base = elevationAt(map, neighborX, neighborZ) + (map.tiles[neighborZ][neighborX] === 'wall' ? .79 : 1.53);
        const inset = (point) => [point[0] - dx * .16, point[1] - .06, point[2] - dz * .16];
        const u = inset(a);
        const v = inset(b);
        addFace([u, v, [v[0], base, v[2]], [u[0], base, u[2]]], (x + z) % 3 ? [.29, .24, .20] : [.24, .20, .18]);
      }
    }
  }
}

export function makeRoofs(map, layout, uncover) {
  const mesh = new Mesh();
  const faces = [];
  const visible = uncover === 'all' ? [] : layout.rooms.filter(room => room.id !== uncover);
  roofFaces(map, layout, visible, (points, tint) => {
    mesh.quad(...points, tint);
    faces.push({ points, tint });
  });
  return { mesh, faces };
}

export function bakeLighting(map, layout, objects = map.objects ?? [], actors = [], base) {
  const resolution = 4;
  const width = map.width * resolution;
  const height = map.height * resolution;
  const { width: columns, height: rows } = map;
  const samples = base?.samples.slice() ?? new Float32Array(width * height * 3);
  const coverage = base?.coverage.slice() ?? new Uint8Array(columns * rows);
  const key = (x, y) => y * columns + x;
  const inMap = (x, y) => x >= 0 && y >= 0 && x < columns && y < rows;
  const obstacle = base?.obstacle ?? new Uint8Array(columns * rows);
  if (!base) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const tile = map.tiles[y]?.[x];
        obstacle[key(x, y)] = tile === 'wall' ? 2 : tile === 'tree' ? 1 : 0;
      }
    }
    for (const object of objects) {
      if (!object.hidden && propOccludes(object)) {
        for (const { x, y } of propTiles(object)) obstacle[key(x, y)] = 2;
      }
    }
  }
  const wall = (x, y) => inMap(x, y) ? obstacle[key(x, y)] : 0;
  // The DM's atmospheric preset still colors unrestricted views.
  const lighting = map.visibility && map.vision?.ambient;
  const ambient = sceneAmbient[lighting] ?? ambiance[map.lighting] ?? ambiance.day;
  if (!base) for (let y = 0; y < height; y++) {
    const z = (y + .5) / resolution;
    for (let x = 0; x < width; x++) {
      const px = (x + .5) / resolution;
      const tx = Math.floor(px);
      const tz = Math.floor(z);
      const indoors = layout.roomAt(tx, tz) > 0;
      let shade = 0;
      for (const [dx, dz] of CARDINALS) {
        const frontier = wall(tx + dx, tz + dz);
        if (!frontier) continue;
        const distance = dx > 0 ? tx + 1 - px : dx < 0 ? px - tx : dz > 0 ? tz + 1 - z : z - tz;
        shade += (frontier === 2 ? .28 : .17) * (1 - distance) ** 1.4;
      }
      if (!indoors) {
        for (const travel of [.62, 1.24, 1.82]) {
          const edge = wall(Math.floor(px - travel * .8), Math.floor(z + travel * .62));
          if (edge && !(Math.floor(px - travel * .8) === tx && Math.floor(z + travel * .62) === tz)) {
            shade += (edge === 2 ? .31 : .19) * (1 - travel * .27);
            break;
          }
        }
      }
      const brightness = Math.max(.31, 1 - shade);
      const original = indoors ? lighting ? ambient.map(channel => channel * .8) : [.29, .29, .34] : ambient;
      samples.set(original.map(channel => channel * brightness), (y * width + x) * 3);
    }
  }

  function reaches(ax, az, bx, bz, sourceHeight) {
    const dx = bx - ax;
    const dz = bz - az;
    const count = Math.ceil(Math.hypot(dx, dz) * 4);
    const startX = Math.floor(ax);
    const startZ = Math.floor(az);
    const endX = Math.floor(bx);
    const endZ = Math.floor(bz);
    const startHeight = sourceHeight + .68;
    const endHeight = elevationAt(map, endX, endZ) + .15;
    let trees = 1;
    let seen = -1;
    for (let step = 1; step < count; step++) {
      const x = Math.floor(ax + dx * step / count);
      const z = Math.floor(az + dz * step / count);
      if ((x === startX && z === startZ) || (x === endX && z === endZ)) continue;
      const square = key(x, z);
      if (square === seen) continue;
      seen = square;
      const barrier = wall(x, z);
      const floor = elevationAt(map, x, z);
      const ray = startHeight + (endHeight - startHeight) * (step / count);
      if (ray < floor || barrier === 2 && ray < floor + 1.55) return 0;
      if (barrier === 1 && ray < floor + 2.6) trees *= .54;
    }
    return trees;
  }

  const propsById = new Map((base ? [] : objects).map(object => [object.id, object]));
  const carriers = new Map(actors.map(actor => [actor.id, actor]));
  const sources = lightSourcesForScene({ ...map, objects: base ? [] : objects }, actors);
  if (!base) for (const object of objects) {
    if (!object.hidden && object.type === 'portal') sources.push({ x: object.x, y: object.y, objectId: object.id, bright: 5, dim: 15, color: '#906bff' });
  }
  for (const source of sources) {
    const radius = source.dim / 5;
    const brightRadius = source.bright / 5;
    const tint = color(source.color);
    const prop = propsById.get(source.objectId);
    const carrier = carriers.get(source.actorId);
    const center = prop ? propAnchor(prop) : { x: carrier?.visualX ?? source.x + .5, z: carrier?.visualZ ?? source.y + .5 };
    const origin = { ...source, x: center.x - .5, y: center.z - .5 };
    const obstruction = new Map();
    const sourceHeight = carrier?.visualHeight ?? elevationAt(map, source.x, source.y);
    const minX = Math.max(0, Math.floor((center.x - radius) * resolution));
    const minY = Math.max(0, Math.floor((center.z - radius) * resolution));
    const maxX = Math.min(width, Math.ceil((center.x + radius) * resolution));
    const maxY = Math.min(height, Math.ceil((center.z + radius) * resolution));
    for (let y = minY; y < maxY; y++) {
      const z = (y + .5) / resolution;
      for (let x = minX; x < maxX; x++) {
        const px = (x + .5) / resolution;
        const tx = Math.floor(px);
        const tz = Math.floor(z);
        const distance = Math.hypot(px - center.x, z - center.z, elevationAt(map, tx, tz) - sourceHeight);
        if (distance >= radius || !inLightCone(origin, px - .5, z - .5)) continue;
        const tile = key(tx, tz);
        if (!obstruction.has(tile)) obstruction.set(tile, reaches(center.x, center.z, tx + .5, tz + .5, sourceHeight));
        if (obstruction.get(tile) > 0) coverage[tile] = Math.max(coverage[tile], distance <= brightRadius ? 4 : 3);
        const intensity = (brightRadius > 0 && distance <= brightRadius ? .86 - .42 * (distance / brightRadius) ** 1.5
          : (brightRadius ? .44 : .35) * (1 - (distance - brightRadius) / (radius - brightRadius))) * obstruction.get(tile);
        const offset = (y * width + x) * 3;
        for (let channel = 0; channel < 3; channel++) samples[offset + channel] += tint[channel] * intensity;
      }
    }
  }
  const bytes = Uint8Array.from(samples, value => Math.round(clamp(value, 1.5) * 170));
  return {
    width, height, bytes, samples, coverage, obstacle,
    at(x, y) {
      const sampleX = Math.floor(x * resolution + resolution / 2);
      const sampleY = Math.floor(y * resolution + resolution / 2);
      const offset = (sampleY * width + sampleX) * 3;
      return samples.subarray(offset, offset + 3);
    },
  };
}
