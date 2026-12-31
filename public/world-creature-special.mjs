import { shade } from './world-mesh.mjs';
import { bone, creatureEyes, creatureWings, ink } from './world-creature-geometry.mjs';
import { beastShape } from './world-creature-animals.mjs';

function cloakerShape(g, { body, trim, phase, airborne, strike, details }) {
  const lift = airborne ? .45 : .26;
  const face = [0, lift + .29, -.28 - strike * .08];
  const collar = [0, lift + .33, -.12];
  const spine = [0, lift + .21, .20];
  g.oval(0, lift + .22, -.01, .39, .27, .58, body);
  g.oval(...face, .25, .21, .21, shade(body, 1.12));
  g.oval(0, face[1] - .066, face[2] - .083, .18, .096, .044, ink);
  creatureEyes(g, 0, face[1] + .036, face[2] - .09, .064, [1, .72, .30], .041);
  for (const side of [-1, 1]) {
    const wave = Math.sin(phase + side * .3) * (airborne ? .20 : .075);
    const tip = [side * (airborne ? .74 : .56), lift + .19 + wave, .14];
    const shoulder = [side * .31, lift + .38 + wave * .45, -.30];
    const notch = [side * .40, lift + .015 + wave, .38];
    const hem = [side * .18, lift - .065, .54];
    for (const [a, b, c] of [[collar, tip, shoulder], [collar, spine, tip], [spine, notch, tip], [spine, hem, notch]]) {
      g.triangle(a, b, c, body);
      const underside = point => [point[0], point[1] - .015, point[2]];
      g.triangle(underside(a), underside(c), underside(b), shade(trim, .79));
    }
    g.spine([shoulder, tip, notch, hem], [.024, .021, .015, .008], shade(body, 1.3), 4);
    if (details) {
      g.tube(collar, tip, .023, .009, trim, 4);
      g.tube([side * .047, face[1] - .058, face[2] - .109], [side * .038, face[1] - .105, face[2] - .121], .014, 0, bone, 4);
    }
  }
  const curl = Math.sin(phase * .7) * .15;
  g.spine([spine, [0, lift + .075, .46], [curl, lift + .03, .73], [.17 + curl, lift + .25, .88]],
    [.057, .040, .023, 0], trim, 5);
  return face;
}

function echoWeaverShape(g, { body, trim, phase, stride, strike, details }) {
  const pulse = Math.sin(phase) * .036;
  const hood = [0, 1.10 + pulse, -.07];
  g.pillar(0, .17, .04, .28, .17, .74, shade(body, .69), 6);
  g.oval(0, .76, .02, .58, .29, .35, shade(body, .84), 6);
  for (const side of [-1, 1]) {
    g.box(side * .12, .031, -.07 + stride * side * .10, .13, .13, .20, shade(body, .72));
    g.spine([[side * .22, .79, .02], [side * .32, .57, -.09], [side * .25, .52 + strike * .24, -.28 - strike * .16]],
      [.092, .063, .043], trim, 5);
  }
  g.oval(...hood, .41, .39, .36, body, 7);
  g.oval(0, hood[1] - .015, -.235, .24, .205, .058, shade(body, .46), 6);
  g.box(0, hood[1] + .01, -.264, .142, .024 + strike * .018, .024, shade(trim, 1.5));
  for (const offset of [-1, 0, 1]) {
    const x = offset * .095, sway = Math.sin(phase + offset) * .045;
    g.spine([[x, hood[1] - .069, -.23], [x + sway, .87, -.31], [x * 1.7 + sway, .72 + strike * .13, -.38]],
      [.029, .021, .006], trim, 5);
    if (details) g.oval(x * 1.7 + sway, .72 + strike * .13, -.38, .047, .065, .043, shade(trim, 1.28), 5);
  }
  return hood;
}

