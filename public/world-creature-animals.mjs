import { mix, shade } from './world-mesh.mjs';
import { bone, creatureEyes, creatureWings, ink } from './world-creature-geometry.mjs';

function jaw(g, x, y, z, width, length, body, trim, horns, bite) {
  g.oval(x, y, z + length * .20, width, width * .76, length * .86, body, 6);
  g.tube([x, y - width * .07, z], [x, y - width * .09, z - length * .63], width * .42, width * .33, shade(body, 1.12), 6, .63);
  g.tube([x, y - width * .27, z + .02], [x, y - width * (.34 + .63 * bite), z - length * .68], width * .37, width * .30, trim, 6, .36);
  creatureEyes(g, x, y + width * .13, z - length * .13, width * .39, shade(trim, 1.6), width * .13, .60);
  for (const side of [-1, 1]) {
    g.box(x + side * width * .18, y - width * .07, z - length * .645, width * .12, width * .07, .01, ink);
    if (horns) {
      for (const position of [.30, .50]) {
        g.tube([x + side * width * .29, y - width * .20, z - length * position],
          [x + side * width * .28, y - width * .35, z - length * (position + .05)], width * .054, 0, bone, 4);
      }
    }
  }
  return [x, y - width * (.24 + .32 * bite), z - length * .69];
}

function dragonHorns(g, variant, x, y, z, trim) {
  const metallic = ['gold', 'copper', 'brass', 'bronze', 'silver'].includes(variant);
  if (variant === 'blue') {
    g.tube([x, y + .10, z - .23], [x, y + .32, z - .34], .084, .005, bone, 5);
  }
  for (const side of [-1, 1]) {
    const crown = [x + side * .118, y + .098, z + .117];
    const joint = [x + side * (variant === 'black' ? .242 : .170), y + .240, z + .196];
    const tip = [x + side * (variant === 'black' ? .322 : .187), y + (variant === 'white' ? .345 : .274),
      z + (variant === 'black' ? .08 : .337)];
    g.spine([crown, joint, tip], [.060, .030, .002], bone, 5);
    if (metallic || variant === 'green') {
      const fin = [x + side * .246, y + .135, z + .27];
      g.triangle(crown, fin, [x + side * .102, y - .077, z + .118], trim);
      g.tube(crown, fin, .022, 0, shade(trim, 1.26), 4);
    }
    if (variant === 'gold') g.spine([[x + side * .088, y - .093, z - .210], [x + side * .226, y - .199, z - .16],
      [x + side * .291, y - .155, z + .064]], [.023, .014, 0], trim, 4);
  }
}

