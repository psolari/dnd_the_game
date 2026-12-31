import { color, cross, Mesh, mix, normalize, shade } from './world-mesh.mjs';
import { CARDINAL_DIRECTIONS, elevationAt, elevationLinkAt, getElevationConnections } from './map-geometry.mjs';
import { armorAppearance, armorDetails, shieldMesh } from './world-equipment.mjs';
import { miniatureHeight, normalizeMiniature } from './miniature.mjs';
import { miniatureClothing, miniatureFace, miniatureProportions, speciesDetails } from './world-avatar-style.mjs';
import { resolveCreatureVisual } from './creature-appearance.mjs';
import { creatureGeometry } from './world-creature-geometry.mjs';
import { apeShape, beastShape, birdShape, dragonShape, reptileShape } from './world-creature-animals.mjs';
import { aquaticShape, arthropodShape, elementalShape, serpentShape, tentacledShape } from './world-creature-forms.mjs';
import { specialCreatureShape, humanoidDetails } from './world-creature-special.mjs';
import { drinkingGrip, heldDrink } from './world-tankard.mjs';
import { eatingGrip, heldFood } from './world-food.mjs';
import { carryWeaponId, drawsWeapon, weaponCarryPose } from './weapon-carry.mjs';
import { sizeModelScale, spaceWidth } from './creature-size.mjs';

const PALETTE = {
  grass: [0.30, 0.37, 0.25],
  stone: [0.34, 0.36, 0.34],
  wood: [0.39, 0.27, 0.17],
  wall: [0.30, 0.32, 0.28],
  water: [0.17, 0.30, 0.33],
  tree: [0.29, 0.35, 0.23],
  road: [0.42, 0.37, 0.26],
  sand: [0.52, 0.44, 0.31],
  rubble: [0.40, 0.36, 0.32],
  'shallow-water': [0.25, 0.40, 0.38],
  ice: [0.40, 0.63, 0.71],
  pit: [0.11, 0.10, 0.12],
  lava: [0.73, 0.23, 0.11],
  grate: [0.38, 0.36, 0.32],
  void: [0.037, 0.040, 0.045],
  unseen: [0.07, 0.075, 0.09],
};

export const BLOCKED_TILES = new Set(['water', 'tree', 'wall', 'pit', 'lava', 'void']);

export function tileType(map, x, y) {
  const value = map.tiles?.[y]?.[x];
  return typeof value === 'string' && Object.hasOwn(PALETTE, value) ? value : 'grass';
}

function seeded(x, y, channel = 0) {
  const number = Math.sin(x * 58.287 + y * 17.414 + channel * 93.314) * 51517.641;
  return number - Math.floor(number);
}

function tileTint(type, x, row, random) {
  const mood = 0.98 + 0.08 * Math.sin(x * 0.41 + row * 0.44);
  return shade(PALETTE[type], (0.88 + random * 0.24) * mood);
}

const recessedTiles = new Set(['water', 'shallow-water', 'pit', 'lava', 'grate']);
const levelFloor = (type, level) => type === 'void' || (level === 0 && !recessedTiles.has(type));
const floorTint = (type, tint) => shade(tint, type === 'wood' ? .59 : type === 'stone' ? .67 : 1);

export function travelFloorColors(map) {
  const bytes = new Uint8Array(map.width * map.height * 4);
  for (let z = 0; z < map.height; z++) {
    const row = z + map.travelRowOffset;
    for (let x = 0; x < map.width; x++) {
      const type = tileType(map, x, z);
      if (!levelFloor(type, elevationAt(map, x, z))) continue;
      const tint = floorTint(type, tileTint(type, x, row, seeded(x, row)));
      bytes.set(tint.map(channel => Math.round(channel * 255)), (z * map.width + x) * 4);
    }
  }
  return bytes;
}

function floor(mesh, x, z, tint, y = 0) {
  mesh.quad([x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], tint);
}

function grassScenery(mesh, x, z, tint, sample) {
  const first = sample(7);
  if (first < 0.15) {
    const height = 0.06 + first * 0.9;
    const rock = [0.39, 0.39, 0.34];
    mesh.pillar(x + 0.7, 0, z + 0.25, height * 1.25, height * 0.6, height, rock, 5, first, 0.8);
  }
  for (let index = 0; index < 3; index++) {
    const px = x + 0.15 + 0.7 * sample(8 + index);
    const pz = z + 0.15 + 0.7 * sample(11 + index);
    const green = shade(tint, 1.16 + sample(14 + index) * 0.35);
    const lean = 0.04 + 0.06 * first;
    const size = 0.08 + 0.17 * sample(17 + index);
    if (first < 0.48) {
      mesh.triangle([px - 0.05, 0.008, pz], [px + lean, size, pz + 0.035], [px + 0.04, 0.006, pz], green);
      mesh.triangle([px, 0.008, pz - 0.04], [px - lean, size * 0.8, pz + 0.035], [px, 0.008, pz + 0.04], green);
    }
  }
  if (first > 0.90) {
    const px = x + 0.26;
    const pz = z + 0.70;
    for (let index = 0; index < 3; index++) {
      const dx = index * 0.074;
      mesh.pillar(px + dx, 0, pz, 0.01, 0.015, 0.11 + dx, shade(tint, 1.24), 4);
      mesh.pillar(px + dx, 0.11 + dx, pz, 0.047, 0.023, 0.018, [0.70, 0.51, 0.28], 5, index);
    }
  }
}

function tree(mesh, x, z, random) {
  const px = x + 0.46 + random * 0.09;
  const pz = z + 0.46;
  const scale = 0.78 + random * 0.40;
  const bark = [0.28, 0.21, 0.14];
  const evergreen = [0.24, 0.37 + random * 0.04, 0.26];
  for (const root of [[0.39, 0.06], [-0.29, 0.24], [-0.12, -0.28]]) {
    mesh.beam([px + root[0], 0.02, pz + root[1]], [px, 0.27, pz], 0.054, bark, 4);
  }
  mesh.pillar(px, 0, pz, 0.12 * scale, 0.068 * scale, 1.65 * scale, bark, 5, random);
  const levels = [
    [0.74, 0.54, 0.81, 0.85],
    [1.23, 0.45, 0.73, 1.00],
    [1.60, 0.32, 0.64, 1.10],
  ];
  for (const [height, width, depth, tint] of levels) {
    mesh.pillar(px, height * scale, pz, width * scale, 0, depth * scale, shade(evergreen, tint), 7, random + height);
  }
}