export function specialCreatureShape(g, options) {
  const { model, variant, body, trim, phase, stride, strike, details } = options;
  const wave = Math.sin(phase);
  let head = [0, .83, -.20];
  switch (model) {
    case 'cloaker': head = cloakerShape(g, options); break;
    case 'echo-weaver': head = echoWeaverShape(g, options); break;
    case 'centaur': {
      beastShape(g, { ...options, model: 'hoofed', variant: variant === 'lion' ? 'lion' : 'horse' });
      g.pillar(0, .54, -.30, .155, .26, .43, trim, 7, .73);
      head = [0, 1.17, -.35];
      g.oval(...head, .251, .29, .233, body);
      for (const side of [-1, 1]) g.spine([[side * .18, .94, -.30], [side * .305, .75, -.37], [side * .25, .65 + strike * .21, -.48]], [.08, .062, .045], body);
      break;
    }
    case 'skeleton': {
      g.spine([[0, .48, 0], [0, .70, .04], [0, 1.04, -.025]], [.10, .057, .051], body);
      for (const side of [-1, 1]) {
        const foot = [side * .11, .059, .143 * stride * side];
        g.spine([[side * .12, .51, 0], [side * .132, .27, -.057], foot], [.058, .046, .033], body);
        g.box(foot[0], foot[1], foot[2] - .07, .12, .061, .19, body);
        g.spine([[side * .166, .89, .018], [side * .264, .72, -.02], [side * .275, .57 + strike * .25, -.11 - strike * .22]], [.05, .038, .03], body);
        for (let rib = 0; rib < 5; rib++) {
          const height = .60 + rib * .059;
          const span = .11 + rib * .015;
          g.spine([[0, height, .069], [side * span, height, -.009], [side * .045, height - .015, -.123]], [.021, .019, .01], bone, 4);
        }
      }
      head = [0, 1.12, -.045];
      g.oval(...head, .245, .26, .21, body);
      creatureEyes(g, 0, 1.13, -.15, .051, ink, .058);
      g.box(0, 1.014, -.138, .114, .042, .065, shade(body, .83));
      if (variant === 'horned') for (const side of [-1, 1]) g.tube([side * .096, 1.176, -.02], [side * .249, 1.33, .064], .05, 0, trim);
      break;
    }
    case 'specter': {
      g.spine([[.06 * wave, .14, .20], [-.08 * wave, .43, .08], [0, .76, 0], [0, 1.01, 0]], [.015, .16, .24, .09], body, 7);
      head = [0, 1.09, -.025];
      g.oval(...head, .29, .31, .29, shade(body, .74));
      g.oval(0, 1.063, -.15, .174, .191, .035, ink, 6);
      creatureEyes(g, 0, 1.096, -.177, .036, trim, .028);
      for (const side of [-1, 1]) g.spine([[side * .18, .82, .05], [side * .31, .72, -.06], [side * .41, .64 + strike * .17, -.25]], [.10, .065, .016], trim);
      break;
    }
    case 'ooze': {
      if (variant === 'cube') {
        g.box(0, .48 + wave * .022, 0, .87, .91, .85, [...body, .71]);
        g.box(-.21, .59, -.17, .31, .045, .22, shade(trim, 1.2));
        if (details) g.tube([.19, .35, -.32], [0, .53, -.06], .034, .034, bone);
      } else {
        g.oval(0, .24, 0, 1 + wave * .08, .52, .83, body);
        for (let i = 0; i < 4; i++) g.oval(.29 * Math.cos(i * 1.85), .25 + .05 * i, .27 * Math.sin(i * 1.85) - strike * .16, .38, .37, .34, shade(body, .81 + .12 * i));
      }
      head = [0, variant === 'cube' ? .62 : .36, -.27];
      break;
    }
    case 'plant':
    case 'fungus': {
      const fungus = model === 'fungus';
      const tree = variant === 'tree';
      const count = fungus ? 5 : tree ? 4 : 6;
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count;
        const x = Math.cos(angle) * .34, z = Math.sin(angle) * .29;
        const top = fungus ? .55 + (i % 3) * .13 : tree ? 1.26 + (i % 2) * .27 : .62 + (i % 3) * .11;
        g.spine([[x * .5, .046, z * .5], [x * .65, top / 2, z], [x + wave * .039, top, z]], [.076, .060, .041], fungus ? trim : shade(body, .65));
        g.oval(x + wave * .039, top, z, fungus ? .34 : .49, fungus ? .15 : .33, fungus ? .33 : .46, shade(fungus ? body : trim, .80 + i * .072), 6);
      }
      g.oval(0, .35, 0, tree ? .37 : .57, tree ? .68 : .60, .43, body);
      head = [0, tree ? 1.20 : .64, -.19];
      break;
    }
    case 'swarm': {
      for (let i = 0; i < 9; i++) {
        const angle = 2.39 * i + wave * .16;
        const radius = .18 + .045 * i;
        const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
        const wings = ['bats', 'birds', 'insects'].includes(variant);
        const y = (wings ? .26 : .07) + (i % 3) * .09;
        g.oval(x, y, z, .12, .105, .173, i % 2 ? body : trim, 5);
        if (wings) for (const side of [-1, 1]) g.triangle([x, y, z], [x + side * .14, y + .062 * Math.sin(phase + i), z + .015], [x, y, z + .11], shade(body, .73));
      }
      head = [0, .30, -.15];
      break;
    }
    case 'animated-object': {
      if (variant === 'sword') {
        g.spine([[-.36, .40, 0], [-.20, .56, -.031], [.33, 1.02 + strike * .14, -.10]], [.065, .077, 0], trim, 4, .42);
        g.tube([-.35, .68, -.03], [-.11, .45, -.03], .033, .033, body);
      } else if (variant === 'claw') {
        g.oval(0, .16, 0, .36, .19, .29, body);
        for (let i = -2; i <= 2; i++) g.spine([[i * .052, .174, -.08], [i * .094, .26, -.18], [i * .10, .14, -.32]], [.041, .029, .006], trim, 4);
      } else {
        for (let i = 0; i < 6; i++) {
          const z = i * .143 - .4, y = .27 + .09 * Math.sin(phase + i * .79);
          const nextY = .27 + .09 * Math.sin(phase + (i + 1) * .79);
          g.quad([-.33, y, z], [.33, y, z], [.33, nextY, z + .143], [-.33, nextY, z + .143], i % 2 ? body : trim);
          g.tube([-.33, y, z], [.33, y, z], .017, .017, trim, 4);
        }
      }
      head = [0, .69, 0];
      break;
    }
    case 'orb': {
      const y = .67 + wave * .09;
      const manyEyed = variant === 'many-eyed';
      g.oval(0, y, 0, .60, .56, .55, body, 8);
      g.oval(0, y, -.27, .30, .28, .065, trim, 8);
      g.oval(0, y, -.31, .102, .142, .033, manyEyed ? shade(trim, .47 + strike * .85) : ink, 7);
      if (manyEyed) {
        g.oval(0, y, -.334, .043, .104, .022, ink, 6);
        for (const side of [-1, 1]) {
          g.triangle([0, y - .13, -.30], [side * .105, y - .19, -.25], [side * .22, y - .06, -.19], shade(trim, .76));
        }
      }
      if (details || manyEyed) for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        const bend = manyEyed ? .045 * Math.sin(phase + i) : 0;
        const point = [(.39 + bend) * Math.cos(angle), y + (.39 + bend) * Math.sin(angle), -.06 - strike * .10];
        const root = [point[0] * .56, y + (point[1] - y) * .56, 0];
        if (manyEyed) {
          const joint = [point[0] * .90, y + (point[1] - y) * .90, .05];
          g.tube(root, joint, .052, .039, body);
          g.tube(joint, point, .039, .025, shade(body, 1.16));
        } else g.tube(root, point, .044, .028, body);
        g.oval(...point, .13, .13, .117, trim);
        if (manyEyed) g.oval(point[0], point[1], point[2] - .059, .053, .057, .022, shade(trim, .48 + strike * 1.04), 6);
      }
      head = [0, y, manyEyed ? -.34 : -.27];
      break;
    }
    case 'mimic': {
      const lid = .55 + .10 * wave + .13 * strike;
      g.box(0, .21, 0, .75, .38, .49, body);
      g.box(0, lid, .10, .75, .14, .41, shade(body, 1.10));
      g.box(0, .34, -.164, .71, .19, .18, ink);
      for (let i = -3; i <= 3; i++) {
        g.tube([i * .084, lid - .064, -.102], [i * .081, lid - .17, -.15], .031, 0, bone, 4);
        g.tube([i * .084, .346, -.23], [i * .081, .425, -.20], .028, 0, bone, 4);
      }
      for (const side of [-1, 1]) g.tube([side * .277, .16, .071], [side * .52, .06, -.23 - strike * .19], .092, .035, trim);
      head = [0, .45, -.24];
      break;
    }
  }
  return { head, center: [0, head[1] * .67, 0], hand: head, tip: [head[0], head[1], head[2] - .16] };
}

