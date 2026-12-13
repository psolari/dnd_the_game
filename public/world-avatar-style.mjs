import { color, shade } from './world-mesh.mjs';

const FRAME = { small: .83, medium: 1, large: 1.18 };
const BUILD = {
  slender: [-.24, -.24], balanced: [0, 0], athletic: [.26, -.10], stocky: [.22, .40],
};

const SPECIES = {
  dragonborn: { shoulders: .19, depth: .11, head: .14, hip: .015, shoulder: .015 },
  dwarf: { shoulders: .31, depth: .26, head: .14, hip: -.10, shoulder: -.03 },
  elf: { shoulders: -.18, depth: -.16, head: -.12, hip: .064, shoulder: .023 },
  gnome: { shoulders: -.14, depth: -.06, head: .27, hip: -.075, shoulder: -.035 },
  goliath: { shoulders: .38, depth: .12, head: -.07, hip: .034, shoulder: .034 },
  halfling: { shoulders: .02, depth: .13, head: .12, hip: -.13, shoulder: -.053 },
  human: { shoulders: 0, depth: 0, head: 0, hip: 0, shoulder: 0 },
  orc: { shoulders: .23, depth: .19, head: .15, hip: -.012, shoulder: .012 },
  tiefling: { shoulders: -.07, depth: -.09, head: -.04, hip: .027, shoulder: 0 },
};

