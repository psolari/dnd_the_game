import { mix, shade } from './world-mesh.mjs';

export const EAT_DURATION = 2240;
const BITES = [690, 1390];
const CRUST = [.68, .39, .17];
const BREAD = [.92, .73, .43];

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function eatingPose(food, elapsed, reducedMotion) {
  if (reducedMotion) return { food, lift: 1, reach: 0, nod: .12, portion: 1, crumbs: 0 };
  const bite = elapsed < BITES[1] - 330 ? BITES[0] : BITES[1];
  const age = elapsed - bite;
  const lift = ease((age + 330) / 270) * (1 - ease((age - 80) / 230));
  const chew = age > 0 && age < 410 ? Math.sin(age * .034) ** 2 * (1 - ease(age / 410)) : 0;
  return {
    food, lift, reach: ease(elapsed / 170) * (1 - ease((elapsed - 220) / 210)),
    nod: .16 * lift + .075 * chew,
    portion: elapsed < BITES[0] ? 1 : elapsed < BITES[1] ? .58 : 0,
    crumbs: age > 0 && age < 280 ? age / 280 : 0,
  };
}

export function eatingGrip(rest, mouth, { lift, reach }) {
  return [
    mix(rest[0] - reach * .06, mouth[0] + .044, lift),
    mix(rest[1] + reach * .05, mouth[1] - .055, lift),
    mix(rest[2] - reach * .22, mouth[2] - .045, lift),
  ];
}

export function heldFood(mesh, point, grip, mouth, { food, portion, reach, lift, crumbs }) {
  if (portion) {
    const roast = food === 'platter';
    const twist = .38 - lift * .56;
    const sin = Math.sin(twist), cos = Math.cos(twist);
    const transform = (x, y, z) => point(grip[0] + x, grip[1] + y * cos - z * sin, grip[2] + y * sin + z * cos);
    const size = 1 - .14 * reach;
    if (roast) {
      mesh.beam([0, .006, .056], [0, .05, -.023], .024, BREAD, 5, transform);
      mesh.pillar(0, .027, -.022, .068 * size, .038, .146 * portion, shade(CRUST, .78), 6, .82, 1.36, transform);
      mesh.pillar(0, .035 + .137 * portion, -.023, .035, .032, .009, shade(CRUST, 1.26), 6, .82, 1.36, transform);
    } else {
      mesh.box(0, .011, -.035, .145 * size, .055, .176 * portion, CRUST, .13, transform);
      mesh.box(0, .063, -.029, .130 * size, .034, .150 * portion, BREAD, .13, transform);
      mesh.box(.025, .087, -.045, .084, .017, .09 * portion, shade(BREAD, 1.06), .28, transform);
    }
  }
  if (crumbs) {
    for (let index = 0; index < 5; index++) {
      const side = index - 2;
      const size = .023 * (1 - crumbs);
      mesh.box(mouth[0] + side * crumbs * .07, mouth[1] + .020 - .22 * crumbs ** 2,
        mouth[2] - .033 - crumbs * (.04 + .024 * index), size, size, size, index % 2 ? CRUST : BREAD, crumbs + index, point);
    }
  }
}