export function humanoidDetails(g, visual, body, trim, phase, airborne) {
  const { model, variant, details } = visual;
  if (model === 'angel' || model === 'fiend' && variant === 'winged') {
    creatureWings(g, { root: [0, .85, .14], span: 1.03, rise: .78, length: .52, tint: body, trim, phase, airborne, feathered: model === 'angel' });
  }
  if (!details) return;
  if (model === 'construct') {
    g.box(0, .77, -.15, .37, .29, .13, shade(body, .82));
    g.box(0, 1.084, -.15, .25, .11, .13, shade(body, .79));
    g.box(0, 1.09, -.226, .16, .034, .03, trim);
    for (const side of [-1, 1]) g.box(side * .272, .86, 0, .20, .22, .238, shade(body, 1.06));
  }
  if (model === 'bandit' || model === 'pirate') {
    g.box(0, 1.053, -.15, .209, .050, .05, shade(trim, .66));
    if (model === 'pirate' || variant === 'captain') g.pillar(0, 1.21, -.012, .21, .134, .095, shade(trim, .72), 5, .84);
  }
  if (model === 'caster') g.pillar(0, 1.21, -.015, .184, .035, .28, shade(trim, .74), 7, .79);
  if (variant === 'ettin') g.oval(.229, 1.091, -.013, .259, .286, .239, shade(body, .93));
  if (variant === 'mummy') for (let i = 0; i < 4; i++) g.pillar(0, .64 + i * .069, 0, .216, .234, .039, shade(trim, .81 + .11 * i), 6, .76);
}