export function dragonShape(g, { model, variant, body, trim, details, stride, lift, phase, airborne, strike }) {
  if (model === 'dragon-turtle') {
    const swimming = variant === 'turtle';
    g.oval(0, .47, .11, .99, .71, 1.23, shade(body, .75), 8);
    g.pillar(0, .43, .12, .495, .441, .24, body, 8, 1.25, .20);
    g.pillar(0, .67, .12, .441, .24, .24, shade(body, 1.18), 8, 1.25, .20);
    for (const side of [-1, 1]) {
      for (const front of [-1, 1]) {
        const z = front * .36 + .09;
        const shank = [side * .53, .17 + Math.max(0, lift * side * front) * .08, z + stride * .11 * side * front];
        const foot = [side * (swimming ? .86 : .68), .095, z + (swimming ? .17 : -.12)];
        g.spine([[side * .31, .35, z], shank, foot], [.132, .101, .052], shade(body, .84), 5, .69);
        if (details) g.tube([side * .31, .68, z], [side * .39, .84, z + .07], .081, 0, trim, 4);
      }
    }
    g.spine([[0, .40, .59], [.07, .38, .88], [.16, .27, 1.10]], [.117, .070, .003], body);
    g.spine([[0, .43, -.35], [0, .56, -.57], [0, .54 + strike * .08, -.75 - strike * .13]], [.204, .149, .104], body);
    const head = [0, .53 + strike * .08, -.73 - strike * .15];
    const tip = jaw(g, ...head, .31, .33, body, trim, !swimming && details, strike);
    if (!swimming && details) dragonHorns(g, 'green', ...head, trim);
    return { center: [0, .55, .05], head, hand: head, tip };
  }

  const wyvern = model === 'wyvern';
  const pterosaur = variant === 'pterosaur';
  const pseudo = variant === 'pseudodragon';
  const bodyY = airborne ? .70 : .56;
  const belly = shade(trim, .78);
  g.oval(0, bodyY, .06, wyvern ? .52 : .67, .62, 1.11, body, 8);
  g.oval(0, bodyY - .132, -.15, .50, .38, .68, belly, 6);
  const tail = [[0, bodyY, .47], [.03, bodyY - .032, .79], [.18 + stride * .09, bodyY - .115, 1.12],
    [.35 + stride * .11, bodyY + (wyvern ? .22 : -.08), 1.42], [.42 + stride * .13, bodyY + (wyvern ? .29 : .055), 1.63]];
  g.spine(tail, [.246, .151, .102, .053, .009], body, 6, .73);
  if (wyvern && !pterosaur) g.tube(tail.at(-2), [.43 + stride * .13, bodyY + .18, 1.71], .089, 0, bone, 5);
  if (pseudo && details) g.tube(tail.at(-2), tail.at(-1), .055, .007, trim, 4);

  const reach = strike * .21;
  const head = [0, bodyY + (pterosaur ? .27 : .46) + strike * .094, -.71 - reach];
  const neck = [0, bodyY + .20, -.43 - reach * .37];
  g.spine([[0, bodyY, -.25], neck, head], [.283, .186, .135], body, 7, .85);
  g.tube([0, bodyY - .115, -.37], [0, head[1] - .13, head[2] + .027], .142, .088, belly, 5, .66);
  const tip = jaw(g, ...head, pterosaur ? .20 : .37, pterosaur ? .60 : .42, body, belly, details && !pterosaur, strike);
  if (pterosaur && details) g.tube([0, head[1] + .07, head[2] + .06], [0, head[1] + .31, head[2] + .32], .066, 0, trim, 4);
  else if (details) dragonHorns(g, variant, ...head, trim);

  for (const side of [-1, 1]) {
    for (const front of wyvern ? [1] : [-1, 1]) {
      const sine = stride * side * front;
      const footY = airborne ? .33 - front * .07 : .086 + Math.max(0, lift * side * front) * .14;
      const upper = [side * .225, bodyY + (front > 0 ? -.09 : -.14), front * .31];
      const knee = [side * .35, (upper[1] + footY) / 2 + .040, front * .35 - (front > 0 ? .12 : -.04) + sine * .11];
      const foot = [side * .33, footY, front * .35 - .065 + sine * .15 + (airborne ? .18 : 0)];
      g.spine([upper, knee, foot], [front > 0 ? .153 : .127, .104, .066], shade(body, .83), 6);
      g.oval(...foot, .200, .147, .260, body, 5);
      if (details) for (const toe of [-1, 0, 1]) {
        const x = foot[0] + .051 * toe;
        g.tube([x, foot[1], foot[2] - .081], [x + .012 * toe, foot[1] - .029, foot[2] - .176], .032, .003, bone, 4);
      }
    }
  }
  if (details && !pterosaur) for (let i = 0; i < 5; i++) {
    const z = -.22 + i * .187;
    const y = bodyY + .28 - i * .026;
    g.tube([0, y, z], [0, y + (variant === 'green' ? .24 : .14) - i * .015, z + .103], .050 - i * .005, 0, belly, 4, .69);
  }
  creatureWings(g, { root: [0, bodyY + .16, -.23], span: pterosaur ? 1.59 : 1.35,
    rise: airborne ? .68 : .80, length: 1.21, tint: trim, trim: shade(body, .76), phase, airborne });
  return { center: [0, bodyY + .10, 0], head, hand: head, tip };
}