function pavement(mesh, x, z, tint, sample) {
  const first = 0.30 + sample(3) * 0.37;
  const second = 0.41 + sample(4) * 0.20;
  const gaps = 0.024;
  const pieces = [
    [0, 0, first, second],
    [first, 0, 1 - first, second],
    [0, second, 1 - first, 1 - second],
    [1 - first, second, first, 1 - second],
  ];
  for (const [index, [px, pz, width, length]] of pieces.entries()) {
    const stone = shade(tint, 0.83 + 0.32 * sample(index + 5));
    mesh.box(x + px + width / 2, 0, z + pz + length / 2, width - gaps, 0.026, length - gaps, stone);
  }
}

function planks(mesh, x, z, tint, sample) {
  for (let index = 0; index < 5; index++) {
    const px = x + 0.1 + index * 0.2;
    const factor = 0.82 + 0.36 * sample(index + 6);
    mesh.box(px, 0, z + 0.5, 0.184, 0.035, 0.989, shade(tint, factor));
    if (index % 2 === 0) {
      for (const end of [0.07, 0.94]) {
        mesh.box(px, 0.035, z + end, 0.022, 0.008, 0.022, shade(tint, 0.47));
      }
    }
  }
}

function wall(mesh, x, z, tint, cell, random, sample) {
  const eastWest = tileType(cell, x - 1, z) === 'wall' || tileType(cell, x + 1, z) === 'wall';
  const northSouth = tileType(cell, x, z - 1) === 'wall' || tileType(cell, x, z + 1) === 'wall';
  const width = eastWest ? 1.005 : 0.79;
  const depth = northSouth ? 1.005 : 0.79;
  const xMid = x + 0.5;
  const zMid = z + 0.5;
  const height = 0.78 + random * 0.30;
  mesh.box(xMid, 0, zMid, width - 0.045, height, depth - 0.045, shade(tint, 0.64));
  for (let row = 0; row < 3; row++) {
    const space = 0.019;
    const ratio = 0.32 + 0.32 * sample(18 + row);
    const rock = shade(tint, 0.91 + 0.20 * sample(22 + row));
    const main = (eastWest || !northSouth) ? width : depth;
    const slices = [main * ratio, main * (1 - ratio)];
    let offset = -main / 2;
    for (const [index, slice] of slices.entries()) {
      const midpoint = offset + slice / 2;
      const brick = shade(rock, index === 0 ? 0.94 : 1.07);
      const y = 0.04 + row * (height - 0.07) / 3;
      const edge = (height - 0.07) / 3 - space;
      if (eastWest || !northSouth) mesh.box(xMid + midpoint, y, zMid, slice - space, edge, depth, brick);
      else mesh.box(xMid, y, zMid + midpoint, width, edge, slice - space, brick);
      offset += slice;
    }
  }
  mesh.box(xMid, height - 0.042, zMid, width, 0.083, depth, shade(tint, 1.18));
  if (random > 0.83) {
    mesh.box(xMid - 0.17, height + 0.042, zMid + 0.05, 0.20, 0.15, 0.22, shade(tint, 0.95), random);
  }
  if (random < 0.10 && tileType(cell, x, z + 1) === 'stone') {
    mesh.box(xMid, 0.68, zMid + depth / 2, 0.12, 0.06, 0.19, [0.23, 0.20, 0.15]);
    mesh.pillar(xMid, 0.73, zMid + depth / 2 + 0.105, 0.065, 0.09, 0.06, [0.37, 0.29, 0.18]);
    mesh.pillar(xMid, 0.79, zMid + depth / 2 + 0.105, 0.055, 0, 0.19, [1.0, 0.60, 0.20], 5);
    mesh.pillar(xMid, 0.80, zMid + depth / 2 + 0.106, 0.033, 0, 0.10, [1.0, 0.89, 0.50], 5);
  }
}

export function shallowWaterJoins(map, x, z, nextX, nextZ) {
  return tileType(map, x, z) === 'shallow-water' && tileType(map, nextX, nextZ) === 'shallow-water'
    && elevationAt(map, x, z) === elevationAt(map, nextX, nextZ);
}

function water(mesh, x, z, tint, map, sample, shallow) {
  const surface = shallow ? -.035 : -.070;
  if (shallow) tint = PALETTE['shallow-water'];
  floor(mesh, x, z, tint, surface);
  const w = sample(10);
  const ripple = shade(tint, 1.18 + w * 0.23);
  for (let index = 0; index < 3; index++) {
    const px = x + 0.1 + 0.35 * sample(14 + index);
    const pz = z + 0.16 + index * 0.29 + 0.09 * w;
    mesh.box(px + 0.14, surface + .003, pz, 0.18 + 0.25 * w, 0.004 + 0.003 * index, 0.011 + 0.015 * w, ripple);
  }
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const neighbor = tileType(map, x + dx, z + dy);
    if (shallow && (shallowWaterJoins(map, x, z, x + dx, z + dy) || neighbor === 'water')) continue;
    if (!shallow && neighbor === 'water') continue;
    const inset = shallow ? .474 : .449;
    const rim = shallow ? .052 : .103;
    const bank = shade(tint, shallow ? .82 : .78);
    mesh.box(x + .5 + dx * inset, surface, z + .5 + dy * inset, dx ? rim : 1, shallow ? .014 : .045, dy ? rim : 1, bank);
  }
}

