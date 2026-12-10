import { color, Mesh, shade } from './world-mesh.mjs';

const PALETTE = {
  grass: [0.30, 0.37, 0.25],
  stone: [0.34, 0.36, 0.34],
  wood: [0.39, 0.27, 0.17],
  wall: [0.30, 0.32, 0.28],
  water: [0.17, 0.30, 0.33],
  tree: [0.29, 0.35, 0.23],
  road: [0.42, 0.37, 0.26],
  sand: [0.52, 0.44, 0.31],
};

export const BLOCKED_TILES = new Set(['water', 'tree', 'wall']);

export function tileType(map, x, y) {
  const value = map.tiles?.[y]?.[x];
  return typeof value === 'string' && Object.hasOwn(PALETTE, value) ? value : 'grass';
}

function seeded(x, y, channel = 0) {
  const number = Math.sin(x * 58.287 + y * 17.414 + channel * 93.314) * 51517.641;
  return number - Math.floor(number);
}

function floor(mesh, x, z, tint, y = 0) {
  mesh.quad([x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z], tint);
}

function grassScenery(mesh, x, z, tint) {
  const first = seeded(x, z, 7);
  if (first < 0.15) {
    const height = 0.06 + first * 0.9;
    const rock = [0.39, 0.39, 0.34];
    mesh.pillar(x + 0.7, 0, z + 0.25, height * 1.25, height * 0.6, height, rock, 5, first, 0.8);
  }
  for (let index = 0; index < 3; index++) {
    const px = x + 0.15 + 0.7 * seeded(x, z, 8 + index);
    const pz = z + 0.15 + 0.7 * seeded(x, z, 11 + index);
    const green = shade(tint, 1.16 + seeded(x, z, 14 + index) * 0.35);
    const lean = 0.04 + 0.06 * first;
    const size = 0.08 + 0.17 * seeded(x, z, 17 + index);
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

function pavement(mesh, x, z, tint) {
  const dark = shade(tint, 0.67);
  floor(mesh, x, z, dark);
  const first = 0.30 + seeded(x, z, 3) * 0.37;
  const second = 0.41 + seeded(x, z, 4) * 0.20;
  const gaps = 0.024;
  const pieces = [
    [0, 0, first, second],
    [first, 0, 1 - first, second],
    [0, second, 1 - first, 1 - second],
    [1 - first, second, first, 1 - second],
  ];
  for (const [index, [px, pz, width, length]] of pieces.entries()) {
    const stone = shade(tint, 0.83 + 0.32 * seeded(x, z, index + 5));
    mesh.box(x + px + width / 2, 0, z + pz + length / 2, width - gaps, 0.026, length - gaps, stone);
  }
}

function planks(mesh, x, z, tint) {
  floor(mesh, x, z, shade(tint, 0.59));
  for (let index = 0; index < 5; index++) {
    const px = x + 0.1 + index * 0.2;
    const factor = 0.82 + 0.36 * seeded(x, z, index + 6);
    mesh.box(px, 0, z + 0.5, 0.184, 0.035, 0.989, shade(tint, factor));
    if (index % 2 === 0) {
      for (const end of [0.07, 0.94]) {
        mesh.box(px, 0.035, z + end, 0.022, 0.008, 0.022, shade(tint, 0.47));
      }
    }
  }
}

function wall(mesh, x, z, tint, cell, random) {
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
    const ratio = 0.32 + 0.32 * seeded(x, z, 18 + row);
    const rock = shade(tint, 0.91 + 0.20 * seeded(x, z, 22 + row));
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

function water(mesh, x, z, tint, map) {
  floor(mesh, x, z, tint, -0.070);
  const w = seeded(x, z, 10);
  const ripple = shade(tint, 1.18 + w * 0.23);
  for (let index = 0; index < 3; index++) {
    const px = x + 0.1 + 0.35 * seeded(x, z, 14 + index);
    const pz = z + 0.16 + index * 0.29 + 0.09 * w;
    mesh.box(px + 0.14, -0.073, pz, 0.18 + 0.25 * w, 0.004 + 0.003 * index, 0.011 + 0.015 * w, ripple);
  }
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    if (tileType(map, x + dx, z + dy) === 'water') continue;
    const bank = shade(tint, 0.78);
    mesh.box(x + 0.5 + dx * 0.449, -0.071, z + 0.5 + dy * 0.449, dx ? 0.103 : 1, 0.045, dy ? 0.103 : 1, bank);
  }
}

export function terrainMesh(map) {
  const mesh = new Mesh();
  const edge = [0.17, 0.18, 0.15];
  mesh.box(map.width / 2, -0.55, map.height / 2, map.width, 0.46, map.height, edge);
  mesh.box(map.width / 2, -0.61, map.height / 2, map.width + 0.08, 0.075, map.height + 0.08, shade(edge, 0.82));
  for (let z = 0; z < map.height; z++) {
    for (let x = 0; x < map.width; x++) {
      const type = tileType(map, x, z);
      const random = seeded(x, z);
      const mood = 0.98 + 0.08 * Math.sin(x * 0.41 + z * 0.44);
      const tint = shade(PALETTE[type], (0.88 + random * 0.24) * mood);
      if (type === 'wood') {
        planks(mesh, x, z, tint);
      } else if (type === 'stone') {
        pavement(mesh, x, z, tint);
      } else if (type === 'water') {
        water(mesh, x, z, tint, map);
      } else {
        floor(mesh, x, z, tint);
        if (type === 'wall') wall(mesh, x, z, tint, map, random);
        if (type === 'tree') tree(mesh, x, z, random);
        if (type === 'grass' || type === 'tree') grassScenery(mesh, x, z, tint);
        if ((type === 'sand' || type === 'road') && random > 0.18) {
          for (let index = 0; index < 5; index++) {
            const px = x + 0.08 + 0.84 * seeded(x, z, index + 8);
            const pz = z + 0.10 + 0.80 * seeded(x, z, index + 13);
            mesh.pillar(px, 0, pz, 0.024 + random * 0.025, 0.018, 0.008 + random * 0.014, shade(tint, 0.76 + index * 0.10), 4, random * 6);
          }
        }
      }
    }
  }
  return mesh;
}

export function gridMesh(map) {
  const mesh = new Mesh();
  const tint = [0.16, 0.17, 0.15, 0.38];
  for (let x = 0; x <= map.width; x++) {
    mesh.box(x, 0.046, map.height / 2, 0.017, 0.001, map.height, tint);
  }
  for (let y = 0; y <= map.height; y++) {
    mesh.box(map.width / 2, 0.046, y, map.width, 0.001, 0.017, tint);
  }
  return mesh;
}

export function actorMesh(mesh, actor, state, flags) {
  const { x, z, yaw, moving, phase, gait } = state;
  const alive = actor.hp === undefined || actor.hp > 0 || moving;
  const hit = flags.selected || flags.hovering;
  const amber = [0.93, 0.73, 0.40];
  const faction = actor.kind === 'enemy' ? [0.80, 0.29, 0.22] : [0.46, 0.70, 0.66];
  const accent = color(actor.color, actor.kind === 'npc' ? [0.56, 0.43, 0.31] : faction);
  const shadow = [0.13, 0.15, 0.12, alive ? 0.42 : 0.26];
  mesh.ring(x + 0.07, 0.053, z + 0.08, alive ? 0.44 : 0.56, alive ? 0.44 : 0.56, shadow, 18, 0.69);
  if (hit || flags.active || flags.controlled) {
    mesh.ring(x, 0.061, z, 0.47, hit ? 0.052 : 0.031, flags.active ? amber : faction, 30);
  }
  if (!alive) {
    mesh.beam([x - 0.24, 0.09, z - 0.16], [x + 0.22, 0.09, z + 0.16], 0.105, shade(accent, 0.64), 5);
    mesh.pillar(x + 0.27, 0.032, z + 0.20, 0.09, 0.065, 0.115, [0.36, 0.34, 0.30], 5, yaw);
    return 0.28;
  }

  const cosine = Math.cos(yaw);
  const sine = Math.sin(yaw);
  const enemy = actor.kind === 'enemy';
  const monster = String(actor.templateId ?? actor.monsterId ?? actor.name).toLowerCase();
  const stride = Math.sin(phase) * gait;
  const lift = Math.cos(phase) * gait;
  const bob = flags.reducedMotion ? 0 : (1 - Math.cos(phase * 2)) * gait * 0.022;
  const point = (px, y, pz) => [x + cosine * px - sine * pz, y + bob, z + sine * px + cosine * pz];
  const pillar = (px, y, pz, start, end, height, tint, sides = 6, ratio = 1) => {
    const [a, b, c] = point(px, y, pz);
    mesh.pillar(a, b, c, start, end, height, tint, sides, yaw, ratio);
  };
  const box = (px, y, pz, width, height, depth, tint) => {
    const [a, b, c] = point(px, y, pz);
    mesh.box(a, b, c, width, height, depth, tint, yaw);
  };
  const limb = (start, end, width, tint) => {
    mesh.beam(point(...start), point(...end), width, tint, 5);
  };
  if (enemy && /wolf|hound|boar|rat|spider/.test(monster)) {
    const fur = shade(accent, 0.85);
    box(0, 0.27, 0.045, 0.31, 0.29, 0.60, fur);
    box(0, 0.43, -0.33, 0.21, 0.24, 0.26, shade(fur, 1.10));
    box(0, 0.40, -0.47, 0.15, 0.10, 0.17, shade(fur, 0.70));
    for (const side of [-1, 1]) {
      pillar(side * 0.075, 0.62, -0.31, 0.055, 0, 0.16, shade(fur, 0.82), 4);
      box(side * 0.101, 0.53, -0.42, 0.016, 0.028, 0.036, [0.98, 0.69, 0.25]);
      for (const front of [-1, 1]) {
        const swing = stride * side * front * 0.13;
        const pawLift = Math.max(0, lift * side * front) * 0.076;
        limb([side * 0.12, 0.32, front * 0.21], [side * 0.16, 0.07 + pawLift - bob, front * 0.25 + swing], 0.063, shade(fur, 0.80));
      }
    }
    limb([0, 0.43, 0.31], [0.07, 0.56, 0.62], 0.047, fur);
    return 0.85;
  }

  const skin = enemy ? [0.54, 0.48, 0.32] : [0.75, 0.56, 0.39];
  const leather = [0.24, 0.19, 0.17];
  const steel = [0.54, 0.57, 0.54];
  const brass = [0.77, 0.60, 0.34];
  const armor = shade(accent, 0.92);
  const shoulders = shade(accent, 1.15);
  const player = actor.kind === 'player';
  const scale = enemy && /goblin|kobold/.test(monster) ? 0.84 : 1;
  for (const side of [-1, 1]) {
    const footZ = stride * side * 0.221;
    const footY = Math.max(0, lift * side) * 0.080 - bob;
    const knee = [side * 0.124, 0.32 * scale + footY * 0.27, footZ * 0.57 - 0.042];
    box(side * 0.127, 0.049 + footY, footZ - 0.032, 0.134, 0.121, 0.236, leather);
    limb([side * 0.115, 0.54 * scale, 0], knee, 0.082, shade(armor, 0.68));
    limb(knee, [side * 0.127, 0.14 + footY, footZ], 0.069, shade(armor, 0.78));
    box(knee[0], knee[1] - 0.097, knee[2] - 0.044, 0.113, 0.099, 0.093, shade(steel, 0.70));
  }
  pillar(0, 0.46 * scale, 0, 0.21, 0.23, 0.13, shade(armor, 0.75), 6, 0.69);
  pillar(0, 0.58 * scale, 0, 0.20, 0.27, 0.37 * scale, armor, 6, 0.74);
  box(0, 0.60 * scale, 0, 0.42, 0.063, 0.29, leather);
  box(0, 0.605 * scale, -0.155, 0.070, 0.051, 0.025, brass);
  if (player) {
    const cape = shade(accent, 0.64);
    const foot = Math.sin(phase - 0.7) * gait * 0.077;
    mesh.quad(point(-0.19, 0.93, 0.116), point(0.19, 0.93, 0.116), point(0.235, 0.27, 0.226 + foot), point(-0.235, 0.27, 0.226 + foot), cape);
    mesh.quad(point(0.19, 0.93, 0.122), point(-0.19, 0.93, 0.122), point(-0.235, 0.27, 0.229 + foot), point(0.235, 0.27, 0.229 + foot), shade(cape, 0.90));
    limb([-0.13, 0.83, 0.158], [0.13, 0.52, 0.205 + foot / 2], 0.023, brass);
  }
  for (const side of [-1, 1]) {
    const swing = -stride * side * 0.154;
    pillar(side * 0.255, 0.80 * scale, swing * 0.24, 0.102, 0.127, 0.13, shoulders, 5, 0.93);
    limb([side * 0.27, 0.86 * scale, swing * 0.24], [side * 0.34, 0.66 * scale, swing * 0.72], 0.069, shade(armor, 0.74));
    limb([side * 0.34, 0.66 * scale, swing * 0.72], [side * 0.36, 0.55 * scale, swing - 0.06], 0.050, skin);
  }
  pillar(0, 0.91 * scale, -0.018, 0.101, 0.142, 0.115, skin, 6, 0.90);
  pillar(0, 1.02 * scale, -0.014, 0.151, 0.134, 0.15, steel, 7, 0.93);
  pillar(0, 1.02 * scale + 0.15, -0.014, 0.134, 0.035, 0.087, shade(steel, 1.09), 7, 0.93);
  box(0, 1.036 * scale, -0.159, 0.190, 0.045, 0.021, shade(leather, 0.66));
  box(0, 1.005 * scale, -0.143, 0.060, 0.112, 0.028, brass);

  const weapon = String(actor.weapon?.name ?? actor.weaponId ?? actor.equipped ?? '').toLowerCase();
  const weaponSwing = -stride * 0.154;
  const held = (first, second, width, tint) => {
    limb([first[0], first[1], first[2] + weaponSwing], [second[0], second[1], second[2] + weaponSwing], width, tint);
  };
  if (/staff|bow/.test(weapon)) {
    const curve = /bow/.test(weapon) ? 0.135 : 0;
    held([0.36, 0.16, -0.05], [0.36 + curve, 0.56, -0.063], 0.026, brass);
    held([0.36 + curve, 0.56, -0.063], [0.36, 1.17, -0.084], 0.026, brass);
    if (curve) held([0.36, 0.16, -0.05], [0.36, 1.17, -0.084], 0.009, skin);
  } else {
    held([0.36, 0.55 * scale, -0.06], [0.43, 0.45 * scale, -0.11], 0.032, leather);
    held([0.34, 0.47 * scale, -0.117], [0.47, 0.51 * scale, -0.067], 0.024, brass);
    held([0.42, 0.46 * scale, -0.11], [0.66, 0.20 * scale, -0.29], 0.042, shade(steel, 1.27));
    held([0.64, 0.23 * scale, -0.271], [0.70, 0.16 * scale, -0.326], 0.021, shade(steel, 1.32));
  }
  if (enemy) {
    limb([-0.105, 1.12 * scale, -0.01], [-0.19, 1.26 * scale, -0.04], 0.033, brass);
    limb([0.105, 1.12 * scale, -0.01], [0.19, 1.26 * scale, -0.04], 0.033, brass);
  }
  return 1.23 * scale + 0.08 + bob;
}