const beastProfiles = {
  canine: { y: .43, width: .38, length: .86, head: .22, snout: .26, ear: .14, leg: .075, neck: .21, tail: .44 },
  feline: { y: .42, width: .38, length: .85, head: .28, snout: .15, ear: .062, leg: .073, neck: .13, tail: .47 },
  bear: { y: .51, width: .55, length: .98, head: .30, snout: .23, ear: .067, leg: .118, neck: .10, tail: .17 },
  hoofed: { y: .64, width: .43, length: .89, head: .23, snout: .27, ear: .11, leg: .067, neck: .28, tail: .38 },
  'winged-beast': { y: .54, width: .47, length: .9, head: .29, snout: .24, ear: .076, leg: .083, neck: .26, tail: .43 },
};

const beastVariants = {
  rodent: { y: .24, width: .32, length: .66, head: .22, snout: .19, neck: .08, ear: .087, leg: .056, tail: .57 },
  boar: { y: .47, width: .46, head: .32, snout: .30, ear: .108, leg: .083, neck: .10, tail: .19 },
  hippo: { y: .48, width: .59, head: .34, snout: .25, ear: .055, leg: .105, neck: .10, tail: .16 },
  rhino: { y: .53, width: .55, head: .31, snout: .33, ear: .075, leg: .111, neck: .08, tail: .29 },
  elephant: { y: .69, width: .58, head: .30, snout: .22, ear: .16, leg: .122, neck: .16, tail: .30 },
  camel: { y: .71, width: .41, head: .22, snout: .22, ear: .068, leg: .066, neck: .53, tail: .34 },
  donkey: { y: .56, width: .43, length: .81, head: .24, snout: .27, ear: .24, leg: .062, neck: .23, tail: .32 },
  horse: { y: .67, width: .43, head: .25, snout: .34, ear: .15, leg: .072, neck: .31, tail: .57 },
};

