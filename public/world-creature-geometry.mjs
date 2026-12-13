import { cross, normalize, shade } from './world-mesh.mjs';

const TAU = 2 * Math.PI;

export function creatureGeometry(mesh, point) {
  const triangle = (a, b, c, tint) => mesh.triangle(point(...a), point(...b), point(...c), tint);
  const quad = (a, b, c, d, tint) => mesh.quad(point(...a), point(...b), point(...c), point(...d), tint);
  const box = (x, y, z, width, height, depth, tint, yaw = 0) => mesh.box(x, y, z, width, height, depth, tint, yaw, point);
  const pillar = (x, y, z, a, b, height, tint, sides = 6, ratio = 1, yaw = 0) => mesh.pillar(x, y, z, a, b, height, tint, sides, yaw, ratio, point);

  function tube(start, end, lower, upper, tint, sides = 5, ratio = 1) {
    const direction = normalize(end.map((value, index) => value - start[index]));
    const across = normalize(cross(direction, Math.abs(direction[1]) < .96 ? [0, 1, 0] : [1, 0, 0]));
    const up = cross(direction, across);
    const rings = [start, end].map((center, i) => Array.from({ length: sides }, (_, index) => {
      const angle = TAU * index / sides;
      const radius = i ? upper : lower;
      return center.map((value, axis) => value + radius * (across[axis] * Math.cos(angle) + up[axis] * ratio * Math.sin(angle)));
    }));
    for (let index = 0; index < sides; index++) {
      const next = (index + 1) % sides;
      const a = rings[0][index], b = rings[0][next], c = rings[1][next], d = rings[1][index];
      const facet = shade(tint, index % 2 ? .93 : 1.06);
      if (lower && upper) quad(a, b, c, d, facet);
      else if (lower) triangle(a, b, end, facet);
      else if (upper) triangle(start, c, d, facet);
      if (lower) triangle(start, b, a, tint);
      if (upper) triangle(end, d, c, tint);
    }
  }

  function oval(x, y, z, width, height, depth, tint, sides = 7) {
    const bands = [[-.50, .54], [-.29, .92], [.13, 1], [.39, .75], [.50, .34]];
    const rings = bands.map(([level, radius]) => Array.from({ length: sides }, (_, i) => {
      const angle = TAU * i / sides;
      return [x + Math.cos(angle) * radius * width / 2, y + level * height, z + Math.sin(angle) * radius * depth / 2];
    }));
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const facet = shade(tint, i % 2 ? .95 : 1.04);
      for (let j = 1; j < rings.length; j++) quad(rings[j - 1][i], rings[j][i], rings[j][next], rings[j - 1][next], facet);
      triangle([x, y - height / 2, z], rings[0][i], rings[0][next], shade(facet, .90));
      triangle([x, y + height / 2, z], rings.at(-1)[next], rings.at(-1)[i], shade(facet, 1.06));
    }
  }

  function spine(points, radii, tint, sides = 5, ratio = 1) {
    for (let i = 1; i < points.length; i++) {
      tube(points[i - 1], points[i], radii[i - 1], radii[i], shade(tint, i % 2 ? 1 : .88), sides, ratio);
    }
  }

  return { triangle, quad, box, pillar, tube, oval, spine };
}

export const bone = [.88, .80, .61];
export const ink = [.12, .094, .082];
export const eye = [.96, .71, .34];

export function creatureEyes(g, x, y, z, spread, tint = eye, width = .043, angle = .35) {
  for (const side of [-1, 1]) {
    g.box(x + side * spread, y, z, width, width * .76, width * .66, ink, angle * side);
    g.box(x + side * (spread + width * .08), y + width * .12, z - width * .31, width * .54, width * .47, width * .36, tint, angle * side);
  }
}

export function creatureWings(g, { root, span, rise, length, tint, trim, phase, airborne, feathered = false }) {
  const spread = airborne ? 1 : .77;
  const flap = airborne ? Math.cos(phase) * .55 : 0;
  for (const side of [-1, 1]) {
    const [x, y, z] = root;
    const at = (dx, dy, dz) => [x + side * span * dx * spread, y + rise * (dy + flap * dx), z + length * dz];
    const shoulder = at(.03, 0, 0);
    const elbow = at(.41, .43, -.20);
    const wrist = at(.68, .62, -.04);
    const tip = at(1, .29, .40);
    const hem = at(.79, .08, .73);
    const middle = at(.49, .02, .80);
    const heel = at(.17, -.10, .63);
    if (feathered) {
      g.quad(shoulder, elbow, wrist, heel, shade(trim, 1.08));
      g.triangle(wrist, middle, heel, shade(tint, .93));
      const feathers = [tip, hem, middle, heel];
      for (let i = 0; i < feathers.length; i++) {
        const end = feathers[i];
        const root = i < 2 ? wrist : elbow;
        g.tube(root, end, .075 * span, .006, shade(i % 2 ? trim : tint, 1.11 - i * .05), 4, .39);
        const offset = side * span * .095;
        g.triangle(root, [end[0] + offset, end[1] + .019, end[2] - .10 * length], end, shade(trim, i % 2 ? 1.12 : .90));
      }
    } else {
      g.quad(shoulder, elbow, middle, heel, shade(tint, 1.12));
      g.quad(elbow, wrist, hem, middle, tint);
      g.triangle(wrist, tip, hem, shade(tint, .84));
      for (const [a, b, width] of [[shoulder, elbow, .057], [elbow, wrist, .043], [wrist, tip, .030],
        [wrist, hem, .028], [elbow, middle, .023], [shoulder, heel, .022]]) {
        g.tube(a, b, width * span, width * span * .20, trim, 4);
      }
    }
  }
}