export function terrainMesh(map, { board = true, scenery = true, travelFloor = false } = {}) {
  const mesh = new Mesh();
  const edge = [0.17, 0.18, 0.15];
  const pitDepth = map.tiles.some(row => row.includes('pit')) ? 1.25 : 0;
  const baseY = Math.min(0, ...Object.values(map.elevations ?? {})) - .55 - pitDepth;
  if (board) {
    mesh.box(map.width / 2, baseY, map.height / 2, map.width, .46, map.height, edge);
    mesh.box(map.width / 2, baseY - .06, map.height / 2, map.width + .08, .075, map.height + .08, shade(edge, .82));
  }
  if (!scenery) return mesh;
  const connections = getElevationConnections(map);
  const ramps = new Set(connections.filter(connection => connection.type !== 'ladder').map(({ low }) => `${low.x},${low.y}`));
  for (let z = 0; z < map.height; z++) {
    const row = z + (map.travelRowOffset ?? 0);
    for (let x = 0; x < map.width; x++) {
      const type = tileType(map, x, z);
      if (type === 'void') {
        if (!travelFloor) floor(mesh, x, z, PALETTE.void);
        continue;
      }
      const level = elevationAt(map, x, z);
      const ramp = ramps.has(`${x},${z}`);
      const sample = channel => seeded(x, row, channel);
      const random = sample(0);
      const tint = tileTint(type, x, row, random);
      const start = mesh.values.length;
      if (ramp || (!recessedTiles.has(type) && (!travelFloor || level !== 0))) {
        floor(mesh, x, z, ramp ? tint : floorTint(type, tint));
      }
      if (!ramp) {
        if (type === 'wood') {
          planks(mesh, x, z, tint, sample);
        } else if (type === 'stone') {
          pavement(mesh, x, z, tint, sample);
        } else if (['water', 'shallow-water'].includes(type)) {
          water(mesh, x, z, tint, map, sample, type === 'shallow-water');
        } else if (type === 'pit') {
          floor(mesh, x, z, tint, -1.25);
          for (const [dx, dz] of CARDINAL_DIRECTIONS) {
            if (tileType(map, x + dx, z + dz) === 'pit') continue;
            mesh.box(x + .5 + dx * .47, -1.25, z + .5 + dz * .47, dx ? .06 : 1, 1.25, dz ? .06 : 1, shade(tint, 1.5));
          }
        } else if (type === 'lava') {
          floor(mesh, x, z, tint, -.07);
          for (let index = 0; index < 4; index++) {
            mesh.pillar(x + .20 + sample(8 + index) * .60, -.062, z + .17 + index * .21, .13 + random * .09, .16, .013,
              [1, .37 + random * .18, .12], 6, random + index, .60);
          }
        } else if (type === 'grate') {
          floor(mesh, x, z, [.13, .11, .10], -.13);
          for (let index = 0; index < 6; index++) {
            mesh.box(x + .08 + index * .168, 0, z + .5, .047, .03, 1, tint);
            mesh.box(x + .5, 0, z + .08 + index * .168, 1, .03, .047, tint);
          }
        } else {
          if (type === 'wall') wall(mesh, x, z, tint, map, random, sample);
          if (type === 'tree') tree(mesh, x, z, random);
          if (type === 'grass' || type === 'tree') grassScenery(mesh, x, z, tint, sample);
          if ((type === 'sand' || type === 'road') && random > 0.18) {
            for (let index = 0; index < 5; index++) {
              const px = x + 0.08 + 0.84 * sample(index + 8);
              const pz = z + 0.10 + 0.80 * sample(index + 13);
              mesh.pillar(px, 0, pz, 0.024 + random * 0.025, 0.018, 0.008 + random * 0.014, shade(tint, 0.76 + index * 0.10), 4, random * 6);
            }
          }
          if (type === 'rubble') {
            for (let index = 0; index < 6; index++) {
              const size = .035 + sample(index + 3) * .14;
              mesh.pillar(x + .16 + .66 * sample(index + 12), 0, z + .13 + .74 * sample(index + 21),
                size, size * .55, size * .53, shade(tint, .78 + index * .06), 5, random + index);
            }
          }
          if (type === 'ice') {
            for (let index = 0; index < 3; index++) {
              const start = x + .1 + sample(index) * .77;
              mesh.beam([start, .012, z + .09], [start + .07, .015, z + .70 + random * .22], .011, shade(tint, .68), 3);
            }
          }
        }
      }
      if (level) {
        for (let vertex = start + 1; vertex < mesh.values.length; vertex += 10) mesh.values[vertex] += level;
      }
      for (const [dx, dz] of CARDINAL_DIRECTIONS) {
        const next = map.tiles[z + dz]?.[x + dx];
        const lower = next ? elevationAt(map, x + dx, z + dz) : baseY + .46;
        if (level <= lower || next === 'unseen' || next === 'void' || type === 'unseen' || (!next && !level && !pitDepth && baseY === -.55)) continue;
        const a = [x + (dx > 0 ? 1 : 0), level, z + (dz > 0 ? 1 : 0)];
        const b = [x + (dx < 0 ? 0 : 1), level, z + (dz < 0 ? 0 : 1)];
        mesh.quad(a, [a[0], lower, a[2]], [b[0], lower, b[2]], b, shade(tint, .53));
      }
    }
  }
  for (const connection of connections) addElevationConnection(mesh, map, connection);
  return mesh;
}

function terrainSurfaceTint(map, x, y) {
  const row = y + (map.travelRowOffset ?? 0);
  const type = tileType(map, x, y);
  return type === 'shallow-water' ? PALETTE[type] : tileTint(type, x, row, seeded(x, row));
}

function blendTint(start, end, progress) {
  return start.slice(0, 3).map((channel, index) => mix(channel, end[index], progress));
}

function stairSide(map, low, high, offsetX, offsetY) {
  const neighborLow = { x: low.x + offsetX, y: low.y + offsetY };
  const neighborHigh = { x: high.x + offsetX, y: high.y + offsetY };
  const joined = elevationLinkAt(map, neighborLow, neighborHigh) === 'stairs'
    && elevationAt(map, neighborLow.x, neighborLow.y) === low.height
    && elevationAt(map, neighborHigh.x, neighborHigh.y) === high.height
    && [neighborLow, neighborHigh].every(({ x, y }) => map.tiles[y]?.[x]
      && !BLOCKED_TILES.has(map.tiles[y][x]) && map.tiles[y][x] !== 'unseen');
  const edgeTint = (point, neighbor) => {
    const tint = terrainSurfaceTint(map, point.x, point.y);
    return joined ? blendTint(tint, terrainSurfaceTint(map, neighbor.x, neighbor.y), .5) : tint;
  };
  const bottom = edgeTint(low, neighborLow);
  const top = edgeTint(high, neighborHigh);
  return { joined, tint: progress => blendTint(bottom, top, progress) };
}

function addTerrainStairs(mesh, map, low, high, at, dx, dz) {
  const lift = high.height - low.height;
  const steps = lift * 5;
  const left = stairSide(map, low, high, dz, -dx);
  const right = stairSide(map, low, high, -dz, dx);
  for (let index = 0; index < steps; index++) {
    const start = index / steps, end = (index + 1) / steps;
    const front = start - .5, back = end - .5;
    const bottom = low.height + lift * start, top = low.height + lift * end;
    const frontLeft = at(front, top, -.5), frontRight = at(front, top, .5);
    const backLeft = at(back, top, -.5), backRight = at(back, top, .5);
    const leftStart = left.tint(start), leftEnd = left.tint(end);
    const rightStart = right.tint(start), rightEnd = right.tint(end);
    mesh.quad(frontLeft, frontRight, backRight, backLeft, leftStart, rightStart, rightEnd, leftEnd);
    mesh.quad(at(front, bottom, -.5), at(front, bottom, .5), frontRight, frontLeft,
      leftStart, rightStart, rightStart, leftStart);

    // The exposed cheeks use the same shadow tint as the adjacent height cuts.
    if (!left.joined) {
      mesh.quad(at(front, low.height, -.5), frontLeft, backLeft, at(back, low.height, -.5),
        shade(leftStart, .53), shade(leftStart, .53), shade(leftEnd, .53), shade(leftEnd, .53));
    }
    if (!right.joined) {
      mesh.quad(at(front, low.height, .5), at(back, low.height, .5), backRight, frontRight,
        shade(rightStart, .53), shade(rightEnd, .53), shade(rightEnd, .53), shade(rightStart, .53));
    }
  }
}

