import { shade } from './world-mesh.mjs';

const ARMOR = {
  'padded-armor': { tint: [.56, .43, .28], torso: .255, shoulder: .104, detail: 'quilt' },
  'leather-armor': { tint: [.50, .32, .19], torso: .252, shoulder: .110, detail: 'leather' },
  'studded-leather-armor': { tint: [.38, .24, .19], torso: .263, shoulder: .122, detail: 'studs' },
  'hide-armor': { tint: [.60, .47, .33], torso: .279, shoulder: .139, detail: 'hide' },
  'chain-shirt': { tint: [.43, .48, .49], torso: .264, shoulder: .106, detail: 'links' },
  'scale-mail': { tint: [.45, .48, .40], torso: .279, shoulder: .133, detail: 'scales' },
  breastplate: { tint: [.54, .62, .63], torso: .277, shoulder: .114, detail: 'plate' },
  'half-plate-armor': { tint: [.55, .59, .62], torso: .288, shoulder: .145, detail: 'plate', greaves: true },
  'ring-mail': { tint: [.38, .33, .27], torso: .278, shoulder: .134, detail: 'rings', helmet: 'open' },
  'chain-mail': { tint: [.44, .51, .55], torso: .282, shoulder: .138, detail: 'links', helmet: 'coif', greaves: true },
  'splint-armor': { tint: [.43, .47, .49], torso: .290, shoulder: .153, detail: 'splints', helmet: 'open', greaves: true },
  'plate-armor': { tint: [.65, .69, .70], torso: .302, shoulder: .169, detail: 'plate', helmet: 'closed', greaves: true },
};

const LEGACY_ARMOR = { leather: 'leather-armor', 'studded-leather': 'studded-leather-armor', chain: 'chain-mail', scale: 'scale-mail' };

function armorPattern(id) {
  const canonical = Object.hasOwn(LEGACY_ARMOR, id) ? LEGACY_ARMOR[id] : id;
  return Object.hasOwn(ARMOR, canonical) ? ARMOR[canonical] : undefined;
}

export function armorAppearance(id, accent) {
  return armorPattern(id) ?? { tint: shade(accent, .92), torso: .246, shoulder: .090 };
}

export function armorHasHelmet(id) {
  return Boolean(armorPattern(id)?.helmet);
}

const brass = [.78, .61, .33];
const steel = [.67, .71, .72];

export function armorDetails(mesh, point, armor) {
  const { detail, tint, torso } = armor;
  if (!detail) return;
  const chest = (x, y, offset = 0) => {
    const radius = .20 + (torso - .20) * (y - .58) / .37;
    return point(x, y, -.645 * radius - offset);
  };

  if (detail === 'plate') {
    const lower = [chest(-.12, .67, .018), chest(.12, .67, .018)];
    const upper = [chest(-.142, .907, .018), chest(.142, .907, .018)];
    const ridge = [chest(0, .685, .041), chest(0, .92, .042)];
    mesh.quad(lower[0], upper[0], ridge[1], ridge[0], shade(tint, 1.15));
    mesh.quad(ridge[0], ridge[1], upper[1], lower[1], shade(tint, 1.07));
    mesh.beam(lower[0], lower[1], .013, brass, 4);
    if (armor.greaves) {
      mesh.beam(chest(-.137, .715, .025), chest(.137, .715, .025), .015, shade(tint, .80), 4);
    }
    return;
  }

  if (detail === 'leather' || detail === 'studs' || detail === 'hide') {
    const strap = shade(tint, detail === 'hide' ? .63 : .75);
    mesh.beam(chest(-.118, .91, .012), chest(.115, .67, .012), .023, strap, 4);
    if (detail === 'hide') mesh.beam(chest(.116, .91, .014), chest(-.116, .67, .014), .018, strap, 4);
    if (detail !== 'studs') return;
  }

  if (detail === 'splints' || detail === 'quilt') {
    for (const x of [-.105, -.052, 0, .052, .105]) {
      mesh.beam(chest(x, .655, .013), chest(x, .91, .014), detail === 'quilt' ? .008 : .017,
        shade(tint, detail === 'quilt' ? .79 : 1.26), 4);
    }
    return;
  }

  const scale = detail === 'scales';
  const rounded = detail === 'rings';
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = (col - 1.5) * .057 + (row % 2 ? .010 : 0);
      const y = .696 + row * .072;
      const radius = scale ? .031 : rounded ? .017 : .013;
      const height = scale ? .038 : radius;
      const high = chest(x, y + height, .022);
      const left = chest(x - radius, y, .023);
      const right = chest(x + radius, y, .023);
      const low = chest(x, y - height, .027);
      const color = detail === 'studs' ? brass : shade(tint, (col + row) % 2 ? 1.36 : 1.18);
      mesh.quad(left, high, right, low, color);
    }
  }
}

const SHIELD_OUTLINE = [
  [-.248, .302], [.248, .302], [.261, .052], [.157, -.177],
  [0, -.315], [-.157, -.177], [-.261, .052],
];

export function shieldMesh(mesh, point, center, bearing, roll, accent) {
  const c = Math.cos(bearing), s = Math.sin(bearing);
  const tilt = Math.cos(roll), slope = Math.sin(roll);
  const at = (u, v, d = 0) => {
    const across = u * tilt - v * slope;
    return point(center[0] + across * c + d * s, center[1] + v * tilt + u * slope, center[2] - across * s + d * c);
  };
  const field = shade(accent, .67);
  const wood = [.34, .22, .13];
  const rim = [.68, .49, .23];
  for (let i = 0; i < SHIELD_OUTLINE.length; i++) {
    const [x, y] = SHIELD_OUTLINE[i];
    const [nextX, nextY] = SHIELD_OUTLINE[(i + 1) % SHIELD_OUTLINE.length];
    const outer = at(x, y, -.015), next = at(nextX, nextY, -.015);
    const inner = at(x * .88, y * .89, -.024), nextInner = at(nextX * .88, nextY * .89, -.024);
    const back = at(x, y, .046), nextBack = at(nextX, nextY, .046);
    mesh.triangle(at(0, 0, -.077), inner, nextInner, shade(field, i % 2 ? 1.05 : 1.21));
    mesh.quad(outer, next, nextInner, inner, shade(rim, 1.16));
    mesh.quad(outer, back, nextBack, next, shade(rim, .86));
    mesh.triangle(at(0, 0, .047), nextBack, back, shade(wood, i % 2 ? .91 : 1.12));
    mesh.beam(back, nextBack, .013, rim, 4);
  }
  mesh.beam(at(-.183, .105, .055), at(.183, .105, .055), .020, brass, 4);
  mesh.beam(at(-.125, -.135, .056), at(.125, -.135, .056), .019, shade(wood, .68), 4);
  for (const side of [-1, 1]) {
    mesh.beam(at(side * .086, -.13, .057), at(side * .086, .242, .057), .015, shade(wood, .67), 4);
    mesh.triangle(at(side * .147, .128, -.045), at(side * .056, .153, -.059), at(side * .084, .048, -.071), brass);
  }
  const boss = [at(-.062, 0, -.074), at(0, .068, -.074), at(.062, 0, -.074), at(0, -.068, -.074)];
  for (let i = 0; i < boss.length; i++) {
    mesh.triangle(at(0, 0, -.121), boss[i], boss[(i + 1) % boss.length], shade(steel, i % 2 ? 1.20 : .88));
  }
}
