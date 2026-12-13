import { shade } from './world-mesh.mjs';
import { bone, creatureEyes, creatureWings, ink } from './world-creature-geometry.mjs';

const TAU = 2 * Math.PI;

function spiral(g, start, turns, radius, rise, width, tint) {
  const [x, y, z] = start;
  const at = fraction => {
    const angle = fraction * TAU * turns;
    const spread = radius * (.32 + fraction * .68);
    return [x + Math.cos(angle) * spread + fraction * .059, y + rise * fraction, z + Math.sin(angle) * spread];
  };
  const segments = Math.ceil(turns * 8);
  for (let i = 0; i < segments; i++) {
    const fraction = i / segments;
    const a = at(fraction), b = at((i + 1) / segments);
    g.tube(a, b, width * (.47 + fraction * .53), width * (.51 + fraction * .49), shade(tint, .80 + i % 3 * .13), 4, .62);
  }
}

export function elementalShape(g, { model, variant, body, trim, details, phase, strike, stride, lift }) {
  const motion = Math.sin(phase) * .07;
  const hand = [.43, .78, -.19 - strike * .20];
  if (model === 'air-elemental' || model === 'water-elemental') {
    const air = model === 'air-elemental';
    const top = air ? 1.16 : .94;
    const base = air ? .10 : .044;
    if (!air) {
      g.oval(0, .105, .020, .84, .171, .70, shade(body, .83), 8);
      g.oval(.069, .13, .173, .72, .165, .68, body, 8);
    }
    g.pillar(-.042, base, .109, air ? .076 : .270, .192, .36, shade(body, .83), 7, .91, motion);
    g.pillar(.005, base + .275, .053, .166, .266, .34, body, 8, .87, motion);
    g.oval(.032, top - .345, .012, .71, .48, .49, body, 8);
    g.oval(.058 + motion, top - .10, .022, .44, .348, .43, shade(body, 1.09), 7);
    spiral(g, [.012, base + .025, .01], air ? 2 : 1.45, air ? .38 : .46, top - base - .271,
      air ? .063 : .077, trim);
    for (const side of [-1, 1]) {
      const hand = [side * (.53 + motion * .45), top - .393 + strike * .062 - side * motion, -.315 - strike * .18];
      g.spine([[side * .22, top - .277, .012], [side * .464, top - .220, .060], hand], [.133, .102, .046], shade(body, 1.08), 6, .83);
      if (details) g.spine([hand, [hand[0] + side * .15, hand[1] + .094, hand[2] - .039],
        [hand[0] + side * .158, hand[1] + .22, hand[2] + .058]], [.060, .059, .003], trim, 5, .64);
    }
    g.box(.051, top - .155, -.192, .213, .086, .034, shade(body, .54));
    creatureEyes(g, .051, top - .128, -.217, .049, shade(trim, 1.18), .042);
    if (details) {
      const crest = [[-.18, top - .040, .021], [.13 + motion, top + .147, .013], [.35, top + .089, .143]];
      g.spine(crest, [.091, .097, 0], trim, 5, .55);
      if (variant === 'djinn') g.pillar(.043, top + .008, .020, .188, .126, .15, shade(trim, .90), 7);
    }
    return { center: [0, top - .42, 0], head: [.051, top - .10, .02], hand, tip: [hand[0], hand[1], hand[2] - .11] };
  }

  if (model === 'fire-elemental') {
    g.pillar(0, .13, .064, .128, .270, .31, shade(body, .72), 7, 1.10);
    g.oval(0, .57, .055, .56, .51, .46, body, 7);
    g.oval(.05 + motion, .89, -.037, .408, .393, .37, shade(body, 1.11), 7);
    for (let i = 0; i < (details ? 7 : 4); i++) {
      const angle = i * 2.4;
      const x = Math.cos(angle) * .234, z = Math.sin(angle) * .166;
      const y = .31 + i * .076;
      g.spine([[x, y, z], [x * 1.22 + motion, y + .31, z + .036], [x * .74 - motion, y + .51, z + .084]],
        [.093, .071, 0], i % 2 ? trim : shade(body, 1.23), 5, .71);
    }
    for (const side of [-1, 1]) {
      g.spine([[side * .182, .709, .026], [side * .367, .532, .043], [side * .476, .67 + .10 * strike, -.18 - .20 * strike]],
        [.146, .105, .019], body, 5);
      if (variant === 'efreet' && details) g.tube([side * .109, .977, -.023], [side * .192, 1.18, .038], .045, 0, shade(body, .54), 4);
    }
    creatureEyes(g, .05 + motion, .891, -.21, .060, trim, .049);
    return { center: [0, .58, 0], head: [.05 + motion, .89, -.037], hand, tip: [hand[0] + .07, hand[1] + .06, hand[2] - .03] };
  }

  g.oval(0, .672, .025, .66, .59, .46, body, 6);
  g.oval(.035, .994, -.059, .364, .345, .376, shade(body, 1.12), 5);
  for (const side of [-1, 1]) {
    const foot = [side * .184, .10 + Math.max(0, side * lift) * .089, -.037 + side * stride * .124];
    g.spine([[side * .150, .502, .05], [side * .213, .292, .093 + side * stride * .057], foot], [.176, .136, .109], body, 5);
    g.oval(...foot, .274, .209, .37, shade(body, .78), 5);
    const fist = [side * (.416 + strike * .046), .36 + strike * .377, -.117 - strike * .26];
    g.spine([[side * .313, .797, .018], [side * .431, .58 + strike * .05, .025], fist], [.193, .157, .106], body, 5);
    g.oval(...fist, .273, .238, .256, shade(body, 1.09), 5);
    if (details) g.tube([side * .261, .825, .02], [side * .344, 1.049, .086], .122, .009, trim, 5);
  }
  creatureEyes(g, .031, 1.012, -.249, .063, trim, .046);
  if (variant === 'crystal' && details) g.tube([0, .908, .011], [0, 1.300, .042], .142, 0, trim, 6);
  return { center: [0, .62, 0], head: [.035, .994, -.059], hand: [.42, .36 + strike * .377, -.117 - strike * .26],
    tip: [.45, .36 + strike * .377, -.188 - strike * .26] };
}