function addElevationConnection(mesh, map, { low, high, type }) {
  const dx = high.x - low.x;
  const dz = high.y - low.y;
  const lift = high.height - low.height;
  const wood = [.54, .34, .20];
  const at = (distance, y, across) => [low.x + .5 + dx * distance - dz * across, y, low.y + .5 + dz * distance + dx * across];
  if (type === 'ladder') {
    for (const side of [-1, 1]) {
      mesh.beam(at(.39, low.height + .05, .29 * side), at(.46, high.height + .25, .29 * side), .036, wood, 5);
    }
    for (let rung = .16; rung < lift + .15; rung += .19) {
      const reach = .39 + .07 * Math.min(1, rung / lift);
      mesh.beam(at(reach, low.height + rung, -.29), at(reach, low.height + rung, .29), .030, shade(wood, 1.16), 5);
    }
  } else if (type === 'stairs') {
    addTerrainStairs(mesh, map, low, high, at, dx, dz);
  } else {
    const tint = PALETTE[tileType(map, low.x, low.y)];
    const upper = PALETTE[tileType(map, high.x, high.y)];
    const blend = factor => tint.map((channel, i) => mix(channel, upper[i], factor));
    for (let segment = 0; segment < 4; segment++) {
      const a = segment / 4, b = (segment + 1) / 4;
      mesh.quad(at(a - .5, low.height + lift * a, -.5), at(a - .5, low.height + lift * a, .5),
        at(b - .5, low.height + lift * b, .5), at(b - .5, low.height + lift * b, -.5), blend((a + b) / 2));
    }
    const lowerLeft = at(-.5, low.height, -.5), lowerRight = at(-.5, low.height, .5);
    mesh.triangle(lowerLeft, at(.5, high.height, -.5), at(.5, low.height, -.5), shade(tint, .57));
    mesh.triangle(lowerRight, at(.5, low.height, .5), at(.5, high.height, .5), shade(tint, .57));
  }
}

export function gridMesh(map) {
  const mesh = new Mesh();
  const tint = [0.16, 0.17, 0.15, 0.38];
  if (Object.keys(map.elevations ?? {}).length || map.tiles?.some(row => row.includes('void') || row.includes('shallow-water'))) {
    for (let z = 0; z < map.height; z++) {
      for (let x = 0; x < map.width; x++) {
        if (['pit', 'void', 'unseen'].includes(tileType(map, x, z))) continue;
        const y = elevationAt(map, x, z) + .046;
        for (const [dx, dz] of CARDINAL_DIRECTIONS) {
          if (shallowWaterJoins(map, x, z, x + dx, z + dz)) continue;
          mesh.box(x + .5 + dx * .491, y, z + .5 + dz * .491, dx ? .017 : 1, .001, dz ? .017 : 1, tint);
        }
      }
    }
    return mesh;
  }
  for (let x = 0; x <= map.width; x++) {
    mesh.box(x, 0.046, map.height / 2, 0.017, 0.001, map.height, tint);
  }
  for (let y = 0; y <= map.height; y++) {
    mesh.box(map.width / 2, 0.046, y, map.width, 0.001, 0.017, tint);
  }
  return mesh;
}

function weaponDirection(yaw, pitch) {
  return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}

function weaponAxes(hand, direction) {
  const right = normalize([direction[2], 0, -direction[0]]);
  const normal = cross(direction, right);
  return (length, side = 0, edge = 0) => hand.map((value, i) => value + direction[i] * length + right[i] * side + normal[i] * edge);
}

function bladeDimensions(id) {
  const long = /longsword|greatsword/.test(id);
  return {
    length: /greatsword/.test(id) ? 1.0 : long ? .79 : /dagger/.test(id) ? .37 : /rapier/.test(id) ? .71 : .56,
    width: /rapier/.test(id) ? .026 : /greatsword/.test(id) ? .075 : long ? .058 : .047,
    curve: /scimitar/.test(id) ? .12 : 0,
  };
}

