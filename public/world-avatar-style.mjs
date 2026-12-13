import { color, shade } from './world-mesh.mjs';

const FRAME = { small: .83, medium: 1, large: 1.18 };
const BUILD = {
  slender: [-.24, -.24], balanced: [0, 0], athletic: [.26, -.10], stocky: [.22, .40],
};

export function miniatureWidths({ frame, build }) {
  const [shoulders, depth] = BUILD[build];
  const size = FRAME[frame];
  return y => {
    const torso = Math.max(0, 1 - Math.abs(y - .76) / .36);
    const chest = Math.max(0, 1 - Math.abs(y - .82) / .40);
    return [size * (1 + shoulders * chest), size * (1 + depth * torso)];
  };
}

export function miniatureClothing(mesh, point, style, accent, trim, { phase, gait, sit }) {
  const cloth = shade(accent, style === 'mantle' ? .84 : .70);
  const swing = Math.sin(phase - .7) * gait * .065;
  const panel = (topLeft, topRight, hemRight, hemLeft, tint = cloth, mirror = false) => {
    const corners = [topLeft, topRight, hemRight, hemLeft];
    if (mirror) corners.reverse();
    mesh.quad(...corners.map(corner => point(...corner)), tint);
  };
  const seam = (start, end, width, tint = trim) => mesh.beam(point(...start), point(...end), width, tint, 4);

  if (style === 'cloak' || style === 'mantle') {
    const mantle = style === 'mantle';
    const hemY = mantle ? .67 : .25 + sit * .13;
    const hemZ = mantle ? .21 : .24 + swing;
    const hemWidth = mantle ? .25 : .235;
    panel([-.18, .93, .107], [.18, .93, .107], [hemWidth, hemY, hemZ], [-hemWidth, hemY, hemZ]);
    panel([.18, .93, .116], [-.18, .93, .116], [-hemWidth, hemY, hemZ + .008], [hemWidth, hemY, hemZ + .008], shade(cloth, 1.12));
    seam([-hemWidth, hemY, hemZ + .006], [hemWidth, hemY, hemZ + .006], .009, shade(accent, 1.09));
    if (mantle) {
      for (const side of [-1, 1]) {
        panel([side * .13, .939, -.096], [side * .29, .872, .012], [side * .25, .71, .16], [side * .12, .80, -.185], shade(cloth, 1.15), side < 0);
      }
      seam([-.16, .89, -.177], [-.083, .765, -.204], .019);
    } else {
      seam([-.12, .839, .158], [.13, .514 + sit * .05, .212 + swing / 2], .015);
      seam([-.112, .94, -.081], [.108, .94, -.081], .009, shade(cloth, 1.24));
    }
    return;
  }

  const robe = style === 'robe';
  const hemY = robe ? .17 + sit * .08 : .432 + sit * .035;
  const hemWidth = robe ? .25 : .214;
  const vent = robe ? .075 : .030;
  for (const side of [-1, 1]) {
    const stride = robe ? swing * side - sit * .29 : swing * side * .43 - sit * .08;
    const front = -.197 + stride;
    const back = .193 + stride;
    panel([side * .021, .583, -.144], [side * .177, .583, -.109], [side * hemWidth, hemY, front * .67], [side * vent, hemY, front], shade(accent, robe ? .92 : 1.08), side < 0);
    panel([side * .177, .583, -.109], [side * .179, .583, .113], [side * hemWidth, hemY, back * .68], [side * hemWidth, hemY, front * .67], cloth, side < 0);
    panel([side * .179, .583, .113], [0, .583, .144], [0, hemY, .198 - sit * .14], [side * hemWidth, hemY, back * .68], shade(cloth, .91), side < 0);
    seam([side * vent, hemY, front - .003], [side * hemWidth, hemY, front * .67 - .005], .010, shade(accent, 1.38));
    if (robe) seam([side * .077, .581, -.134], [side * .119, hemY, front * .97], .009, shade(cloth, 1.35));
  }
}

export function miniatureFace(mesh, point, { box, pillar, limb }, design, skin) {
  const hair = color(design.hairColor);
  const eyes = color(design.eyeColor);
  pillar(0, 1.006, -.022, .114, .126, .103, skin, 7, .93);
  pillar(0, 1.109, -.022, .126, .114, .073, skin, 7, .93);
  pillar(0, 1.182, -.022, .114, .069, .042, shade(skin, 1.04), 7, .93);
  for (const side of [-1, 1]) {
    box(side * .123, 1.060, -.019, .029, .054, .047, shade(skin, .90));
    box(side * .043, 1.093, -.139, .042, .023, .012, [0.76, 0.66, 0.53]);
    box(side * .046, 1.094, -.148, .022, .022, .011, eyes);
    box(side * .044, 1.120, -.137, .043, .011, .011, shade(hair, .88));
  }
  mesh.triangle(point(0, 1.107, -.134), point(-.023, 1.055, -.137), point(.002, 1.064, -.173), shade(skin, 1.13));
  mesh.triangle(point(0, 1.107, -.134), point(.002, 1.064, -.173), point(.019, 1.055, -.138), shade(skin, .90));
  box(0, 1.033, -.134, .065, .011, .013, shade(skin, .66));

  const { hairStyle, facialHair } = design;
  if (hairStyle !== 'bald') {
    pillar(0, 1.149, -.019, .139, .114, .072, hair, 7, .93);
    pillar(0, 1.221, -.019, .114, .057, .027, shade(hair, 1.11), 7, .93);
    box(0, hairStyle === 'long' ? .936 : 1.067, .071, .219, hairStyle === 'long' ? .220 : .085, .099, hair);
    if (hairStyle === 'long') {
      for (const side of [-1, 1]) limb([side * .114, 1.171, .007], [side * .130, .929, .016], .048, shade(hair, 1.09));
    }
    if (hairStyle === 'tied') {
      pillar(0, 1.166, .114, .078, .040, .065, shade(hair, 1.16), 6);
      limb([0, 1.192, .138], [0, .990, .181], .046, hair);
      limb([0, 1.169, .145], [0, 1.154, .150], .049, [0.58, 0.45, 0.26]);
    }
    if (hairStyle === 'braided') {
      for (const side of [-1, 1]) {
        for (let index = 0; index < 3; index++) {
          const y = 1.08 - index * .063;
          const x = side * (.108 + index * .015);
          pillar(x, y - .052, -.070, .027, .031, .067, shade(hair, index % 2 ? 1.23 : 1.04), 5);
        }
        pillar(side * .139, .884, -.07, .021, .032, .035, shade(hair, .80), 6);
      }
    }
  }

  if (facialHair === 'goatee') {
    pillar(0, .973, -.125, .012, .038, .068, shade(hair, .91), 5, .57);
  } else if (facialHair === 'beard') {
    pillar(0, .947, -.093, .042, .104, .092, shade(hair, .88), 6, .74);
    for (const side of [-1, 1]) limb([side * .094, 1.086, -.092], [side * .062, 1.013, -.142], .030, hair);
  }
}