export function arthropodShape(g, { model, variant, body, trim, details, stride, lift, phase, airborne, strike }) {
  const spider = model === 'spider';
  const crustacean = model === 'crustacean';
  const scorpion = variant === 'scorpion';
  const centipede = variant === 'centipede';
  const wasp = variant === 'wasp';
  const y = wasp ? .54 : .28;
  const length = centipede ? .75 : .41;
  const width = crustacean ? .48 : .37;
  g.oval(0, y + .045, length * .55, width * 1.13, width * .93, length * 1.20, body, 7);
  g.oval(0, y - .024, -.102, width * .92, width * .70, .38, shade(body, .88), 6);
  const pairs = spider || crustacean ? 4 : centipede ? 6 : 3;
  for (const side of [-1, 1]) {
    for (let i = 0; i < pairs; i++) {
      const fraction = i / (pairs - 1);
      const z = -.26 + fraction * (centipede ? .88 : .54);
      const legSpread = (spider ? .49 : .32) + Math.sin(fraction * Math.PI) * .075;
      const step = side * (i % 2 ? 1 : -1);
      g.spine([[side * .12, y - .01, z], [side * legSpread, y + (spider ? .16 : .031), z + stride * step * .077],
        [side * (legSpread + .121), wasp ? .33 : .055 + Math.max(0, step * lift) * .063, z + (fraction - .5) * .31 + stride * step * .113]],
      [.046, .029, .009], shade(body, i % 2 ? .83 : 1.04), 4);
    }
    if (!spider && !crustacean && details) g.spine([[side * .086, y + .061, -.212], [side * .148, y + .235, -.301],
      [side * .174, y + .257, -.429]], [.024, .017, .004], trim, 4);
    if (crustacean || variant === 'mantis') {
      const x = side * .31, z = -.402 - strike * .17;
      g.spine([[side * .132, y + .01, -.17], [side * .295, y + .064, -.28], [x, y + .094, z]], [.074, .061, .057], body, 5);
      g.tube([x, y + .094, z + .038], [x + side * .08, y + .111, z - .156], .060, .003, trim, 5);
      g.tube([x, y + .094, z + .038], [x - side * .054, y + .10, z - .165], .064, .003, shade(body, 1.14), 5);
    } else if (spider && details) g.tube([side * .092, y - .028, -.241], [side * .112, y - .113, -.366], .048, .003, trim, 4);
  }
  if (scorpion) {
    g.spine([[0, .33, .299], [0, .45, .547], [0, .743, .501], [0, .869, .282], [.02, .732, .133]], [.139, .114, .088, .071, .007], trim, 6);
  } else if (centipede) {
    for (let i = 1; i <= 4; i++) g.oval(Math.sin(i * .9) * .07, y * .94, -.095 + i * .156, .300 - i * .029,
      .283 - i * .030, .282, shade(body, i % 2 ? 1.14 : .85), 5);
  } else if (wasp) {
    creatureWings(g, { root: [0, y + .094, -.118], span: .72, rise: .45, length: .58, tint: shade(trim, 1.41), trim,
      phase, airborne });
    g.tube([0, y + .018, .302], [0, y - .163, .538], .077, 0, trim, 4);
  } else if (variant === 'drider') {
    g.pillar(0, y + .027, -.126, .17, .22, .48, shade(body, 1.23), 6, .72);
    g.oval(0, y + .657, -.159, .243, .243, .256, trim, 6);
    for (const side of [-1, 1]) g.spine([[side * .15, y + .444, -.135], [side * .30, y + .31, -.209],
      [side * (.29 + .10 * strike), y + .235 + .11 * strike, -.33 - .21 * strike]], [.074, .053, .039], trim, 5);
    creatureEyes(g, 0, y + .66, -.280, .047);
  }
  if (details || spider) creatureEyes(g, 0, y + .047, -.268, .067, shade(trim, 1.25), .044);
  if (spider && details) creatureEyes(g, 0, y + .089, -.243, .117, shade(trim, 1.24), .027);
  const head = [0, y + .02, -.22];
  return { center: [0, y + .05, 0], head, hand: crustacean ? [.31, y + .105, -.49 - strike * .17] : head,
    tip: [crustacean ? .34 : 0, y + .011, -.36 - strike * .14] };
}