function heldWeapon(mesh, id, hand, direction, worldPoint, shades, covered = false) {
  if (/unarmed|bite|claw|fist|slam|kick|talon|hoof/.test(id)) return { hand: worldPoint(hand), tip: worldPoint(hand) };
  const { steel, brass, leather } = shades;
  const local = weaponAxes(hand, direction);
  const point = (...args) => worldPoint(local(...args));
  const beam = (from, to, width, color, faces) => mesh.beam(worldPoint(from), worldPoint(to), width, color, faces);
  if (/bow/.test(id)) {
    const crossbow = /crossbow/.test(id);
    if (crossbow) {
      beam(local(-.25), local(.29), .042, leather, 4);
      beam(local(.10, -.30), local(.10, .30), .026, brass, 4);
      beam(local(.10, -.30), local(-.05), .008, [.78, .71, .56], 3);
      beam(local(-.05), local(.10, .30), .008, [.78, .71, .56], 3);
    } else {
      beam(local(-.40), local(-.22, -.15), .027, brass, 4);
      beam(local(-.22, -.15), local(.23, -.15), .030, shade(brass, .83), 4);
      beam(local(.23, -.15), local(.44), .027, brass, 4);
      beam(local(.44), local(-.40), .007, [.78, .71, .56], 3);
    }
    return { hand: worldPoint(hand), grip: worldPoint(hand), tip: point(crossbow ? .29 : .11) };
  }
  if (/staff|spear|javelin|trident|glaive|halberd|pike|blowgun|lance/.test(id)) {
    const staff = /staff|blowgun/.test(id);
    const tip = /pike|glaive|halberd|lance/.test(id) ? 1.13 : .91;
    beam(local(-.43), local(tip - (staff ? 0 : .19)), .029, shade(brass, .68), 5);
    if (!staff) {
      mesh.triangle(point(tip), point(tip - .31, -.075), point(tip - .21, .075), shade(steel, 1.56));
      mesh.triangle(point(tip), point(tip - .21, .075), point(tip - .24, 0, .035), shade(steel, 1.26));
      if (/trident|halberd/.test(id)) beam(local(tip - .27, -.10), local(tip - .07, -.12), .024, shade(steel, 1.35), 4);
    }
    return { hand: worldPoint(hand), grip: worldPoint(hand), tip: point(tip) };
  }
  if (/axe|hammer|maul|mace|morningstar|club|pick|flail/.test(id)) {
    const length = /maul|greataxe|greatclub/.test(id) ? .69 : .55;
    beam(local(-.14), local(length), .035, shade(brass, .68), 5);
    if (/axe|pick/.test(id)) {
      mesh.quad(point(length - .04, -.02), point(length + .055), point(length + .14, .23), point(length - .13, .25), shade(steel, 1.35));
      mesh.triangle(point(length + .055), point(length + .14, .23), point(length + .04, .17, .04), shade(steel, 1.54));
    } else {
      beam(local(length - .08, -.12), local(length + .02, .12), /club/.test(id) ? .058 : .080, /club/.test(id) ? leather : shade(steel, 1.21), 5);
    }
    return { hand: worldPoint(hand), grip: worldPoint(hand), tip: point(length, /axe|pick/.test(id) ? .23 : .11) };
  }
  if (/whip|sling|net/.test(id)) {
    beam(local(-.12), local(.22), .032, leather, 4);
    beam(local(.22), local(.63, .16), .018, shade(leather, 1.44), 4);
    beam(local(.63, .16), local(.94, -.04), .012, shade(leather, 1.71), 4);
    return { hand: worldPoint(hand), grip: point(.14), tip: point(.94, -.04) };
  }
  const { length, width, curve } = bladeDimensions(id);
  beam(local(-.16), local(.11), .034, leather, 5);
  beam(local(-.155, -.027), local(-.155, .027), .041, brass, 5);
  beam(local(.09, -.12), local(.09, .12), .030, brass, 5);
  if (covered) return { hand: worldPoint(hand), tip: point(.09) };
  const a = point(.12, -width);
  const b = point(.12, width);
  const c = point(length - .11, width * .64 + curve);
  const d = point(length - .14, -width * .64 + curve);
  const ridge = point(.13, 0, .026);
  const high = point(length - .12, curve, .022);
  const tip = point(length, curve);
  mesh.quad(a, ridge, high, d, shade(steel, 1.37));
  mesh.quad(ridge, b, c, high, shade(steel, 1.81));
  mesh.triangle(d, high, tip, shade(steel, 1.49));
  mesh.triangle(high, c, tip, shade(steel, 1.73));
  mesh.quad(b, a, d, c, shade(steel, 1.23));
  return { hand: worldPoint(hand), grip: point(.11), tip };
}

const creatureShapes = {
  dragon: dragonShape, wyvern: dragonShape, 'dragon-turtle': dragonShape, canine: beastShape, feline: beastShape,
  bear: beastShape, hoofed: beastShape, 'winged-beast': beastShape, bird: birdShape, bat: birdShape, reptile: reptileShape,
  dinosaur: reptileShape, ape: apeShape, spider: arthropodShape, insect: arthropodShape, crustacean: arthropodShape,
  serpent: serpentShape, aquatic: aquaticShape, tentacled: tentacledShape, 'air-elemental': elementalShape,
  'earth-elemental': elementalShape, 'fire-elemental': elementalShape, 'water-elemental': elementalShape,
};
const specialCreatureShapes = Object.fromEntries(
  ['centaur', 'skeleton', 'specter', 'ooze', 'plant', 'fungus', 'swarm', 'animated-object', 'orb', 'mimic', 'cloaker', 'echo-weaver'].map(model => [model, specialCreatureShape]),
);

function wearWeapon(mesh, id, pose, transform, shades) {
  const { grip, yaw, pitch, sheath } = pose.mount;
  const axis = weaponAxes(grip, weaponDirection(yaw, pitch));
  const at = (...args) => transform(axis(...args));
  const { brass, leather } = shades;
  if (sheath) {
    const { length, width, curve } = bladeDimensions(id);
    const bend = at(length * .72, curve * .49);
    mesh.beam(at(.115), bend, width + .017, shade(leather, .92), 6);
    mesh.beam(bend, at(length, curve), width * .80 + .012, shade(leather, .87), 6);
    mesh.beam(at(.116), at(.174), width + .023, brass, 6);
    mesh.beam(at(length - .058, curve * .94), at(length, curve), width + .012, shade(brass, .82), 6);
  } else if (pose.secured) {
    // A strap joins the grip to the belt or shoulder instead of floating beside the model.
    const hip = grip[0] < 0;
    const mount = hip ? [-.21, .62, .03] : [.17, .88, .16];
    mesh.beam(transform(mount), at(.16), .035, leather, 4);
    mesh.beam(at(.13), at(.19), .057, shade(brass, .78), 5);
  }
  heldWeapon(mesh, id, pose.weaponGrip, weaponDirection(pose.yaw, pose.pitch), transform, shades, sheath && pose.secured);
}

function creatureBounds(mesh, start, x, z, floor) {
  let height = .28;
  let radius = .32;
  for (let i = start; i < mesh.values.length; i += 10) {
    height = Math.max(height, mesh.values[i + 1] - floor);
    radius = Math.max(radius, Math.hypot(mesh.values[i] - x, mesh.values[i + 2] - z));
  }
  return { height, radius };
}