export function miniatureProportions({ frame, build }, ancestryId) {
  const [shoulders, depth] = BUILD[build];
  const size = FRAME[frame];
  const species = Object.hasOwn(SPECIES, ancestryId) ? SPECIES[ancestryId] : SPECIES.human;
  return (x, y, z) => {
    const torso = Math.max(0, 1 - Math.abs(y - .76) / .40);
    const chest = Math.max(0, 1 - Math.abs(y - .82) / .48);
    const head = Math.max(0, Math.min(1, (y - .94) / .08));
    const hip = Math.max(0, 1 - Math.abs(y - .55) / .55);
    const shoulder = Math.max(0, Math.min(1, (y - .55) / .40));
    return [
      x * size * (1 + (shoulders + species.shoulders) * chest + species.head * head),
      y + species.hip * hip + species.shoulder * shoulder,
      z * size * (1 + (depth + species.depth) * torso + species.head * head * .55),
    ];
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

  if (style === 'coat' || style === 'vest' || style === 'tabard') {
    const vest = style === 'vest';
    const tabard = style === 'tabard';
    const hem = vest ? .563 : (tabard ? .28 : .218) + sit * .16;
    for (const side of [-1, 1]) {
      const shift = side * swing * .43 - sit * .23;
      if (tabard) {
        for (const front of [-1, 1]) {
          panel([0, .953, front * .103], [side * .13, .923, front * .140],
            [side * .126, hem + .068, front * .155 + shift], [0, hem, front * .163 + shift], cloth, front * side > 0);
          seam([side * .126, hem + .068, front * .162 + shift], [0, hem, front * .169 + shift], .010);
        }
        seam([side * .082, .758, -.157], [0, .680, -.159], .013, shade(accent, 1.56));
      } else {
        panel([side * (vest ? .044 : .099), .922, -.142], [side * .214, .876, -.124],
          [side * .231, hem + .03, -.105 + shift], [side * (vest ? .025 : .127), hem, -.180 + shift], shade(accent, 1.08), side < 0);
        panel([side * .215, .872, -.124], [side * .216, .865, .112],
          [side * .238, hem + .04, .154 + shift], [side * .231, hem + .03, -.105 + shift], cloth, side < 0);
        panel([side * .218, .865, .111], [0, .915, .154], [side * (vest ? .013 : .059), hem, .193 + shift],
          [side * .238, hem + .04, .154 + shift], shade(cloth, .94), side < 0);
        seam([side * (vest ? .044 : .099), .914, -.150], [side * .088, .662, -.171], .017, shade(accent, 1.35));
        seam([side * .213, hem + .032, -.113 + shift], [side * (vest ? .024 : .127), hem + .005, -.181 + shift], .009);
        if (vest) for (const y of [.65, .718, .785]) seam([side * .055, y, -.176], [side * .069, y, -.177], .010);
      }
    }
    return;
  }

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

export function miniatureFace(mesh, point, parts, design, skin, ancestryId, headgear) {
  if (ancestryId === 'dragonborn') {
    dragonbornFace(mesh, point, parts, design, skin, headgear);
    return;
  }
  const { box, pillar, limb } = parts;
  const hair = color(design.hairColor);
  const eyes = color(design.eyeColor);
  const broadJaw = ['dwarf', 'orc', 'goliath'].includes(ancestryId);
  const sides = ancestryId === 'goliath' ? 6 : 7;
  pillar(0, 1.006, -.022, broadJaw ? .129 : .107, .128, .103, skin, sides, .93);
  pillar(0, 1.109, -.022, .128, .115, .073, skin, sides, .93);
  pillar(0, 1.182, -.022, .115, .069, .042, shade(skin, 1.04), sides, .93);
  for (const side of [-1, 1]) {
    box(side * .123, 1.060, -.019, .029, .054, .047, shade(skin, .90));
    box(side * .043, 1.093, -.139, .042, .023, .012, [0.76, 0.66, 0.53]);
    box(side * .046, 1.094, -.148, .022, .022, .011, eyes);
    box(side * .044, 1.120, -.137, broadJaw ? .052 : .043, broadJaw ? .020 : .011, .016, shade(hair, .88));
  }
  const nose = ancestryId === 'gnome' ? -.213 : ancestryId === 'dwarf' ? -.191 : -.173;
  mesh.triangle(point(0, 1.107, -.134), point(-.023, 1.055, -.137), point(.002, 1.064, nose), shade(skin, 1.13));
  mesh.triangle(point(0, 1.107, -.134), point(.002, 1.064, nose), point(.020, 1.055, -.138), shade(skin, .90));
  box(0, 1.033, -.134, .065, .011, .013, shade(skin, .66));

  const { hairStyle, facialHair } = design;
  if (hairStyle !== 'bald') {
    if (hairStyle === 'mohawk') {
      for (let index = 0; index < 4; index++) {
        pillar(0, 1.200, -.09 + index * .066, .029, .013, .117 - index * .017, shade(hair, 1.16 - index * .049), 5, 1.31);
      }
    } else {
      const cropped = hairStyle === 'crop';
      pillar(0, 1.149 + (cropped ? .040 : 0), -.019, cropped ? .120 : .139, .114, cropped ? .038 : .072, hair, 7, .93);
      if (!cropped) pillar(0, 1.221, -.019, .114, .057, .027, shade(hair, 1.11), 7, .93);
      if (!cropped) box(0, hairStyle === 'long' ? .936 : 1.067, .071, .219, hairStyle === 'long' ? .220 : .085, .099, hair);
    }
    if (hairStyle === 'bun') {
      pillar(0, 1.204, .098, .055, .068, .056, shade(hair, .88), 6, .84);
      pillar(0, 1.260, .098, .068, .031, .040, shade(hair, 1.25), 6, .84);
    }
    if (hairStyle === 'swept') {
      for (let index = 0; index < 3; index++) {
        limb([-.103 + index * .044, 1.161 + index * .018, -.106], [.075 + index * .013, 1.228 - index * .011, -.144],
          .026, shade(hair, 1.23 - index * .10));
      }
    }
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
  } else if (facialHair === 'beard' || facialHair === 'braided-beard') {
    pillar(0, .947, -.093, .042, .104, .092, shade(hair, .88), 6, .74);
    for (const side of [-1, 1]) limb([side * .094, 1.086, -.092], [side * .062, 1.013, -.142], .030, hair);
    if (facialHair === 'braided-beard') for (const side of [-1, 1]) {
      for (let index = 0; index < 3; index++) {
        pillar(side * (.047 + index * .009), .964 - index * .047, -.130, .022, .029, .054, shade(hair, 1 + index % 2 * .24), 5);
      }
      pillar(side * .065, .854, -.129, .022, .027, .019, [.66, .50, .29], 6);
    }
  } else if (facialHair === 'stubble') {
    const stubble = skin.map((channel, i) => channel * .60 + hair[i] * .40);
    pillar(0, 1.000, -.035, broadJaw ? .131 : .112, .123, .04, stubble, sides, .92);
  } else if (facialHair === 'mustache') {
    for (const side of [-1, 1]) limb([side * .008, 1.048, -.146], [side * .076, 1.032, -.140], .017, shade(hair, .93));
  }
  headDetail(mesh, point, parts, design.headDetail, skin, false);
}

const ivory = [.90, .83, .64];

function headDetail(mesh, point, { box, limb }, detail, skin, dragon) {
  const front = dragon ? -.272 : -.147;
  if (detail === 'scar') {
    limb([-.101, 1.141, front + .037], [-.074, 1.052, front - .002], .009, shade(skin, 1.43));
  } else if (detail === 'paint') {
    for (const side of [-1, 1]) {
      mesh.quad(point(side * .044, 1.085, front - .004), point(side * .111, 1.123, front + .045),
        point(side * .118, 1.101, front + .048), point(side * .047, 1.065, front - .007), [.37, .51, .53]);
    }
  } else if (detail === 'earrings') {
    for (const side of [-1, 1]) {
      const ring = [.81, .60, .31];
      const x = side * (dragon ? .132 : .137);
      limb([x, 1.078, -.028], [x + side * .008, 1.033, -.028], .008, ring);
      limb([x + side * .008, 1.033, -.028], [x - side * .016, 1.029, -.043], .009, ring);
      box(x - side * .013, 1.028, -.042, .018, .014, .016, shade(ring, 1.2));
    }
  }
}

function fin(mesh, point, a, b, tip, tint) {
  mesh.triangle(point(...a), point(...b), point(...tip), tint);
  mesh.triangle(point(...a), point(...tip), point(b[0], b[1], b[2] + .027), shade(tint, .80));
}

function dragonbornFace(mesh, point, parts, design, skin, headgear) {
  const { box, pillar, limb } = parts;
  const crest = color(design.hairColor);
  const throat = shade(skin, 1.41);
  const horn = shade(crest, 1.6);
  pillar(0, 1.013, -.028, .124, .143, .113, shade(skin, .84), 7, 1.03);
  pillar(0, 1.126, -.035, .143, .080, .109, skin, 7, 1.05);
  box(0, 1.066, -.179, .186, .093, .207, skin);
  box(0, 1.047, -.188, .177, .026, .191, shade(skin, .43));
  box(0, 1.016, -.175, .164, .041, .186, throat);
  for (const side of [-1, 1]) {
    const eye = color(design.eyeColor);
    box(side * .103, 1.124, -.127, .058, .042, .049, shade(skin, .61));
    box(side * .114, 1.130, -.154, .029, .023, .018, eye);
    box(side * .044, 1.112, -.286, .025, .021, .009, shade(skin, .45));
    limb([side * .093, 1.152, .008], [side * .124, 1.232, .036], .038, shade(skin, .69));
    limb([side * .124, 1.228, .037], [side * .169, 1.265, .100], .022, horn);
    fin(mesh, point, [side * .115, 1.065, -.044], [side * .128, 1.143, -.035], [side * .175, 1.123, .036], shade(skin, 1.10));
  }
  if (headgear) {
    const metal = [.56, .61, .62];
    pillar(0, 1.165, -.018, .154, .091, .094, metal, 7, .94);
    box(0, 1.123, -.206, .174, .040, .082, shade(metal, .88));
    for (const side of [-1, 1]) box(side * .106, 1.048, -.105, .066, .068, .123, metal);
    return;
  }

  const { hairStyle, facialHair } = design;
  if (['short', 'crop', 'mohawk', 'swept'].includes(hairStyle)) {
    const height = { short: .052, crop: .064, mohawk: .157, swept: .095 }[hairStyle];
    for (let index = 0; index < (hairStyle === 'short' ? 2 : 4); index++) {
      const z = -.10 + index * .049;
      fin(mesh, point, [-.023, 1.212 - index * .013, z], [.023, 1.215 - index * .013, z],
        [hairStyle === 'swept' ? .060 : 0, 1.208 + height - index * .020, z + .079], shade(crest, 1.32 - index * .06));
    }
  } else if (hairStyle === 'long' || hairStyle === 'braided') {
    for (const side of [-1, 1]) {
      const spread = hairStyle === 'long' ? .242 : .179;
      fin(mesh, point, [side * .047, 1.213, .035], [side * .103, 1.059, .047], [side * spread, 1.168, .144], shade(crest, 1.32));
      fin(mesh, point, [side * .076, 1.198, .085], [side * .106, 1.091, .089], [side * spread, 1.143, .186], shade(crest, 1.12));
    }
  } else if (hairStyle === 'tied') {
    limb([0, 1.195, .041], [0, 1.250, .162], .039, crest);
    limb([0, 1.249, .160], [0, 1.204, .246], .018, horn);
  } else if (hairStyle === 'bun') {
    for (const side of [-1, 1]) pillar(side * .052, 1.187, .031, .040, .009, .120, shade(crest, 1.24), 5);
  }

  if (facialHair === 'goatee') {
    limb([0, 1.027, -.197], [0, .928, -.218], .030, throat);
  } else if (facialHair === 'beard' || facialHair === 'braided-beard') {
    for (const side of [-1, 1]) {
      if (facialHair === 'beard') fin(mesh, point, [0, .919, -.151], [side * .040, 1.038, -.201], [side * .134, .966, -.128], throat);
      else limb([side * .062, 1.030, -.186], [side * .087, .920, -.233], .025, throat);
    }
  } else if (facialHair === 'stubble' || facialHair === 'mustache') {
    for (const side of [-1, 1]) {
      const y = facialHair === 'stubble' ? 1.014 : 1.067;
      fin(mesh, point, [side * .028, y, -.239], [side * .076, y + .014, -.224], [side * .109, y - .032, -.260], throat);
    }
  }
  headDetail(mesh, point, parts, design.headDetail, skin, true);
}

export function speciesDetails(mesh, point, { box, pillar, limb }, ancestry, skin, { phase, gait, sit, helmet }) {
  if (ancestry === 'elf' || ancestry === 'gnome') {
    const long = ancestry === 'elf';
    for (const side of [-1, 1]) {
      const root = [side * (helmet ? .146 : .112), 1.070, -.016];
      const ridge = [side * .139, 1.123, -.029];
      const tip = [side * (long ? .237 : .191), long ? 1.201 : 1.146, long ? .012 : -.018];
      fin(mesh, point, root, ridge, tip, shade(skin, 1.15));
      limb(root, tip, long ? .016 : .020, shade(skin, .89));
    }
  } else if (ancestry === 'orc') {
    for (const side of [-1, 1]) {
      limb([side * .066, 1.012, -.148], [side * .084, 1.073, -.172], .020, ivory);
      limb([side * .084, 1.069, -.172], [side * .092, 1.101, -.156], .010, shade(ivory, 1.09));
    }
  } else if (ancestry === 'goliath' && !helmet) {
    for (const side of [-1, 1]) {
      fin(mesh, point, [side * .104, 1.145, -.104], [side * .024, 1.177, -.139], [side * .039, 1.143, -.142], shade(skin, .56));
      box(side * .106, 1.056, -.103, .041, .021, .045, shade(skin, .65));
    }
  } else if (ancestry === 'halfling' && !helmet) {
    for (const side of [-1, 1]) pillar(side * .139, 1.058, -.026, .026, .028, .065, shade(skin, .94), 5, .91);
  } else if (ancestry === 'tiefling') {
    const horn = shade(skin, .51);
    for (const side of [-1, 1]) {
      limb([side * .095, 1.173, -.079], [side * .151, 1.260, -.069], .038, horn);
      limb([side * .151, 1.257, -.069], [side * .166, 1.350, -.018], .025, shade(horn, 1.22));
      limb([side * .166, 1.349, -.018], [side * .130, 1.410, .041], .012, shade(horn, 1.52));
    }
    const sway = .063 * Math.sin(phase) * gait;
    limb([0, .56, .158], [.038, .406 + .065 * sit, .287], .036, skin);
    limb([.038, .406 + .065 * sit, .287], [.164 + sway, .345 + .10 * sit, .413], .026, shade(skin, .88));
    limb([.164 + sway, .345 + .10 * sit, .413], [.291 + sway, .409 + .08 * sit, .400], .017, skin);
    fin(mesh, point, [.273 + sway, .372, .398], [.269 + sway, .438, .403], [.355 + sway, .435, .371], shade(skin, 1.16));
  }
}