export function serpentShape(g, { variant, body, trim, details, phase, airborne, stride, strike }) {
  const worm = variant === 'worm';
  const winged = variant === 'winged';
  const head = [0, worm ? 1.06 + strike * .17 : .71 + strike * .16, -.44 - strike * .20];
  const coil = [[.39, .11, .40], [.15, .13, .49], [-.23, .17, .27], [-.25 + stride * .058, .19, -.011],
    [.12 + stride * .088, .224, .04], [.23, .31, -.17], [.062, head[1] * .78, head[2] + .167], head];
  const radii = worm ? [.04, .11, .159, .184, .197, .211, .185, .175] : [.018, .046, .065, .084, .096, .107, .084, .077];
  g.spine(coil, radii, body, 7, .88);
  if (worm) {
    g.tube([head[0], head[1] + .031, head[2] + .075], [head[0], head[1] + .020, head[2] - .15], .201, .187, body, 8);
    g.oval(head[0], head[1] + .023, head[2] - .150, .285, .267, .096, ink, 7);
    if (details) for (let i = 0; i < 7; i++) {
      const angle = i * TAU / 7;
      const x = Math.cos(angle), y = Math.sin(angle);
      g.tube([x * .157, head[1] + .028 + y * .149, head[2] - .152], [x * .105, head[1] + .028 + y * .112, head[2] - .208], .035, 0, bone, 4);
    }
  } else if (variant === 'serpentine') {
    g.oval(0, head[1] - .135, head[2] + .108, .374, .350, .261, body, 6);
    g.oval(0, head[1] + .154, head[2] + .070, .246, .277, .273, trim, 7);
    for (const side of [-1, 1]) g.spine([[side * .145, head[1] - .081, head[2] + .080], [side * .31, head[1] - .16, head[2] + .025],
      [side * .34, head[1] - .22 + strike * .17, head[2] - .13]], [.078, .058, .027], body, 5);
    creatureEyes(g, 0, head[1] + .173, head[2] - .069, .047);
  } else {
    g.tube([0, head[1], head[2] + .089], [0, head[1] + .021, head[2] - .176], .139, .077, shade(body, 1.11), 6, .54);
    g.tube([0, head[1] - .045, head[2] + .03], [0, head[1] - .056 - .08 * strike, head[2] - .178], .112, .069, trim, 5, .36);
    creatureEyes(g, 0, head[1] + .025, head[2] - .086, .087, undefined, .033);
    if (details) for (const side of [-1, 1]) g.tube([side * .066, head[1] - .038, head[2] - .14],
      [side * .063, head[1] - .094, head[2] - .174], .015, 0, bone, 4);
  }
  if (winged) creatureWings(g, { root: [0, .59, -.30], span: .95, rise: .47, length: .67, tint: trim, trim: body, phase, airborne, feathered: true });
  return { center: [0, .35, 0], head, hand: head, tip: [0, head[1] - .047, head[2] - .22] };
}