export function beastShape(g, { model, variant, body, trim, details, stride, lift, phase, airborne, strike }) {
  const { y, width, length, head: headWidth, snout, ear, leg, neck, tail } = { ...beastProfiles[model], ...beastVariants[variant] };
  const hooves = model === 'hoofed' || variant === 'horse';
  const bareBones = variant === 'bones';
  const frontZ = -length * .32;
  const rearZ = length * .34;
  if (bareBones) {
    g.tube([0, y + .13, frontZ - .11], [0, y + .13, rearZ + .06], .066, .043, body, 5);
    for (let i = 0; i < 5; i++) {
      const z = -.26 + i * .120;
      for (const side of [-1, 1]) g.spine([[0, y + .13, z], [side * .146, y + .048, z], [side * .143, y - .112, z],
        [side * .035, y - .153, z + .04]], [.040, .035, .027, .014], body, 4);
    }
  } else {
    g.oval(0, y, .026, width, width * .87, length, body, 7);
    g.oval(0, y + .009, frontZ, width * 1.05, width * (model === 'bear' ? 1.12 : .94), length * .48, shade(body, 1.08), 6);
    if (variant === 'camel') g.oval(0, y + .22, .045, .26, .237, .36, shade(body, 1.11), 6);
  }
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const z = front < 0 ? frontZ : rearZ;
      const offset = front * side;
      const footZ = z + stride * offset * .142;
      const footY = airborne ? .21 + front * .044 : .077 + Math.max(0, lift * offset) * .104;
      const thigh = [side * width * .36, y - .025, z];
      const knee = [side * width * .43, y * .48 + footY * .30, z + .088 - front * .11 + stride * offset * .065];
      const foot = [side * width * .46, footY, footZ];
      g.spine([thigh, knee, foot], [leg * (bareBones ? .64 : 1.32), leg * .76, leg * .55], shade(body, .88), 5);
      g.box(foot[0], foot[1] - .045, foot[2] - .029, leg * 1.53, leg * .91, leg * 2.25, hooves ? shade(body, .49) : shade(body, .72));
    }
  }
  g.spine([[0, y + .081, length * .44], [.066 + stride * .05, y + .12 + tail * .10, length * .50 + tail * .46],
    [.16 + stride * .07, y + (hooves ? -.17 : .142), length * .44 + tail]], [tail * .135, tail * .110, tail * .021], shade(body, .90), 5);
  const headY = y + neck * .78 + strike * .08;
  const headZ = frontZ - .174 - strike * .115;
  g.tube([0, y + .019, frontZ], [0, headY, headZ], width * .38, headWidth * .42, body, 6);
  if (variant === 'lion' && details) g.oval(0, headY, headZ + .06, .43, .44, .33, shade(body, .67), 7);

  const heads = variant === 'two-headed' ? [-.142, .142] : [0];
  for (const x of heads) {
    const beak = variant === 'gryphon';
    g.oval(x, headY, headZ, headWidth * 1.07, headWidth * .94, headWidth * 1.05, beak ? shade(trim, 1.12) : body, 6);
    const chinY = headY - headWidth * (hooves ? .26 : .08);
    g.tube([x, chinY, headZ - .04], [x, chinY - (beak ? .049 : .022), headZ - snout * .71], headWidth * .40,
      headWidth * (hooves ? .32 : .26), beak || variant === 'donkey' ? trim : shade(body, 1.21), 5, .65);
    g.box(x, chinY - .028, headZ - snout * .72, headWidth * .45, .042, .029, beak ? shade(trim, .66) : ink);
    creatureEyes(g, x, headY + .035, headZ - headWidth * .38, headWidth * .38, undefined, .037, .5);
    for (const side of [-1, 1]) {
      const base = [x + side * headWidth * .32, headY + headWidth * .31, headZ + .032];
      const end = [base[0] + side * ear * .37, base[1] + ear, base[2] + .021];
      g.tube(base, end, ear * (variant === 'donkey' ? .21 : .46), (model === 'bear' || variant === 'rodent') ? ear * .22 : 0, shade(body, .84), 4, .55);
      if (variant === 'boar' && details) g.spine([[side * .077, chinY - .072, headZ - .153], [side * .120, chinY - .06, headZ - .209],
        [side * .129, chinY + .028, headZ - .213]], [.032, .021, 0], bone, 4);
      if (variant === 'antlers' && details) {
        const root = [side * .07, headY + .08, headZ + .04];
        const joint = [side * .174, headY + .31, headZ + .049];
        g.spine([root, joint, [side * .242, headY + .53, headZ + .11]], [.045, .028, 0], bone, 5);
        g.tube(joint, [side * .184, headY + .46, headZ - .093], .022, 0, bone, 4);
        g.tube([side * .216, headY + .418, headZ + .079], [side * .305, headY + .52, headZ + .049], .016, 0, bone, 4);
      }
      if (variant === 'goat' && details) g.spine([[side * .068, headY + .077, headZ], [side * .106, headY + .192, headZ + .07],
        [side * .130, headY + .233, headZ + .173]], [.047, .029, 0], bone, 5);
      if (variant === 'elephant') {
        g.tube([side * .08, headY + .040, headZ + .049], [side * .27, headY - .04, headZ + .11], .137, .026, shade(body, .92), 5, .91);
        if (details) g.spine([[side * .085, chinY - .027, headZ - .07], [side * .121, chinY - .13, headZ - .277],
          [side * .143, chinY - .053, headZ - .414]], [.054, .034, 0], bone, 5);
      }
      if (variant === 'tiger' && details) for (let i = 0; i < 3; i++) {
        const z = .27 - .20 * i;
        g.triangle([side * width * .28, y + width * .36, z], [side * width * .49, y + .025, z + .019],
          [side * width * .33, y + width * .32, z - .059], trim);
      }
    }
  }
  if (variant === 'unicorn' || variant === 'rhino') {
    const base = [0, headY + .068, headZ - (variant === 'rhino' ? .205 : .052)];
    g.tube(base, [0, base[1] + (variant === 'rhino' ? .161 : .29), base[2] - .10], variant === 'rhino' ? .061 : .053, 0, bone, 5);
  }
  if (variant === 'elephant') g.spine([[0, headY - .061, headZ - .11], [0, headY - .211, headZ - .235],
    [0, headY - .377, headZ - .212], [.03, headY - .427, headZ - .319]], [.113, .077, .057, .038], body, 5);
  if (variant === 'horse' || variant === 'unicorn') {
    g.tube([0, headY + .099, headZ + .056], [0, y + .14, frontZ + .116], .078, .132, shade(trim, .73), 5, .60);
  }
  if (model === 'winged-beast') {
    creatureWings(g, { root: [0, y + .145, frontZ], span: 1.03, rise: .64, length: .89,
      tint: trim, trim: variant === 'manticore' ? shade(body, .71) : shade(trim, .83), phase, airborne,
      feathered: !['manticore', 'chimera'].includes(variant) });
    if (variant === 'manticore') g.tube([.14, y + .12, rearZ + .31], [.23, y + .26, rearZ + .58], .082, 0, bone, 5);
    if (variant === 'chimera') for (const side of [-1, 1]) {
      g.tube([side * .07, y + .08, frontZ], [side * .25, headY + .03, headZ + .015], .121, .101, body, 5);
      jaw(g, side * .24, headY + .04, headZ, .221, .211, shade(body, side < 0 ? .72 : 1.22), trim, details, strike);
    }
  }
  return { center: [0, y, 0], head: [0, headY, headZ], hand: [0, headY - .029, headZ], tip: [0, headY - .051, headZ - snout * .75] };
}

