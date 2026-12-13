import { mix, shade } from './world-mesh.mjs';

const WOOD = [.48, .32, .20];
const BAND = [.56, .53, .40];
const HANDLE = [.73, .55, .28];
const GRIP = [.149, .094, 0];
const LIP = [0, .200, .086];

export function tankardMesh({ pillar, line }, filled = true) {
  pillar(0, 0, 0, .085, .102, .188, WOOD, 8);
  pillar(0, .010, 0, .091, .094, .028, shade(BAND, .84), 8);
  pillar(0, .172, 0, .105, .107, .028, BAND, 8);
  pillar(0, .200, 0, .086, .086, .002, filled ? [.66, .36, .135] : [.21, .14, .096], 8);
  if (filled) line([-.04, .204, -.043], [.028, .204, -.058], .012, [.88, .68, .41]);
  line([.091, .139, 0], [.148, .130, 0], .020, HANDLE);
  line([.148, .130, 0], [.155, .069, 0], .019, shade(HANDLE, .94));
  line([.155, .069, 0], [.092, .044, 0], .019, shade(HANDLE, .80));
}

export function drinkingGrip(rest, mouth, { lift, tilt }) {
  const [x, y, z] = GRIP.map((value, index) => value - LIP[index]);
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return [
    mix(rest[0], mouth[0] + x, lift),
    mix(rest[1], mouth[1] + cos * y - sin * z, lift),
    mix(rest[2], mouth[2] + sin * y + cos * z, lift),
  ];
}

export function heldTankard(mesh, point, grip, { tilt, filled }) {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const transform = (x, y, z) => {
    const up = y - GRIP[1];
    return point(grip[0] + x - GRIP[0], grip[1] + up * cos - z * sin, grip[2] + up * sin + z * cos);
  };
  tankardMesh({
    pillar: (x, y, z, low, high, height, tint, sides) => mesh.pillar(x, y, z, low, high, height, tint, sides, 0, 1, transform),
    line: (a, b, width, tint) => mesh.beam(a, b, width, tint, 5, transform),
  }, filled);
}