export function aquaticShape(g, { variant, body, trim, details, stride, phase, strike }) {
  const whale = variant === 'whale';
  const shark = variant === 'shark' || variant === 'default';
  const seer = variant === 'seer';
  const seaHorse = variant === 'seahorse';
  const swim = Math.sin(phase) * (stride ? .08 : .02);
  const y = whale ? .62 : .47;
  const length = seaHorse ? .67 : 1.14;
  const width = whale ? .62 : .47;
  g.oval(0, y, 0, width, width * .95, length, body, 8);
  g.oval(0, y - .132, -.077, width * .83, width * .63, length * .86, shade(trim, .90), 6);
  const tail = [swim, y - (seaHorse ? .30 : .12), length * .76];
  g.spine([[0, y - .028, length * .32], [swim * .35, y - .067, length * .55], tail], [width * .34, .134, .049], body, 6, .75);
  if (seaHorse || seer) {
    g.spine([tail, [swim + .06, y - .32, length * .84], [swim + .12, y - .22, length * .76]], [.069, .041, .005], trim, 5);
  } else if (whale) {
    for (const side of [-1, 1]) g.triangle([swim, y - .10, length * .61], [swim + side * .356, y - .093, length * .88], tail, shade(body, .78));
  } else {
    g.triangle([swim, y - .10, length * .62], [swim + .041, y + .192, length * .90], tail, body);
    g.triangle([swim, y - .094, length * .62], tail, [swim - .055, y - .286, length * .89], shade(trim, .73));
  }
  for (const side of [-1, 1]) {
    g.triangle([side * .153, y, -.20], [side * (.434 + swim), y - .182, .241], [side * .18, y - .084, .094], shade(body, .83));
    if (seer) g.spine([[side * .114, y + .32, -.267], [side * .237, y + .178, -.284], [side * .262, y + .101 + strike * .30, -.408 - strike * .12]],
      [.067, .048, .027], trim, 5);
  }
  const headZ = -length * .42 - .10 * strike;
  const head = [0, (seaHorse || seer || variant === 'plesiosaur') ? y + .39 : y + .023, headZ];
  if (seaHorse || seer || variant === 'plesiosaur') {
    g.spine([[0, y, -.21], [0, y + .173, headZ + .137], head], [width * .41, .127, .088], body, 6);
    g.oval(...head, .222, .240, .243, trim, 6);
    g.tube([0, head[1] - .035, headZ - .032], [0, head[1] - .039, headZ - .20], .084, .047, body, 5);
  } else if (shark || whale) {
    g.tube([0, y + .03, -.32], [0, y - .013, headZ - .164], width * .47, width * .21, body, 6, .57);
    g.tube([0, y - .09, -.32], [0, y - .091 - strike * .075, headZ - .155], width * .39, width * .17, trim, 6, .44);
    if (shark && details) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      g.tube([side * (.088 + i * .018), y - .057, headZ - .125 + i * .049],
        [side * (.080 + i * .018), y - .120, headZ - .138 + i * .049], .022, 0, bone, 4);
    }
  }
  if (details && !seaHorse && !seer) g.triangle([0, y + .186, -.17], [0, y + .478, .040], [0, y + .146, .257], shade(body, .79));
  creatureEyes(g, 0, head[1] + .014, headZ - .094, (shark || whale) ? width * .396 : .065, undefined, .034, .58);
  return { center: [0, y, 0], head, hand: head, tip: [0, head[1] - .057, headZ - .198] };
}

export function tentacledShape(g, { variant, body, trim, details, phase, stride, strike }) {
  const water = variant === 'octopus' || variant === 'kraken' || variant === 'aboleth';
  const stalk = variant === 'stalk';
  const y = stalk ? .55 : water ? .50 : .35;
  const width = stalk ? .48 : .59;
  if (stalk) g.pillar(0, .045, .094, .32, .165, .96, body, 7, .82);
  else g.oval(0, y, .06, width, water ? .54 : .42, water ? .79 : .63, body, 7);
  g.oval(0, y + .129, -.149, .456, .330, .39, shade(body, 1.11), 6);
  const count = water ? 8 : stalk ? 5 : 4;
  let hand;
  for (let i = 0; i < count; i++) {
    const angle = i * TAU / count - Math.PI / 2;
    const x = Math.cos(angle), z = Math.sin(angle);
    const swing = Math.sin(phase + i * 1.8) * stride * .062;
    const reach = .66 + (i % 2 ? .11 : .20) + strike * (z < 0 ? .21 : 0);
    const tip = [x * reach + swing, .17 + (i % 3) * .11 + strike * .16, z * reach];
    g.spine([[x * .18, y + (stalk ? .13 : -.079), z * .18], [x * .398, y - .13 + (i % 3) * .052, z * .41],
      [x * .68 + swing * .55, .135 + (i % 3) * .059, z * .658], tip], [.096, .076, .049, .008], i % 2 ? body : shade(body, 1.15), 5);
    if (!i) hand = tip;
    if (details && water) g.oval(x * .47, y - .173, z * .49, .075, .048, .067, trim, 5);
  }
  g.tube([0, y - .014, -.21], [0, y - .029, -.37], .136, .103, shade(trim, .77), 6, .66);
  g.oval(0, y - .023, -.368, .191, .117, .055, ink, 6);
  creatureEyes(g, 0, y + .187, -.322, .092, trim, .055);
  if (details && (stalk || variant === 'mouther')) creatureEyes(g, 0, y + .25, -.287, .033, trim, .037);
  return { center: [0, y, 0], head: [0, y + .13, -.16], hand, tip: hand };
}