export function birdShape(g, { model, variant, body, trim, details, stride, lift, phase, airborne, strike }) {
  const bat = model === 'bat';
  const running = variant === 'flightless';
  const y = running ? .70 : airborne ? .64 : .37;
  const beakZ = running ? -.39 : -.32;
  const headY = y + (running ? .32 : .18);
  g.oval(0, y, .045, bat ? .28 : .37, bat ? .35 : .37, .61, body, 6);
  g.tube([0, y, -.117], [0, headY, beakZ + .09], .15, .112, shade(body, 1.07), 5);
  g.oval(0, headY, beakZ + .071, variant === 'owl' ? .333 : .239, .252, .253, body, 7);
  if (bat) {
    g.tube([0, headY - .042, beakZ], [0, headY - .043, beakZ - .130], .092, .057, shade(body, 1.27), 5);
  } else {
    g.tube([0, headY - .020, beakZ], [0, headY - .080 - strike * .083, beakZ - (running ? .267 : .174) - strike * .085],
      running ? .099 : .068, .006, trim, 4, .77);
  }
  for (const side of [-1, 1]) {
    if (bat || variant === 'owl') g.tube([side * .073, headY + .043, beakZ + .063],
      [side * (bat ? .16 : .13), headY + (bat ? .256 : .184), beakZ + .074], bat ? .074 : .041, .004, shade(body, 1.11), 4, .65);
    if (variant === 'owl') g.oval(side * .079, headY + .013, beakZ - .021, .145, .148, .053, trim, 6);
    if (running || !airborne) {
      const foot = [side * .109, .081 + Math.max(0, lift * side) * .081, -.04 + side * stride * .189];
      g.spine([[side * .11, y, .017], [side * .142, y * .47, .105 + stride * side * .072], foot], [.065, .042, .022], shade(trim, .85), 5);
      if (details) for (const toe of [-1, 0, 1]) {
        g.tube(foot, [foot[0] + toe * .046, foot[1] - .035, foot[2] - .115], .022, .003, trim, 4);
      }
    }
  }
  creatureEyes(g, 0, headY + .017, beakZ - .030, variant === 'owl' ? .076 : .070, undefined, variant === 'owl' ? .065 : .038);
  if (running) {
    for (const side of [-1, 1]) g.tube([side * .103, y + .06, -.127], [side * .239, y - .079, .268], .089, .027, shade(body, .77), 5);
  } else {
    creatureWings(g, { root: [0, y + .04, -.117], span: bat ? .87 : .96, rise: .63, length: .78, tint: bat ? trim : body,
      trim: bat ? body : shade(trim, .83), phase, airborne, feathered: !bat });
  }
  g.tube([0, y + .041, .235], [0, y - .033, .491], .123, .034, shade(body, .79), 5, .55);
  return { center: [0, y, 0], head: [0, headY, beakZ], hand: [0, headY, beakZ], tip: [0, headY - .067, beakZ - .22] };
}