export function actorMesh(mesh, actor, state, flags) {
  const { moving, phase, airborne, swimming, jumping = 0 } = state;
  const { defeat } = flags;
  const gait = defeat?.amount ? 0 : state.gait;
  const climbing = state.climb && !defeat?.amount && !flags.reducedMotion;
  const floorHeight = state.floor ?? 0;
  const { action, reaction, seat, emote, sleep, tavern, manoeuvre } = flags;
  const drink = climbing ? null : flags.drink;
  const meal = climbing ? null : flags.meal;
  const x = state.x + (flags.reducedMotion ? 0 : reaction?.offsetX ?? 0);
  const z = state.z + (flags.reducedMotion ? 0 : reaction?.offsetZ ?? 0);
  const heading = action?.yaw ?? manoeuvre?.yaw ?? tavern?.yaw ?? seat?.yaw ?? state.yaw;
  const recline = sleep?.blend ?? 0;
  const turn = (sleep?.yaw ?? heading) - heading;
  const yaw = heading + Math.atan2(Math.sin(turn), Math.cos(turn)) * recline;
  const collapsed = defeat?.amount >= .95;
  const hit = flags.selected || flags.hovering;
  const amber = [0.93, 0.73, 0.40];
  const faction = actor.kind === 'enemy' && !actor.isCompanion ? [0.80, 0.29, 0.22] : [0.46, 0.70, 0.66];
  const accent = color(actor.color, actor.kind === 'npc' ? [0.56, 0.43, 0.31] : faction);
  const base = state.groundFloor ?? floorHeight;
  const space = spaceWidth(actor);
  const widthScale = sizeModelScale(actor.size);
  const shadow = [0.13, 0.15, 0.12, collapsed ? 0.26 : 0.42];
  if (!climbing) mesh.ring(x + 0.07, base + 0.053, z + 0.08, space * (collapsed ? .52 : .44), space * (collapsed ? .52 : .44), shadow, 18, .69);
  if (!climbing && (space !== 1 || hit || flags.active || flags.controlled)) {
    const tint = flags.active ? amber : faction;
    const radius = space / 2 - .031;
    const rim = hit || flags.active || flags.controlled ? .033 : .018;
    if (space === 1) mesh.ring(x, base + .061, z, radius, rim, tint, 30);
    else {
      const height = base + .062;
      const edge = hit || flags.active || flags.controlled ? tint : [...tint, .69];
      mesh.box(x, height, z - radius, space - .062, .002, rim, edge);
      mesh.box(x, height, z + radius, space - .062, .002, rim, edge);
      mesh.box(x - radius, height, z, rim, .002, space - .062, edge);
      mesh.box(x + radius, height, z, rim, .002, space - .062, edge);
    }
  }
  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  const player = actor.kind === 'player';
  const visual = player ? null : resolveCreatureVisual(actor);
  const ancestry = player ? actor.ancestryId : ({ kobold: 'dragonborn', goblin: 'orc', giant: 'goliath', fiend: 'tiefling' })[visual.model];
  const styles = { bandit: 'tunic', guard: 'mantle', caster: 'robe', pirate: 'coat', giant: 'tunic', undead: 'mantle' };
  const design = player ? normalizeMiniature(actor.miniature, actor) : normalizeMiniature({
    skinTone: visual.bodyColor, outfit: styles[visual.model] ?? 'cloak',
    hairStyle: ['skeleton', 'construct', 'undead', 'kobold', 'fiend'].includes(visual.model) ? 'bald' : 'short',
  });
  const heightScale = player ? miniatureHeight(design) * sizeModelScale(actor.size) : visual.scale;
  const proportions = miniatureProportions(design, ancestry);
  const bodyColor = visual ? color(visual.bodyColor) : null;
  const trimColor = visual ? color(visual.accentColor) : accent;
  const attack = action?.strength ?? 0;
  // Roll backward around the waist, then settle onto the bedding along its long axis.
  const bedAngle = recline * Math.PI / 2;
  const bedCos = Math.cos(bedAngle), bedSin = Math.sin(bedAngle);
  const hip = .60 * heightScale;
  const prone = sleep ? 0 : Math.max(defeat?.amount ?? 0, manoeuvre?.prone ?? 0);
  const sideAngle = (defeat?.roll ?? 0) * prone * .60;
  const sideCos = Math.cos(sideAngle), sideSin = Math.sin(sideAngle);
  const groundAngle = prone * Math.PI / 2;
  const groundCos = Math.cos(groundAngle), groundSin = Math.sin(groundAngle);
  const bedScale = sleep ? Math.min(1, sleep.length / (heightScale * 1.26)) : 1;
  const bedX = mix(x, sleep?.x ?? x, recline);
  const bedZ = mix(z, sleep?.z ?? z, recline);
  const bedY = mix(floorHeight + hip, (sleep?.y ?? floorHeight) + .16 * widthScale, recline);
  const stride = Math.sin(phase) * gait * (1 - attack) * (1 - prone * .2);
  const lift = Math.cos(phase) * gait * (1 - attack) * (1 - prone * .2);
  const sit = seat?.blend ?? 0;
  const posture = action?.stance;
  const lean = (swimming ? -.22 : jumping * .13) + (posture?.[6] ?? (meal?.reach ?? 0) * .11) * (flags.reducedMotion ? .35 : 1);
  const gesture = emote?.strength ?? 0;
  const crouch = (posture?.[7] ?? 0) + gesture * (emote?.crouch ?? 0);
  const torsoTwist = (posture?.[5] ?? 0) + gesture * (emote?.twist ?? 0);
  const bend = gesture * (emote?.bend ?? 0);
  const bendCos = Math.cos(bend), bendSin = Math.sin(bend);
  const rise = sit ? 0 : gesture * (emote?.rootLift ?? 0);
  const seatDrop = (.55 * heightScale - (seat?.height ?? .36)) * sit;
  const motion = flags.reducedMotion ? 0 : (state.now ?? 0) / 220;
  const bob = flags.reducedMotion ? 0 : airborne ? Math.sin(motion) * .06 : (1 - Math.cos(phase * 2)) * gait * .022;
  const shape = visual && (creatureShapes[visual.model] ?? specialCreatureShapes[visual.model]);
  const origin = mesh.values.length;
  const point = (px, y, pz) => {
    const appear = flags.reveal ?? 1;
    const upper = Math.max(0, Math.min(1, (y - .22) / .54));
    const weight = upper * torsoTwist;
    if (!shape) [px, y, pz] = proportions(px, y, pz);
    else {
      pz -= attack * .12;
      y += attack * .11;
    }
    if (bend && y > .53) {
      const aboveHip = y - .53;
      [y, pz] = [.53 + aboveHip * bendCos + pz * bendSin, pz * bendCos - aboveHip * bendSin];
    }
    const ox = (px * Math.cos(weight) - pz * Math.sin(weight)) * widthScale;
    const oz = (pz * Math.cos(weight) + px * Math.sin(weight) - upper * lean + upper * (reaction?.shock ?? 0) * .085) * widthScale;
    const altitude = Math.max(.035, ((y + bob + rise - upper * crouch) * heightScale - upper * seatDrop) * appear);
    if (prone > 0) {
      const fromHip = altitude - hip;
      const level = fromHip * groundCos - oz * groundSin;
      const side = ox * sideCos - level * sideSin;
      const height = Math.max(.05, mix(hip, .16 * widthScale, prone) + ox * sideSin + level * sideCos);
      const depth = oz * groundCos + fromHip * groundSin * .83;
      return [x + cosine * side - sine * depth, floorHeight + height, z + sine * side + cosine * depth];
    }
    const face = oz;
    const normalY = altitude;
    if (sleep) {
      const fromHip = normalY - hip;
      const depth = face * bedCos + fromHip * bedSin * bedScale;
      const height = fromHip * bedCos - face * bedSin;
      return [bedX + cosine * ox - sine * depth, bedY + height, bedZ + sine * ox + cosine * depth];
    }
    return [x + cosine * ox - sine * face, floorHeight + normalY, z + sine * ox + cosine * face];
  };
  const geometry = creatureGeometry(mesh, point);
  if (shape) {
    const anchors = shape(geometry, { ...visual, body: bodyColor, trim: trimColor, stride, lift,
      phase: airborne || !moving ? motion : phase, airborne,
      strike: attack + (meal?.nod ?? 0) * .7 + (tavern?.grip ?? 0) * .25 + (manoeuvre?.effort ?? 0) * .55 });
    if (drink) {
      const [mouthX, mouthY, mouthZ] = anchors.tip ?? anchors.head;
      const mouth = [mouthX, mouthY - .04, mouthZ - .035];
      const rest = [mouthX + .22, mouthY - .27, mouthZ - .045];
      heldDrink(mesh, point, drinkingGrip(rest, mouth, drink), drink);
    }
    if (meal) {
      const head = anchors.head;
      const mouthAtTip = anchors.tip && Math.hypot(...head.map((axis, index) => axis - anchors.hand[index])) < .26;
      const [mx, my, mz] = mouthAtTip ? anchors.tip : [head[0], head[1] - .09, head[2] - .12];
      const mouth = [mx, my - .035, mz - .04];
      const restsBelow = [mx, my - .24, mz - .15];
      heldFood(mesh, point, eatingGrip(restsBelow, mouth, meal), mouth, meal);
    }
    return {
      ...Object.fromEntries(Object.entries(anchors).map(([key, value]) => [key, point(...value)])),
      ...creatureBounds(mesh, origin, bedX, bedZ, floorHeight),
      ground: [x, floorHeight + .05, z],
    };
  }
  const { box, pillar } = geometry;
  const limb = (from, to, width, tint) => mesh.beam(from, to, width, tint, 5, point);
  const skin = bodyColor ?? color(design.skinTone);
  const leather = [0.24, 0.19, 0.17];
  const steel = [0.54, 0.57, 0.54];
  const brass = [0.77, 0.60, 0.34];
  const armorId = actor.armorId ?? (visual?.model === 'guard' ? 'chain-mail' : undefined);
  const outfit = player || armorId ? armorAppearance(armorId, trimColor) : undefined;
  const armor = outfit?.tint ?? shade(trimColor, .92);
  const shoulders = outfit?.detail ? shade(armor, 1.23) : shade(accent, 1.15);
  const leggings = outfit && !outfit.greaves ? shade(accent, .65) : shade(armor, .72);
  const scale = 1;
  for (const side of [-1, 1]) {
    const kneel = gesture * (emote?.kneel ?? 0);
    const danceStep = gesture * (emote?.step ?? 0) * side;
    const plantedZ = stride * side * .221 - sit * .33 - (side > 0 ? attack * .115 : -attack * .06);
    const footZ = airborne ? side * .09 + .07 : climbing ? -.105 + side * Math.cos(phase) * .035
      : plantedZ - side * kneel * .23 + danceStep * .16;
    const footY = airborne ? .18 : climbing ? .09 + Math.sin(phase) * side * .09 : Math.max(0, lift * side) * 0.080 - bob;
    const knee = [side * 0.124, 0.32 * scale + footY * .27 + sit * .13 - kneel * (side < 0 ? .22 : .09),
      footZ * .57 - .042 - sit * .13 - (side > 0 ? kneel * .11 : 0)];
    box(side * 0.127, 0.049 + footY, footZ - 0.032, 0.134, 0.121, 0.236, leather);
    limb([side * 0.115, 0.54 * scale, 0], knee, 0.082, leggings);
    limb(knee, [side * 0.127, 0.14 + footY, footZ], 0.069, shade(leggings, 1.15));
    if (!outfit || outfit.greaves) {
      box(knee[0], knee[1] - 0.097, knee[2] - 0.044, 0.113, 0.099, 0.093, shade(steel, outfit ? 1.12 : .70));
    }
  }
  pillar(0, 0.46 * scale, 0, 0.21, 0.23, 0.13, shade(armor, 0.75), 6, 0.69);
  pillar(0, 0.58 * scale, 0, 0.20, outfit?.torso ?? .27, 0.37 * scale, armor, 6, 0.74);
  if (outfit) armorDetails(mesh, (a, y, z) => point(a, y * scale, z), outfit);
  box(0, 0.60 * scale, 0, 0.42, 0.063, 0.29, leather);
  box(0, 0.605 * scale, -0.155, 0.070, 0.051, 0.025, brass);
  if (!['skeleton', 'construct'].includes(visual?.model)) miniatureClothing(mesh, point, design.outfit, trimColor, brass, { phase, gait, sit });
  const humanoidWeapon = action?.event.weaponId || visual?.weaponId || actor.weaponId || 'unarmed-strike';
  const idleHand = [.36, .55 * scale, -.06 - stride * .154 - sit * .15];
  const carriedId = carryWeaponId(actor, visual);
  const amount = drawsWeapon(action) ? 0 : (flags.weaponCarry ?? Number(actor.weaponSheathed === true));
  const reachWeapon = !climbing && !drink && !meal && !emote && !sleep && !posture;
  const carry = carriedId && amount > 0
    ? weaponCarryPose(carriedId, reachWeapon ? amount : 1, idleHand, .55, /bow|staff/.test(carriedId) ? 1.43 : -.77)
    : null;
  const headTilt = (drink?.headTilt ?? 0) - (meal?.nod ?? 0) + gesture * (emote?.headTilt ?? 0);
  const tiltCos = Math.cos(headTilt);
  const tiltSin = Math.sin(headTilt);
  // Rock the head around the neck and aim the lip of the cup at the tilted mouth.
  const tiltHead = (x, y, z) => [x, .975 + (y - .975) * tiltCos - z * tiltSin, (y - .975) * tiltSin + z * tiltCos];
  const headPoint = headTilt ? (x, y, z) => y > .70 ? point(...tiltHead(x, y, z)) : point(x, y, z) : point;
  const headParts = headTilt ? {
    ...creatureGeometry(mesh, headPoint),
    limb: (from, to, width, tint) => mesh.beam(from, to, width, tint, 5, headPoint),
  } : { box, pillar, limb };
  const mouth = tiltHead(.014, 1.035, ancestry === 'dragonborn' ? -.294 : -.158);
  const blendGrip = (rest, raised) => raised ? rest.map((value, index) => mix(value, raised[index], gesture)) : rest;
  const hand = meal ? eatingGrip(idleHand, mouth, meal) : drink ? drinkingGrip(tavern ? blendGrip(idleHand, emote?.right) : idleHand, mouth, drink)
    : posture ? [posture[0], posture[1] * scale, posture[2]] : blendGrip(carry?.hand ?? idleHand, emote?.right);
  let offHand;
  let claspedHand;
  for (const side of [-1, 1]) {
    const shoulder = [side * .27, .86 * scale, 0];
    const swing = -stride * side * .154;
    const emptyHand = action?.clip === 'unarmed' && !actor.shieldId
      ? [-.24, (.55 + .32 * attack) * scale, -.06 - .25 * attack]
      : [side * .36, (.55 + (action?.clip === 'spell' ? .30 * attack : .12 * attack)) * scale, swing - .06 - (sit + attack) * .13];
    let grip = climbing ? [side * .29, .95 * scale - side * Math.sin(phase) * .16, -.19]
      : side === 1 ? hand : blendGrip(emptyHand, emote?.left);
    if (swimming && !action && !manoeuvre?.gesture) {
      const stroke = flags.reducedMotion ? 0 : Math.sin(phase * 1.22 + (side < 0 ? Math.PI : 0)) * gait;
      grip = [side * (.43 + .10 * stroke), (.68 + .16 * stroke) * scale, -.30 - .25 * stroke];
    } else if (jumping && !action) {
      grip = [side * (.35 + .09 * jumping), (.60 + .30 * jumping) * scale, .17 * jumping];
    }
    if (sleep && (side < 0 || !meal)) grip = [mix(grip[0], side * .16, recline), mix(grip[1], .60, recline), mix(grip[2], -.16, recline)];
    const elbow = [mix(shoulder[0], grip[0], .55) + side * .085, mix(shoulder[1], grip[1], .56) - .10, mix(shoulder[2], grip[2], .43)];
    const shoulderWidth = outfit?.shoulder ?? .127;
    pillar(side * .255, .80 * scale, 0, shoulderWidth * .82, shoulderWidth, .13, shoulders, 5, .93);
    limb(shoulder, elbow, .069, shade(armor, .74));
    const clasp = manoeuvre?.clasp?.side === side ? manoeuvre.clasp : side === 1 ? tavern?.clasp : null;
    if (clasp) {
      const start = point(...elbow);
      const grasp = point(...grip).map((axis, index) => mix(axis, clasp.point[index], clasp.blend));
      if (side === 1) claspedHand = grasp;
      mesh.beam(start, grasp, .050 * widthScale, skin, 5);
      if (outfit?.greaves) {
        const bracer = grasp.map((part, index) => mix(start[index], part, .69));
        mesh.beam(start, bracer, .063 * widthScale, shade(armor, 1.14), 5);
      }
      mesh.pillar(grasp[0], grasp[1] - .034, grasp[2], .054, .047, .070, skin, 5, yaw);
    } else {
      limb(elbow, grip, .050, skin);
      if (outfit?.greaves) {
        const bracer = grip.map((part, index) => mix(elbow[index], part, .69));
        limb(elbow, bracer, .063, shade(armor, 1.14));
      }
      pillar(grip[0], grip[1] - .034, grip[2], .054, .047, .070, skin, 5);
    }
    if (side === -1) offHand = grip;
  }
  pillar(0, 0.91 * scale, -0.018, 0.101, 0.142, 0.115, skin, 6, 0.90);
  const headgear = design?.showHelmet === false ? undefined : outfit?.helmet;
  if (!headgear || ancestry === 'dragonborn') {
    miniatureFace(mesh, headPoint, headParts, design, skin, ancestry, headgear);
  } else {
    const { box, pillar } = headParts;
    const coif = headgear === 'coif';
    const helmet = headgear ? shade(armor, 1.15) : steel;
    pillar(0, 1.02 * scale, -0.014, coif ? .144 : .158, .134, .15, helmet, 7, .93);
    pillar(0, 1.02 * scale + .15, -0.014, .134, .035, .087, shade(helmet, 1.09), 7, .93);
    if (coif) {
      box(0, 1.011 * scale, -.144, .143, .104, .04, skin);
      if (design) {
        for (const side of [-1, 1]) {
          box(side * .032, 1.082, -.168, .027, .019, .016, color(design.eyeColor));
        }
      } else box(0, 1.082 * scale, -.167, .112, .019, .014, shade(leather, .9));
      pillar(0, .93 * scale, .012, .168, .141, .085, helmet, 7, .92);
    } else {
      box(0, 1.036 * scale, -.159, .195, .045, .021, shade(leather, .66));
      box(0, 1.005 * scale, -.143, .060, .112, .028, brass);
      if (headgear === 'closed') box(0, 1.01 * scale, -.136, .218, .061, .074, shade(helmet, .87));
    }
  }

  speciesDetails(mesh, point, { box, pillar, limb }, ancestry, skin, { phase, gait, sit, helmet: headgear });
  if (visual) humanoidDetails(geometry, visual, skin, trimColor, motion, airborne);

  if (actor.shieldId && recline < .5) {
    const center = climbing ? [-.075, .73 * scale, .28] : [offHand[0] - .11, offHand[1] + .115, offHand[2] - .090];
    shieldMesh(mesh, point, center, climbing ? Math.PI : .49 + stride * .24, climbing ? -.27 : -.10 + stride * .11, accent);
  }

  const idlePitch = /bow|staff/.test(humanoidWeapon) ? 1.43 : -.77;
  const pitch = posture ? posture[4] : idlePitch;
  const facing = posture ? posture[3] : .55;
  const direction = weaponDirection(facing, pitch);
  if (carry) wearWeapon(mesh, carriedId, carry, (local) => point(...local), { steel, brass, leather });
  const spellHand = claspedHand ?? point(...hand);
  if (drink) heldDrink(mesh, point, hand, drink);
  if (meal) heldFood(mesh, point, hand, mouth, meal);
  const weapon = climbing || drink || meal || (emote && !manoeuvre?.displaysWeapon) || recline >= .5 ? { hand: spellHand, tip: spellHand } : action?.clip === 'spell'
    ? { hand: spellHand, tip: [spellHand[0], spellHand[1] + .10, spellHand[2]] }
    : carry && !action ? { hand: spellHand, tip: spellHand }
      : heldWeapon(mesh, humanoidWeapon, hand, direction, (local) => point(...local), { steel, brass, leather });
  return { ...weapon, ...creatureBounds(mesh, origin, bedX, bedZ, floorHeight),
    head: headPoint(0, 1.10, -.10), center: point(0, .72, 0), ground: [x, floorHeight + .05, z] };
}