export function reptileShape(g, { model, variant, body, trim, details, stride, lift, strike }) {
  if (model === 'dinosaur' && variant === 'biped') {
    g.oval(0, .65, .16, .52, .57, .89, body, 7);
    g.spine([[0, .66, .43], [.03, .66, .75], [.15 + stride * .063, .49, 1.17]], [.215, .11, .005], shade(body, .88), 6);
    for (const side of [-1, 1]) {
      const foot = [side * .185, .095 + Math.max(0, lift * side) * .08, .06 + stride * side * .20];
      g.spine([[side * .139, .65, .21], [side * .249, .38, .019 + stride * side * .107], foot], [.15, .097, .068], body, 6);
      g.box(foot[0], foot[1] - .064, foot[2] - .067, .16, .103, .238, shade(body, .73));
      g.spine([[side * .176, .784, -.177], [side * .245, .65, -.304], [side * .203, .656, -.435]], [.065, .042, .024], trim, 5);
    }
    const head = [0, 1.007 + strike * .083, -.52 - strike * .16];
    g.spine([[0, .65, -.047], [0, .864, -.257], head], [.236, .176, .138], body, 6);
    const tip = jaw(g, ...head, .345, .441, shade(body, 1.08), trim, details, strike);
    return { center: [0, .65, .083], head, hand: head, tip };
  }

  const frog = variant === 'frog';
  const long = variant === 'crocodile' || variant === 'hydra';
  const armored = model === 'dinosaur';
  const horned = variant === 'horned';
  const y = armored ? .52 : frog ? .27 : long ? .27 : .34;
  const width = armored ? .60 : frog ? .53 : .42;
  const length = armored || long ? 1.02 : frog ? .63 : .77;
  g.oval(0, y, .100, width, y * .94, length, body, 7);
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const footY = .072 + Math.max(0, lift * side * front) * .057;
      const footZ = front * length * .36 + stride * side * front * .108;
      const spread = frog && front > 0 ? .35 : width * .48;
      const leg = armored ? .114 : frog && front > 0 ? .125 : .066;
      g.spine([[side * width * .29, y + .013, front * length * .31], [side * (spread + .08), y * .60, footZ + .06],
        [side * spread, footY, footZ]], [leg, leg * .74, leg * .58], shade(body, .83), 5);
      g.box(side * spread, footY - .037, footZ - .049, leg * 1.59, .060, leg * 2.32, shade(body, .77));
    }
  }
  if (!frog) {
    const end = .62 + length * .42;
    g.spine([[0, y, length * .455], [.042 + stride * .071, y * .80, .61], [.187 + stride * .065, y * .43, end]],
      [width * .31, width * .19, details && variant === 'armored' ? .071 : .006], body, 6, .68);
    if (details && variant === 'armored') g.oval(.18 + stride * .064, y * .51, end, .26, .154, .242, trim, 6);
  }
  let head = [0, y + (armored ? .06 : .045), -length * .41 - strike * .12];
  let tip;
  if (variant === 'hydra') {
    head = [0, .98, -.59];
    for (let i = -2; i <= 2; i++) {
      const offset = Math.abs(i);
      const headAt = [i * .189, .98 - offset * .15 + strike * .041, -.64 + offset * .075 - strike * .10];
      g.spine([[i * .056, y + .118, -.308], [i * .122, .59 - offset * .055, -.398 + offset * .023], headAt],
        [.121, .084, .064], body, 5);
      const mouth = jaw(g, ...headAt, .196, .236, body, trim, details, strike);
      if (!i) tip = mouth;
    }
  } else if (frog) {
    g.oval(0, y + .066, head[2] - .026, .499, .255, .371, shade(body, 1.12), 7);
    g.tube([0, y + .008, head[2] + .018], [0, y - .018 - strike * .06, head[2] - .206], .211, .152, trim, 6, .37);
    for (const side of [-1, 1]) g.oval(side * .157, y + .192, head[2] - .061, .142, .145, .159, body, 6);
    creatureEyes(g, 0, y + .208, head[2] - .123, .161, undefined, .057);
    tip = [0, y + .046, head[2] - .243];
  } else {
    if (horned) {
      g.tube([0, y + .187, head[2] + .148], [0, y + .153, head[2] + .04], .317, .210, trim, 7, 1.15);
      for (const side of [-1, 1]) g.tube([side * .151, y + .205, head[2] + .022], [side * .181, y + .37, head[2] - .213], .055, 0, bone, 4);
      g.tube([0, y + .122, head[2] - .21], [0, y + .224, head[2] - .263], .052, 0, bone, 4);
    }
    tip = jaw(g, ...head, armored ? .363 : .305, long ? .481 : .296, shade(body, 1.12), trim, details, strike);
  }
  if (details && !frog) for (let i = 0; i < (armored ? 7 : 5); i++) {
    const z = -.22 + i * .134;
    const back = [0, y + y * .434 - i * .008, z];
    g.tube(back, [0, back[1] + (armored ? .153 : .091) - i * .010, z + .072], armored ? .076 : .043, .002, shade(trim, .84), 4, .71);
  }
  return { center: [0, y, .05], head, hand: head, tip };
}

export function apeShape(g, { variant, body, trim, stride, lift, strike, details }) {
  const y = variant === 'baboon' ? .57 : .69;
  g.oval(0, y, .044, .59, .62, .47, body, 7);
  g.oval(0, y + .03, -.124, .44, .43, .231, trim, 6);
  const head = [0, y + .342 + strike * .035, -.168 - strike * .113];
  g.oval(...head, .334, .295, .308, body, 7);
  g.tube([0, head[1] - .047, head[2] - .075], [0, head[1] - .072, head[2] - (details && variant === 'baboon' ? .224 : .163)],
    .117, .071, shade(trim, 1.13), 5, .65);
  creatureEyes(g, 0, head[1] + .024, head[2] - .142, .085);
  let hand;
  for (const side of [-1, 1]) {
    const foot = [side * .157, .095 + Math.max(0, lift * side) * .089, .175 + stride * side * .153];
    g.spine([[side * .182, y - .19, .129], [side * .214, .278, .22], foot], [.107, .082, .058], shade(body, .79), 5);
    g.box(foot[0], foot[1] - .065, foot[2] - .045, .155, .087, .234, trim);
    const reach = [side * (.373 + strike * .070), .13 + strike * .34, -.223 + stride * side * .144 - strike * .305];
    g.spine([[side * .237, y + .124, -.063], [side * .349, mix(.37, .48, strike), -.077], reach], [.146, .120, .093], body, 6);
    g.oval(...reach, .189, .155, .183, trim, 5);
    if (side > 0) hand = reach;
  }
  if (variant === 'baboon') g.spine([[0, y - .10, .239], [.068, y + .047, .442], [.177, y + .228, .594]], [.046, .030, .004], body, 5);
  return { center: [0, y, 0], head, hand, tip: hand };
}
