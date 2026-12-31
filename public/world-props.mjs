import { placedPropRotation } from './light-sources.mjs';
import { objectDamageStage } from './object-interactions.mjs';
import { cameraMatrix, color, Mesh, project, shade } from './world-mesh.mjs';
import { propSize, propSupport, propType } from './prop-catalog.mjs';
import { tankardMesh } from './world-tankard.mjs';

const WOOD = [0.48, 0.32, 0.20];
const DARK_WOOD = [0.30, 0.23, 0.17];
const STONE = [0.49, 0.48, 0.42];
const MORTAR = [0.31, 0.33, 0.29];
const BRASS = [0.73, 0.55, 0.28];
const IRON = [0.31, 0.36, 0.37];
const CLOTH = [0.62, 0.27, 0.27];
const PAPER = [0.86, 0.73, 0.51];
const POOL = [0.25, 0.51, 0.59];
const TAU = Math.PI * 2;
const portableLamps = new Set(['lantern', 'bullseye-lantern', 'revealing-lantern', 'lamp']);

const objectInfo = {
  'wood-door': [1.68, .49], 'stone-door': [1.68, .49], 'secret-door': [1.68, .49], 'iron-gate': [1.66, .50],
  portal: [1.64, .50], stairs: [.95, .44], arch: [1.77, .53], pillar: [1.52, .35],
  statue: [1.41, .31], shrine: [1.21, .35], pine: [2.42, .70], oak: [2.09, .72],
  torch: [1.11, .22], banner: [1.47, .40], tent: [1.29, .84], 'market-stall': [1.48, .86],
  wardrobe: [1.45, .42], bookshelf: [1.42, .44], cage: [1.42, .45], ladder: [1.43, .31],
  'weapon-rack': [1.14, .75], 'signpost': [1.18, .32], noticeboard: [1.11, .38],
  chair: [.86, .27], throne: [1.15, .36], stool: [.35, .29], bench: [.43, .75],
  chest: [.60, .36], 'ornate-chest': [.64, .36], strongbox: [.25, .22],
  flame: [.52, .37], candle: [.32, .18], lantern: [.35, .20], 'bullseye-lantern': [.39, .23],
  'revealing-lantern': [.35, .20], lamp: [.24, .21], urn: [.44, .24], bed: [.62, .70],
  fountain: [.83, .46], lever: [.62, .22], 'magic-crystal': [.77, .27], boulder: [.61, .45],
  'rope-anchor': [.43, .37], 'rotary-dial': [.89, .47], 'pressure-plate': [.13, .40], trapdoor: [.14, .41], rug: [.07, .75], 'rune-trap': [.14, .44],
  mushrooms: [.24, .27], flowers: [.18, .30], books: [.17, .19], scroll: [.13, .22], feast: [.22, .22],
  bones: [.15, .32], mug: [.24, .17], bedroll: [.18, .38], sack: [.34, .22],
};

export function propAnchor(object, elevation = 0) {
  const [width, height] = propSize(object);
  const [top, radius] = object.type === 'chandelier' ? [object.environmentSpent ? .35 : 1.92, .52] : object.destroyed ? [.26, .46] : objectInfo[object.type] ?? [.70, .43];
  return { x: object.x + width / 2, z: object.y + height / 2, height: top + elevation, radius };
}

export function propElevation(object, objects) {
  return propType(propSupport(object, objects)?.type)?.surface ?? 0;
}

export function mechanismAngle(object) {
  const steps = object.mechanism?.steps ?? object.mechanismSteps;
  return steps ? (object.mechanism?.position ?? object.mechanismPosition) * Math.PI * 2 / steps : 0;
}

function forge(mesh, object, elevation, alpha, turn) {
  const anchor = propAnchor(object);
  const angle = placedPropRotation(object) * Math.PI / 2 + (turn ?? mechanismAngle(object));
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const tint = values => alpha === 1 ? values : [...values.slice(0, 3), (values[3] ?? 1) * alpha];
  const point = (x, y, z) => [anchor.x + cosine * x - sine * z, y + .06 + elevation, anchor.z + sine * x + cosine * z];
  const box = (x, y, z, w, h, d, value, rotation = 0) => mesh.box(...point(x, y, z), w, h, d, tint(value), angle + rotation);
  const pillar = (x, y, z, low, high, h, value, faces = 6, ratio = 1) => mesh.pillar(...point(x, y, z), low, high, h, tint(value), faces, angle, ratio);
  const line = (a, b, thickness, value, faces = 4) => mesh.beam(point(...a), point(...b), thickness, tint(value), faces);
  const face = (a, b, c, value) => mesh.triangle(point(...a), point(...b), point(...c), tint(value));
  const plane = (a, b, c, d, value) => mesh.quad(point(...a), point(...b), point(...c), point(...d), tint(value));
  const ring = (y, r, w, value = BRASS, sides = 18, ratio = 1) => mesh.ring(...point(0, y, 0), r, w, tint(value), sides, ratio);
  return { box, pillar, line, face, plane, ring, point };
}

function planks(g, width, depth, height, tint = WOOD, z = 0) {
  for (let index = 0; index < 4; index++) {
    g.box(0, height, z + (index - 1.5) * depth / 4, width, .075, depth / 4 - .011, shade(tint, .9 + index % 3 * .10));
  }
}

function table(g, width, depth, height, tint = WOOD) {
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      g.box(side * (width / 2 - .105), 0, end * (depth / 2 - .096), .11, height, .107, DARK_WOOD);
    }
    g.box(side * (.5 * width - .12), .15, 0, .067, .068, depth - .09, tint);
  }
  planks(g, width, depth, height, tint);
}

function chair(g, type) {
  const throne = type === 'throne';
  const width = type === 'bench' ? 1.64 : throne ? .59 : .45;
  const depth = type === 'bench' ? .46 : throne ? .55 : .44;
  const height = type === 'stool' ? .24 : throne ? .38 : .30;
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const back = end === 1 && type !== 'stool' && type !== 'bench';
      g.box(side * (width / 2 - .055), 0, end * (depth / 2 - .051), .073, back ? throne ? 1.02 : .80 : height, .070, DARK_WOOD);
    }
  }
  planks(g, width, depth, height, shade(WOOD, 1.18));
  if (type === 'chair' || throne) {
    g.box(0, .63, depth / 2 - .039, width, throne ? .32 : .12, .068, shade(WOOD, 1.18));
    if (!throne) for (const side of [-.12, 0, .12]) g.box(side, .37, .17, .045, .28, .05, WOOD);
  }
  if (throne) {
    g.box(0, .46, .015, .52, .073, .44, CLOTH);
    g.box(0, .57, .20, .43, .36, .049, CLOTH);
    for (const side of [-1, 1]) {
      g.box(side * .32, .20, 0, .082, .34, .085, DARK_WOOD);
      g.box(side * .32, .51, 0, .13, .073, .53, BRASS);
    }
  }
}

function chest(g, object, openness) {
  const strong = object.type === 'strongbox';
  const ornate = object.type === 'ornate-chest';
  const coffin = object.type === 'sarcophagus';
  const width = strong ? .39 : coffin ? .73 : .72;
  const depth = strong ? .32 : coffin ? 1.68 : .55;
  const height = strong ? .18 : coffin ? .38 : .33;
  const side = ornate || coffin ? STONE : strong ? IRON : shade(WOOD, 1.23);
  const rim = ornate || strong ? BRASS : coffin ? shade(STONE, 1.19) : IRON;
  g.box(0, 0, 0, width + .04, .065, depth + .03, rim);
  g.box(0, .05, 0, width, height - .09, depth, side);
  g.box(0, height - .04, 0, width, .04, depth, DARK_WOOD);
  for (const z of [-depth / 2, depth / 2]) g.box(0, height - .055, z, width + .015, .071, .032, rim);
  for (const x of [-width / 2, width / 2]) g.box(x, height - .055, 0, .035, .071, depth, rim);
  const angle = openness * 1.25;
  const lid = (x, y, z) => [
    x, height + y * Math.cos(angle) - z * Math.sin(angle),
    depth / 2 + z * Math.cos(angle) + y * Math.sin(angle),
  ];
  const panels = strong ? [.065, .065, .065] : [.045, .125, .05];
  for (let index = 0; index < panels.length; index++) {
    const front = -depth + index * depth / 3;
    const back = front + depth / 3;
    g.plane(lid(-width / 2, panels[index], front), lid(-width / 2, panels[index], back),
      lid(width / 2, panels[index], back), lid(width / 2, panels[index], front), shade(side, 1.06 + index % 2 * .19));
    for (const x of [-width * .31, width * .31]) {
      g.line(lid(x, panels[index] + .016, front), lid(x, panels[index] + .016, back), .027, rim, 4);
    }
  }
  for (const x of [-width / 2, width / 2]) {
    g.plane(lid(x, 0, -depth), lid(x, .065, -depth), lid(x, .065, 0), lid(x, 0, 0), rim);
  }
  g.plane(lid(-width / 2, 0, -depth), lid(width / 2, 0, -depth), lid(width / 2, panels[0], -depth), lid(-width / 2, panels[0], -depth), rim);
  g.box(0, height - .14, -depth / 2 - .014, .12, .11, .043, BRASS);
  g.box(0, height - .11, -depth / 2 - .04, .032, .050, .019, IRON);
  if (openness > .36 && ((object.items?.length ?? 0) || object.coins)) {
    g.pillar(-.13, height - .03, 0, .105, .10, .036, BRASS, 7);
    g.pillar(-.10, height, -.02, .061, .056, .07, shade(BRASS, 1.35), 7);
    if ((object.items?.length ?? 0) > 0) {
      g.pillar(.13, height, -.01, .055, .045, .15, [.48, .70, .54], 6);
      g.pillar(.13, height + .146, -.01, .039, .034, .05, PAPER, 6);
    }
  }
}

function barrel(g) {
  g.pillar(0, 0, 0, .24, .32, .19, shade(WOOD, 1.20), 12);
  g.pillar(0, .19, 0, .32, .32, .37, shade(WOOD, 1.10), 12);
  g.pillar(0, .56, 0, .32, .24, .13, shade(WOOD, 1.24), 12);
  for (const layer of [.10, .26, .49, .63]) g.pillar(0, layer, 0, layer < .17 || layer > .59 ? .292 : .332, layer < .17 || layer > .59 ? .292 : .332, .039, IRON, 12);
  g.pillar(0, .685, 0, .23, .23, .025, DARK_WOOD, 12);
}

function gate(g, object, openness) {
  const stone = /stone|secret/.test(object.type);
  const iron = /iron|cage/.test(object.type);
  const material = stone ? STONE : iron ? IRON : WOOD;
  const cage = object.type === 'cage';
  for (const side of [-1, 1]) g.box(side * .445, 0, 0, .130, 1.54, .20, stone ? MORTAR : DARK_WOOD);
  g.box(0, 1.51, 0, 1.02, .14, .23, stone ? shade(STONE, 1.20) : DARK_WOOD);
  if (iron && !cage) {
    for (let index = 0; index < 6; index++) {
      const x = (index - 2.5) * .136;
      g.box(x, .065 + openness, 0, .038, 1.37, .05, shade(IRON, 1.35));
    }
    g.box(0, .48 + openness, 0, .80, .065, .072, IRON);
    g.box(0, 1.25 + openness, 0, .81, .062, .071, IRON);
    return;
  }
  const theta = openness * 1.54;
  const panel = (x, y, z) => [-.405 + x * Math.cos(theta) - z * Math.sin(theta), y, x * Math.sin(theta) + z * Math.cos(theta)];
  for (let index = 0; index < (cage ? 7 : 5); index++) {
    const x = index / (cage ? 6 : 5) * .80;
    if (cage) {
      g.line(panel(x, .06, 0), panel(x, 1.47, 0), .025, IRON, 4);
    } else {
      const width = .148;
      g.plane(panel(x, .065, -.037), panel(x + width, .065, -.037), panel(x + width, 1.43, -.037), panel(x, 1.43, -.037), shade(material, .91 + index % 2 * .17));
      g.plane(panel(x + width, .065, .038), panel(x, .065, .038), panel(x, 1.43, .038), panel(x + width, 1.43, .038), shade(material, .96 + index % 2 * .12));
    }
  }
  for (const elevation of [.30, 1.05]) g.line(panel(.012, elevation, .015), panel(.78, elevation, .015), .049, stone ? MORTAR : IRON, 4);
  g.line(panel(.70, .67, -.084), panel(.70, .67, .082), .04, object.locked ? IRON : BRASS, 5);
  if (cage) for (const side of [-1, 1]) {
    for (const z of [.20, .40]) g.box(side * .41, 0, z, .043, 1.49, .043, IRON);
    g.box(side * .41, .39, .23, .05, .05, .49, IRON);
  }
}

function doorway(g, portal) {
  const stone = portal ? [.37, .34, .48] : STONE;
  for (const side of [-1, 1]) {
    g.box(.43 * side, 0, 0, .22, .18, .40, shade(stone, .80));
    for (let row = 0; row < 4; row++) g.box(.43 * side, .15 + row * .24, 0, .216 - .025 * (row % 2), .22, .27, shade(stone, .91 + row % 2 * .17));
  }
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 8 + .055;
    const end = angle + .26;
    const arc = (theta, r, z) => [Math.cos(theta) * r, 1.075 + Math.sin(theta) * r, z];
    g.plane(arc(angle, .56, -.14), arc(end, .56, -.14), arc(end, .35, -.14), arc(angle, .35, -.14), shade(stone, 1.15));
    g.plane(arc(angle, .56, .14), arc(angle, .35, .14), arc(end, .35, .14), arc(end, .56, .14), stone);
    g.plane(arc(angle, .56, -.14), arc(angle, .56, .14), arc(end, .56, .14), arc(end, .56, -.14), shade(stone, .91));
  }
  if (portal) {
    g.plane([-.32, .145, 0], [.32, .145, 0], [.30, 1.23, 0], [-.30, 1.23, 0], [.40, .41, .80, .43]);
    g.line([0, .30, -.027], [.12, .77, -.027], .021, [.59, .79, .96, .8]);
    g.line([.12, .77, -.027], [-.09, 1.14, -.027], .021, [.59, .79, .96, .8]);
  }
}

function lightBase(g, id, hooded) {
  if (id === 'torch') {
    g.pillar(0, 0, 0, .15, .08, .12, STONE, 6);
    g.line([0, .08, 0], [.08, .84, .03], .052, WOOD, 6);
    g.pillar(.08, .73, .03, .09, .14, .16, IRON, 6);
  } else if (id === 'brazier') {
    g.pillar(0, 0, 0, .26, .10, .16, IRON, 6);
    g.pillar(0, .15, 0, .07, .07, .30, IRON, 6);
    g.pillar(0, .43, 0, .09, .30, .17, shade(IRON, 1.30), 10);
    g.pillar(0, .57, 0, .29, .29, .049, BRASS, 10);
  } else if (id === 'campfire') {
    for (let index = 0; index < 9; index++) {
      const angle = index * TAU / 9;
      g.pillar(Math.cos(angle) * .33, 0, Math.sin(angle) * .33, .127, .091, .10, shade(STONE, .8 + index % 3 * .13), 5);
    }
    g.line([-.20, .07, -.17], [.20, .07, .17], .064, DARK_WOOD);
    g.line([.21, .09, -.13], [-.20, .10, .14], .059, WOOD);
  } else if (id === 'lamp') {
    g.pillar(0, 0, 0, .15, .185, .07, BRASS, 10);
    g.pillar(0, .07, 0, .185, .10, .06, shade(BRASS, 1.15), 10);
    g.line([0, .12, 0], [0, .175, -.08], .025, DARK_WOOD, 6);
  } else if (portableLamps.has(id)) {
    g.pillar(0, 0, 0, .14, .13, .055, DARK_WOOD, 6);
    const metal = id === 'revealing-lantern' ? [.74, .75, .68] : BRASS;
    for (const x of [-.077, .077]) for (const z of [-.07, .07]) g.box(x, .04, z, .024, .23, .024, metal);
    g.pillar(0, .25, 0, .14, .045, .091, IRON, 6);
    g.line([-.05, .35, 0], [.05, .35, 0], .018, metal);
    if (hooded || id === 'bullseye-lantern') g.box(0, .06, 0, .145, .20, .14, shade(metal, .72));
    if (id === 'bullseye-lantern') {
      g.line([0, .17, -.07], [0, .17, -.16], .08, metal, 10);
      g.line([0, .17, -.16], [0, .17, -.17], .057, [0.67, .77, .72], 10);
    }
  } else {
    g.pillar(0, 0, 0, .13, .053, .06, BRASS, 8);
    for (const x of [-.13, 0, .13]) {
      if (x) g.line([0, .09, 0], [x, .14, 0], .016, BRASS, 4);
      g.pillar(x, .13, 0, .035, .031, x ? .105 : .167, PAPER, 6);
    }
  }
}

function timberStructure(g, id) {
  if (id === 'fence' || id === 'barricade') {
    const barricade = id === 'barricade';
    for (const x of [-.38, 0, .38]) {
      g.line([x, .02, .02], [x, barricade ? .88 : .64, barricade ? -.29 : .02], .054, DARK_WOOD);
    }
    for (const height of [.23, .48]) g.line([-.48, height, -.037], [.48, height, -.037], .053, shade(WOOD, 1.22));
    if (barricade) g.line([-.43, .10, -.045], [.42, .65, -.18], .058, WOOD);
  } else if (id === 'ladder') {
    for (const x of [-.25, .25]) g.line([x, 0, .25], [x, 1.38, -.23], .043, WOOD);
    for (let y = .19; y < 1.35; y += .21) g.line([-.26, y, .25 - y * .35], [.26, y, .25 - y * .35], .040, shade(WOOD, 1.26));
  } else if (id === 'bridge') {
    for (let y = 0; y < 10; y++) g.box(0, .045 + Math.sin(y / 9 * Math.PI) * .07, (y - 4.5) * .2, .94, .080, .187, shade(WOOD, 1.08 + y % 3 * .11));
    for (const x of [-.44, .44]) {
      for (const z of [-.88, .0, .88]) g.box(x, .09, z, .079, .40, .078, DARK_WOOD);
      g.line([x, .43, -.90], [x, .43, .90], .046, WOOD);
    }
  } else if (id === 'trapdoor') {
    planks(g, .82, .82, .006, shade(WOOD, .90));
    g.line([-.34, .095, -.33], [.35, .095, -.33], .037, IRON);
    g.line([-.06, .10, .26], [.09, .10, .26], .023, BRASS);
  } else {
    for (let index = 0; index < 6; index++) g.box(0, 0, .41 - index * .145, .81, .145 + index * .13, .151, shade(STONE, 1.02 + index % 2 * .16));
  }
}

function natural(g, id) {
  if (id === 'pine') {
    g.pillar(0, 0, 0, .14, .09, .79, DARK_WOOD, 5);
    g.pillar(0, .57, 0, .70, 0, .91, [.28, .47, .36], 6);
    g.pillar(0, 1.03, 0, .56, 0, .83, [.31, .53, .39], 6);
    g.pillar(0, 1.49, 0, .42, 0, .88, [.35, .57, .41], 6);
  } else if (id === 'oak') {
    g.pillar(0, 0, 0, .18, .10, 1.43, shade(DARK_WOOD, 1.28), 6);
    for (let index = 0; index < 5; index++) {
      const angle = index * TAU / 5;
      const x = Math.cos(angle) * .36;
      const z = Math.sin(angle) * .37;
      g.line([0, .75, 0], [x, 1.29, z], .069, WOOD, 5);
      g.pillar(x, 1.17 + index % 2 * .13, z, .44, .30, .50, shade([.39, .54, .30], .91 + index % 3 * .13), 7, .86);
    }
    g.pillar(0, 1.46, 0, .58, .20, .68, [.42, .57, .32], 7);
  } else if (id === 'boulder') {
    g.pillar(0, 0, 0, .39, .45, .26, MORTAR, 7);
    g.pillar(0, .26, 0, .45, .24, .31, STONE, 7);
    g.pillar(-.29, .01, -.18, .16, .088, .20, shade(STONE, .86), 5);
  } else if (id === 'log') {
    g.line([-.39, .19, 0], [.39, .19, 0], .185, shade(WOOD, 1.02), 7);
    g.line([-.418, .19, 0], [-.394, .19, 0], .143, PAPER, 7);
    g.line([.391, .19, 0], [.419, .19, 0], .146, shade(WOOD, 1.45), 7);
    g.line([.09, .23, .02], [.26, .37, .19], .071, WOOD);
  } else if (id === 'bush') {
    for (const [x, z, size] of [[0, 0, .28], [.24, .06, .23], [-.24, -.04, .22], [.06, -.24, .21]]) {
      g.pillar(x, 0, z, size, size * .64, size * 1.35, [.36 + size * .21, .54, .28], 6);
      g.pillar(x, size * 1.3, z, .037, .025, .046, [.69, .35, .24], 5);
    }
  } else {
    for (let index = 0; index < 7; index++) {
      const angle = index * 2.399;
      const radius = index ? .12 + index * .026 : 0;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const height = .065 + (index % 4) * .026;
      g.line([x, 0, z], [x + .02, height, z], .018, [.39, .49, .24], 3);
      g.pillar(x + .02, height, z, .041, .056, .04, id === 'mushrooms' ? [.77, .38 + index % 3 * .03, .34] : index % 3 ? [.72, .51, .72] : [.87, .72, .37], 5);
    }
  }
}

function sign(g, id) {
  const board = id === 'noticeboard';
  const banner = id === 'banner';
  if (banner) {
    g.line([-.42, 1.36, 0], [.42, 1.36, 0], .030, BRASS, 5);
    g.plane([-.28, 1.34, -.014], [.28, 1.34, -.014], [.25, .50, -.020], [-.25, .50, -.020], [.48, .28, .48]);
    g.face([-.25, .50, -.022], [.25, .50, -.022], [0, .35, -.029], [.48, .28, .48]);
    g.plane([0, 1.16, -.027], [.13, .92, -.028], [0, .69, -.029], [-.13, .92, -.028], BRASS);
    g.box(0, 0, .05, .09, 1.42, .10, DARK_WOOD);
    return;
  }
  for (const x of board ? [-.28, .28] : [0]) g.box(x, 0, .025, .10, 1.16, .13, WOOD);
  g.box(0, .68, -.075, board ? .76 : .58, board ? .44 : .24, .12, shade(WOOD, 1.23), board ? 0 : .06);
  if (board) {
    for (const x of [-.19, .036, .23]) g.box(x, .77, -.146, .16, .225, .018, PAPER, x * .52);
  } else {
    g.face([.27, .68, -.14], [.44, .79, -.14], [.28, .92, -.14], shade(WOOD, 1.28));
    g.line([-.18, .80, -.15], [.19, .80, -.15], .014, DARK_WOOD, 3);
  }
}

function camp(g, id) {
  if (id === 'tent' || id === 'market-stall') {
    const tent = id === 'tent';
    for (const x of [-.78, .78]) for (const z of [-.64, .64]) {
      if (!tent) g.line([x, 0, z], [x, 1.34, z], .054, DARK_WOOD, 4);
    }
    const foot = tent ? .06 : .96;
    const top = tent ? 1.24 : 1.43;
    for (const side of [-1, 1]) {
      for (let stripe = 0; stripe < 8; stripe++) {
        const x = (stripe - 4) * .205;
        g.plane([x + .002, top, 0], [x + .20, top, 0], [x + .199, foot, side * .78], [x, foot, side * .78],
          tent ? shade(PAPER, .75 + stripe % 2 * .12) : stripe % 2 ? [.64, .30, .25] : PAPER);
      }
    }
    if (tent) {
      g.face([-.83, .04, .78], [-.83, top, 0], [-.83, .04, -.78], DARK_WOOD);
      g.box(0, .005, 0, 1.43, .042, 1.43, [.48, .38, .28]);
    } else {
      table(g, 1.56, .62, .55, WOOD);
    }
  } else if (id === 'cart') {
    g.box(0, .31, 0, 1.35, .14, .66, WOOD);
    for (const sign of [-1, 1]) {
      g.box(0, .47, sign * .33, 1.28, .19, .069, WOOD);
      g.line([-.43, .36, sign * .29], [-1.01, .41, sign * .33], .036, DARK_WOOD);
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8;
        const b = (i + 1) * TAU / 8;
        const at = angle => [.22 + Math.cos(angle) * .30, .31 + Math.sin(angle) * .30, sign * .41];
        g.line(at(a), at(b), .041, IRON);
        g.line([.22, .31, sign * .41], at(a), .022, WOOD);
      }
    }
  } else {
    const fountain = id === 'fountain';
    g.pillar(0, 0, 0, .46, .46, .11, MORTAR, 9);
    g.pillar(0, .11, 0, .43, .39, .27, STONE, 10);
    g.ring(.408, .41, .076, shade(STONE, 1.23), 18);
    g.pillar(0, .325, 0, .31, .31, .036, POOL, 10);
    if (fountain) {
      g.pillar(0, .36, 0, .10, .08, .36, shade(STONE, 1.17), 7);
      g.pillar(0, .69, 0, .19, .16, .08, shade(STONE, 1.11), 8);
      for (const side of [-1, 1]) g.line([side * .04, .74, 0], [side * .28, .38, .09], .014, [.53, .81, .84, .7], 3);
    } else {
      for (const x of [-.39, .39]) g.box(x, 0, .03, .079, .93, .079, DARK_WOOD);
      g.box(0, .88, .03, .86, .12, .31, WOOD);
      g.line([0, .89, .02], [0, .44, .02], .013, PAPER);
      g.pillar(0, .40, 0, .08, .10, .13, WOOD, 6);
    }
  }
}

function dungeon(g, id, object) {
  if (id === 'pillar') {
    g.box(0, 0, 0, .64, .15, .62, shade(STONE, .78));
    g.pillar(0, .15, 0, .25, .21, 1.17, STONE, 8);
    g.box(0, 1.31, 0, .61, .15, .58, shade(STONE, 1.29));
  } else if (id === 'altar' || id === 'shrine') {
    g.box(0, 0, 0, .72, .16, .65, MORTAR);
    g.box(0, .16, 0, .60, .35, .49, STONE);
    g.box(0, .50, 0, .82, .13, .66, shade(STONE, 1.23));
    g.box(0, .38, -.257, .23, .17, .034, [.57, .42, .57]);
    if (id === 'shrine') g.pillar(0, .62, 0, .16, .09, .47, BRASS, 5);
  } else if (id === 'statue' || id === 'gravestone') {
    g.box(0, 0, 0, .64, .15, .56, MORTAR);
    if (id === 'gravestone') {
      g.box(0, .15, 0, .45, .55, .20, STONE);
      g.pillar(0, .69, 0, .234, .13, .12, shade(STONE, 1.12), 5, .42);
      g.box(0, .37, -.104, .20, .16, .018, shade(STONE, .81));
    } else {
      for (const x of [-.13, .13]) g.box(x, .15, 0, .14, .42, .16, STONE);
      g.pillar(0, .51, 0, .14, .25, .43, shade(STONE, 1.08), 6, .72);
      for (const side of [-1, 1]) g.line([side * .23, .87, 0], [side * .27, .62, -.13], .08, STONE);
      g.pillar(0, .93, 0, .13, .08, .25, shade(STONE, 1.17), 6);
      g.line([.29, .66, -.14], [.48, 1.12, -.19], .045, shade(STONE, 1.22), 4);
    }
  } else if (id === 'lever') {
    g.box(0, 0, 0, .38, .094, .32, STONE);
    g.pillar(0, .075, 0, .12, .10, .2, IRON, 7);
    const angle = object.on ? .23 : -.26;
    g.line([0, .21, 0], [.09, .53, angle], .041, IRON, 5);
    g.pillar(.09, .50, angle, .062, .059, .088, BRASS, 6);
  } else {
    g.box(0, 0, 0, .78, .067, .74, shade(STONE, .88));
    const arm = object.armed ? 1 : .27;
    if (id === 'rune-trap') {
      g.ring(.077, .34, .025, [.89, .40 * arm, .25 * arm]);
      for (const side of [-1, 1]) g.line([side * .24, .08, -.125], [-side * .19, .08, .15], .014, [.74 * arm, .38 * arm, .23]);
    } else if (id === 'spike-trap') {
      for (const x of [-.23, 0, .23]) for (const z of [-.2, .0, .2]) g.pillar(x, .07, z, .057, 0, .15 * arm, IRON, 4);
    } else if (id === 'bear-trap') {
      for (let i = 0; i < 8; i++) {
        const angle = i * TAU / 8;
        g.pillar(Math.cos(angle) * .25, .055, Math.sin(angle) * .23, .051, 0, .13 * arm, shade(IRON, 1.32), 4);
      }
    } else {
      g.box(0, .062, 0, .59, .042, .53, shade(STONE, 1.22));
      g.ring(.106, .20, .026, IRON, 8);
    }
  }
}

function decor(g, id, spent) {
  if (id === 'rug' || id === 'bedroll') {
    const rug = id === 'rug';
    const width = rug ? 1.72 : .48;
    const depth = rug ? .75 : .82;
    g.box(0, .002, 0, width, rug ? .014 : .058, depth, rug ? CLOTH : [.52, .39, .34]);
    for (const side of [-1, 1]) g.box(0, .023, side * depth * .39, width * .92, .007, .035, BRASS);
    if (rug) {
      for (const x of [-.50, 0, .50]) g.box(x, .023, 0, .20, .009, .20, [.77, .44, .38], Math.PI / 4);
    } else {
      g.line([-.21, .075, -.36], [.21, .075, -.36], .088, PAPER);
    }
  } else if (id === 'books' || id === 'scroll') {
    if (id === 'scroll') {
      g.box(0, 0, 0, .30, .019, .21, PAPER, .13);
      g.line([-.16, .04, -.10], [-.17, .04, .13], .041, PAPER);
      g.line([.15, .04, -.13], [.17, .04, .11], .034, shade(PAPER, .87));
      g.line([-.06, .024, -.045], [.035, .024, -.05], .010, DARK_WOOD);
    } else for (let index = 0; index < 3; index++) {
      const tints = [[.51, .33, .25], [.49, .42, .65], [.34, .48, .37]];
      g.box(0, index * .055, 0, .34, .050, .22, tints[index], index * .19);
      g.box(0, .012 + index * .055, -.098, .29, .028, .033, PAPER, index * .19);
    }
  } else if (id === 'feast') {
    g.pillar(0, 0, 0, .24, .27, .04, shade(BRASS, 1.15), 10);
    for (let index = 0; !spent && index < 7; index++) {
      const angle = index * TAU / 7;
      g.pillar(Math.cos(angle) * .13, .035, Math.sin(angle) * .13, .062, .052, .07, index % 2 ? [.67, .41, .26] : [.67, .49, .22], 5);
    }
  } else if (id === 'bones') {
    for (let index = 0; index < 5; index++) {
      const x = (index % 3 - 1) * .16;
      const z = (index % 2 - .5) * .28;
      g.line([x, .03, z], [x + .16, .055, z + (index % 2 ? .09 : -.13)], .022, PAPER, 5);
    }
    g.pillar(-.16, .02, .14, .068, .061, .085, PAPER, 7);
  } else if (id === 'anvil') {
    g.pillar(0, 0, 0, .29, .23, .29, DARK_WOOD, 6);
    g.box(0, .28, 0, .22, .27, .23, IRON);
    g.box(0, .51, 0, .57, .087, .27, shade(IRON, 1.30));
    g.face([.26, .56, -.13], [.50, .56, 0], [.26, .56, .13], shade(IRON, 1.44));
  } else {
    const sack = id === 'sack';
    g.pillar(0, .0, 0, .13, .21, .14, sack ? PAPER : [.65, .40, .27], 7);
    g.pillar(0, .14, 0, .21, .095, .24, sack ? shade(PAPER, .83) : [.71, .44, .29], 7);
    g.pillar(0, .372, 0, .098, .12, .045, sack ? DARK_WOOD : BRASS, 7);
  }
}

function chandelier(g, spent) {
  const base = spent ? .10 : 1.19;
  g.pillar(0, base - .06, 0, .11, .11, .14, BRASS, 8);
  if (!spent) {
    g.line([0, base, 0], [0, 1.84, 0], .037, IRON);
    g.box(0, 1.84, 0, .12, .056, .12, BRASS);
  }
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const x = Math.cos(angle) * .43, z = Math.sin(angle) * .43;
    const y = base + (spent ? .015 * (i % 3) : .086);
    g.line([x * .20, base, z * .20], [x, y, z], .051, BRASS);
    g.pillar(x, y - .036, z, .075, .075, .045, IRON, 8);
    g.pillar(x, y, z, .035, .035, spent ? .06 : .17, PAPER, 7);
    if (!spent) g.pillar(x, y + .17, z, .021, 0, .062, [.99, .63, .24], 5);
  }
}

export function drawEnvironmentalImpact(mesh, frame, elevation, reducedMotion) {
  const { event, elapsed, impactAt } = frame;
  const { x, y } = event.to;
  if (event.fixture === 'blast') {
    if (elapsed < impactAt) {
      if (!reducedMotion) mesh.pillar(x + .5, elevation + .16, y + .5, .22, .07, .28, [1, .53, .17, .76], 8);
      return;
    }
    const t = reducedMotion ? .45 : Math.min(1, (elapsed - impactAt) / 550);
    if (t === 1) return;
    const flash = 1 - t;
    mesh.ring(x + .5, elevation + .08, y + .5, .29 + 1.5 * t, .10, [1, .45, .14, flash * .76], 32);
    if (!reducedMotion) {
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        const reach = .16 + t * (.9 + (i % 4) * .17);
        const yLift = .21 + Math.sin(t * Math.PI) * (.2 + (i % 3) * .53);
        mesh.box(x + .5 + Math.cos(angle) * reach, elevation + yLift, y + .5 + Math.sin(angle) * reach,
          .32 * flash + .08, .24 * flash + .05, .28 * flash + .06,
          i % 2 ? [1, .41, .09, flash] : [.48, .34, .25, flash * .72], angle + t * 2);
      }
    }
    return;
  }
  if (elapsed < impactAt && !reducedMotion) {
    const fall = (elapsed / impactAt) ** 2;
    if (event.fixture === 'chandelier') {
      propMesh(mesh, { x, y, type: 'chandelier', environmentSpent: true }, { elevation: elevation + 1.38 * (1 - fall) });
    } else {
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.4;
        mesh.box(x + .5 + Math.cos(angle) * .28, elevation + .08 + (1.1 + i * .07) * (1 - fall),
          y + .5 + Math.sin(angle) * .28, .13, .12, .15, [.49, .40, .28], angle + fall);
      }
    }
    return;
  }
  const impact = reducedMotion ? .5 : Math.min(1, (elapsed - impactAt) / 575);
  if (impact < 0 || impact === 1) return;
  mesh.ring(x + .5, elevation + .075, y + .5, .18 + .91 * impact, .036,
    [.96, .74, .44, .67 * (1 - impact)], 24);
  if (reducedMotion) return;
  for (let i = 0; i < 11; i++) {
    const angle = i * Math.PI * 2 / 11;
    const scatter = .15 + impact * (.52 + (i % 4) * .12);
    const height = .085 + Math.sin(impact * Math.PI) * (.17 + i % 3 * .14);
    mesh.box(x + .5 + Math.sin(angle) * scatter, elevation + height, y + .5 + Math.cos(angle) * scatter,
      .09, .08, .105, [.81, .64, .43, 1 - impact], angle);
  }
}

export function propMesh(mesh, object, { openness = object.open ? 1 : 0, elevation = 0, alpha = object.hidden ? .46 : 1, turn } = {}) {
  const { type } = object;
  const g = forge(mesh, object, elevation, alpha, turn);
  const damage = objectDamageStage(object);
  const color = propType(type)?.color ?? '#9b8b76';
  const material = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16) / 255);
  if (damage === 'destroyed') {
    const [w, d] = propType(type)?.size ?? [1, 1];
    for (let i = 0; i < w * d * 7; i++) {
      const x = (Math.sin(i * 12.7 + 1.2) * .37) * w;
      const z = (Math.cos(i * 7.9 + .3) * .36) * d;
      g.box(x, .029 + i % 3 * .024, z, .24 + i % 3 * .073, .055 + i % 3 * .057, .12 + i % 2 * .075,
        shade(material, .58 + i % 4 * .13), i * .78);
    }
    if (propType(type)?.interaction === 'loot' && (object.items?.length || object.coins)) {
      g.box(.09, .14, -.11, .18, .083, .13, BRASS, -.3);
    }
    return;
  }
  if (type === 'rope-anchor') {
    g.box(0, -.012, 0, .40, .065, .30, DARK_WOOD);
    g.pillar(0, .01, 0, .10, .075, .30, WOOD, 8);
    g.ring(.27, .12, .061, BRASS, 12);
    g.ring(.055, .25, .063, [.62, .48, .28], 14, .72);
    g.ring(.088, .23, .052, [.74, .59, .32], 14, .72);
  } else if (type === 'rotary-dial') {
    g.pillar(0, -.02, 0, .37, .32, .18, IRON, 12);
    g.pillar(0, .16, 0, .30, .39, .38, DARK_WOOD, 12);
    g.ring(.55, .31, .037, BRASS, 24);
    for (let i = 0; i < 8; i++) {
      const theta = Math.PI * i / 4;
      g.box(Math.sin(theta) * .25, .56, Math.cos(theta) * .25, .040, .031, .088, BRASS, theta);
    }
    g.box(0, .58, .10, .080, .093, .35, [.83, .57, .21]);
    g.pillar(0, .57, 0, .095, .087, .14, IRON, 8);
  } else if (type === 'chandelier') chandelier(g, object.environmentSpent);
  else if (type === 'mug') tankardMesh(g, !object.spent);
  else if (['chair', 'stool', 'bench', 'throne'].includes(type)) chair(g, type);
  else if (['table', 'desk', 'workbench', 'banquet-table', 'bar-counter'].includes(type)) {
    const wide = type === 'banquet-table' || type === 'bar-counter';
    table(g, wide ? 1.79 : .77, type === 'desk' || type === 'bar-counter' ? .56 : .70, type === 'bar-counter' ? .64 : .50, WOOD);
    if (type === 'desk') g.box(0, .34, -.04, .59, .16, .46, shade(WOOD, .92));
    if (type === 'workbench') {
      g.line([-.30, .65, -.13], [-.18, .65, .14], .033, BRASS);
      g.box(.24, .57, .10, .14, .15, .12, IRON);
    }
  } else if (type === 'round-table') {
    g.pillar(0, 0, 0, .23, .10, .11, DARK_WOOD, 6);
    g.pillar(0, .06, 0, .096, .096, .43, WOOD, 6);
    g.pillar(0, .49, 0, .42, .42, .085, shade(WOOD, 1.26), 12);
  } else if (type === 'bed') {
    g.box(0, .07, 0, .78, .24, 1.63, WOOD);
    g.box(0, .32, 0, .70, .12, 1.47, PAPER);
    g.box(0, .43, -.14, .72, .051, 1.15, [.46, .31, .48]);
    g.box(0, .42, .574, .48, .09, .29, shade(PAPER, 1.075));
    g.box(0, .16, .84, .82, .51, .112, WOOD);
  } else if (['wardrobe', 'bookshelf', 'weapon-rack'].includes(type)) {
    const wide = type === 'weapon-rack';
    const width = wide ? 1.62 : .74;
    const height = wide ? 1.04 : 1.43;
    g.box(0, 0, .14, width, height, .115, DARK_WOOD);
    for (const side of [-1, 1]) g.box(side * (width / 2 - .042), 0, 0, .088, height, .41, WOOD);
    for (let shelf = .12; shelf < height + .12; shelf += .40) g.box(0, shelf, 0, width, .051, .44, WOOD);
    if (type === 'bookshelf') {
      for (const level of [.18, .58, .98]) for (let index = 0; index < 5; index++) {
        const tints = [CLOTH, PAPER, [.32, .50, .44], [.50, .35, .57]];
        g.box((index - 2) * .112, level, -.084, .088, .21 + index % 2 * .078, .21, tints[(index + Math.round(level * 5)) % 4]);
      }
    } else if (wide) {
      for (const x of [-.50, -.13, .25, .59]) {
        g.line([x, .13, -.13], [x + .08, .94, -.12], .023, shade(IRON, 1.60), 4);
        g.line([x - .10, .31, -.13], [x + .13, .31, -.13], .025, BRASS, 4);
      }
    } else if (openness < .70) {
      for (const side of [-1, 1]) {
        g.box(.153 * side, .17, -.21 + openness * .2, .29, 1.19, .077, shade(WOOD, 1.18), side * openness * 1.05);
        g.box(.06 * side, .68, -.258, .055, .055, .029, BRASS);
      }
    }
  } else if (['chest', 'ornate-chest', 'sarcophagus', 'strongbox', 'crate'].includes(type)) {
    if (type === 'crate') {
      g.box(0, 0, 0, .64, .43, .59, WOOD);
      for (const x of [-.27, .27]) g.box(x, .019, -.30, .10, .43, .059, shade(WOOD, 1.31));
      g.line([-.28, .07, -.325], [.29, .38, -.325], .043, shade(WOOD, 1.21));
      if (openness < .8) g.box(0, .42 + openness * .14, openness * .29, .65, .066, .61, shade(WOOD, 1.16));
    } else chest(g, object, openness);
  } else if (type === 'barrel') {
    barrel(g);
    if (openness > .45) g.line([-.16, .72, .12], [.14, .80, .21], .065, DARK_WOOD, 6);
  } else if (['wood-door', 'iron-gate', 'stone-door', 'secret-door', 'cage'].includes(type)) gate(g, object, openness);
  else if (type === 'arch' || type === 'portal') doorway(g, type === 'portal');
  else if (['fence', 'barricade', 'stairs', 'ladder', 'bridge', 'trapdoor'].includes(type)) timberStructure(g, type);
  else if (portableLamps.has(type) || ['torch', 'brazier', 'campfire', 'candle'].includes(type)) lightBase(g, type, object.light?.hooded ?? object.hooded);
  else if (type === 'magic-crystal') {
    g.pillar(0, 0, 0, .24, .21, .16, MORTAR, 6);
    g.pillar(0, .14, 0, .11, .15, .35, shade([.37, .41, .68], object.lit ? 1.32 : .62), 5);
    g.pillar(0, .48, 0, .15, 0, .28, shade([.62, .68, .91], object.lit ? 1.05 : .66), 5);
  }
  else if (['pine', 'oak', 'boulder', 'log', 'bush', 'flowers', 'mushrooms'].includes(type)) natural(g, type);
  else if (type === 'magical-mirror') {
    g.box(0,0,.07,.76,.12,.35,DARK_WOOD);
    g.box(0,.12,.08,.68,1.43,.15,BRASS);
    g.box(0,.20,-.005,.54,1.27,.035,[.51,.68,.79]);
    g.box(0,.26,-.028,.43,1.15,.018,[.23,.38,.52]);
    g.box(0,.29,-.046,.37,1.09,.014,[.29,.48,.62]);
    g.line([-.17,1.34,-.06],[.16,1.02,-.06],.023,[.76,.90,.98]);
    g.line([-.16,1.18,-.064],[.03,1,-.064],.012,[.55,.76,.86]);
    for (const x of [-.32,.32]) {
      g.pillar(x,.15,.055,.062,.043,1.18,shade(BRASS,.85),6);
      g.pillar(x,1.32,.055,.096,.045,.10,shade(BRASS,1.22),6);
    }
  }
  else if (['signpost', 'noticeboard', 'banner'].includes(type)) sign(g, type);
  else if (['tent', 'cart', 'well', 'market-stall', 'fountain'].includes(type)) camp(g, type);
  else if (['pillar', 'statue', 'shrine', 'altar', 'gravestone', 'lever', 'pressure-plate', 'spike-trap', 'bear-trap', 'rune-trap'].includes(type)) dungeon(g, type, object);
  else decor(g, type, object.spent);
  if (type !== 'rotary-dial' && (object.mechanism || object.mechanismSteps)) {
    g.ring(.045, .43, .035, BRASS, 18);
    g.box(0, .08, .42, .145, .068, .18, BRASS);
  }
  if (damage !== 'intact') {
    const broken = damage === 'badly-damaged';
    const [w, d] = propType(type)?.size ?? [1, 1];
    const fragments = broken ? 6 : 3;
    for (let i = 0; i < fragments; i++) {
      const angle = .9 + i * 2.36;
      g.box(Math.cos(angle) * w * .44, .025, Math.sin(angle) * d * .44, .13, .068, .105,
        shade(material, .57 + i % 2 * .27), angle);
    }
    const top = propAnchor(object).height;
    const [a, b, c] = [[-.38, .44, .38], [-.26, .53, .40], [-.35, .65, .35]]
      .map(([x, y, z]) => [x * w, y * top, z * d]);
    g.line(a, b, .028, shade(material, .36));
    g.line(b, c, .025, shade(material, .36));
    if (broken) g.line(b, [-.15 * w, .36 * top, .42 * d], .025, shade(material, .36));
  }
}

export function propGlow(mesh, object, now, elevation, reducedMotion) {
  if (!object.lit && object.type !== 'portal' && (object.type !== 'fountain' || object.spent)) return false;
  const g = forge(mesh, object, elevation, object.hidden ? .42 : 1);
  const time = reducedMotion ? 0 : now / 1000 + object.x * .41 + object.y * .65;
  if (object.type === 'portal') {
    for (let index = 0; index < 5; index++) {
      const height = .18 + ((time * .32 + index / 5) % 1) * 1.05;
      const x = Math.sin(index * 2.1 + time) * .24;
      g.pillar(x, height, -.006, .035, .01, .095, [.79, .83, 1, .58], 4);
    }
    return !reducedMotion;
  }
  if (object.type === 'fountain') {
    g.ring(.37, .19 + ((time * .28) % .13), .018, [.66, .87, .89, .65], 18);
    return !reducedMotion;
  }
  if (object.type === 'magic-crystal') {
    const tint = [.47, .60, .94, .20];
    g.ring(.021, .52, .035, tint, 18);
    // A pale halo betrays an active runelight even in daylight.
    g.pillar(0, .33, 0, .17, .13, .24, [.55, .67, .99, .20], 5);
    return false;
  }
  const positions = {
    torch: [[.08, .83, .03, .15]], brazier: [[0, .60, 0, .28]], campfire: [[0, .12, 0, .37]],
    candle: [[-.13, .225, 0, .082], [0, .285, 0, .10], [.13, .225, 0, .083]],
    lantern: [[0, .10, 0, .134]],
    'bullseye-lantern': [[0, .15, -.18, .092]], 'revealing-lantern': [[0, .10, 0, .134]], lamp: [[0, .14, -.08, .087]],
  };
  for (const [x, y, z, size] of positions[object.type] ?? []) {
    const flicker = .86 + Math.sin(time * 8.8) * .15 + Math.sin(time * 4.9) * .09;
    g.pillar(x, y, z, size * .38, 0, size * 1.43 * flicker, [1, .27, .053, .88], 6);
    g.pillar(x + size * .09, y + .03, z, size * .28, 0, size * 1.18 * flicker, [1, .66, .16, .91], 5);
    g.pillar(x, y + .025, z, size * .17, 0, size * .77, [1, .91, .56, .98], 5);
    if (size > .20 && !reducedMotion) for (let index = 0; index < 5; index++) {
      const progress = (time * .64 + (index + 1) * .183) % 1;
      g.pillar(x + Math.sin(progress * 5 + index) * .16, y + size * .73 + progress * .51, z + Math.cos(index) * progress * .13,
        .022, .006, .036, [1, .60, .23, (1 - progress) * .61], 4);
    }
  }
  if (object.type !== 'candle' && !portableLamps.has(object.type)) {
    g.ring(.008, object.type === 'campfire' ? .64 : .39, .060, [1, .64, .27, .115], 22);
  }
  return !reducedMotion;
}

const thumbnails = new Map();
export function propThumbnail(type) {
  if (thumbnails.has(type)) return thumbnails.get(type);
  const canvas = document.createElement('canvas');
  canvas.width = 112;
  canvas.height = 74;
  const context = canvas.getContext('2d');
  if (!context) return '';
  const mesh = new Mesh();
  const object = { type, x: 0, y: 0, rotation: 0, lit: true, armed: true };
  propMesh(mesh, object);
  if (propType(type)?.interaction === 'light' || type === 'portal') propGlow(mesh, object, 0, 0, true);
  const [width, depth] = propSize(object);
  const focus = [width / 2, propAnchor(object).height / 2, depth / 2];
  const span = Math.max(width * .96, depth * .94, propAnchor(object).height) * 1.33;
  const eye = [focus[0] + 3.5, focus[1] + 3.6, focus[2] + 5.2];
  const camera = cameraMatrix(eye, focus, canvas.width / canvas.height, { perspective: false, height: span });
  const triangles = [];
  for (let vertex = 0; vertex < mesh.values.length; vertex += 30) {
    const values = mesh.values;
    const pts = [0, 10, 20].map(offset => project(camera, values.slice(vertex + offset, vertex + offset + 3), canvas.width, canvas.height));
    if (!pts.every(Boolean)) continue;
    const light = .68 + Math.max(0, -.45 * values[vertex + 3] + .77 * values[vertex + 4] + .34 * values[vertex + 5]) * .49;
    const tint = values.slice(vertex + 6, vertex + 9).map(channel => Math.min(255, channel * light * 255 | 0));
    triangles.push({ pts, tint, alpha: values[vertex + 9], depth: pts.reduce((sum, point) => sum + point.depth, 0) });
  }
  triangles.sort((a, b) => b.depth - a.depth);
  for (const { pts, tint, alpha } of triangles) {
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    context.lineTo(pts[1].x, pts[1].y);
    context.lineTo(pts[2].x, pts[2].y);
    context.closePath();
    context.fillStyle = `rgba(${tint.join(',')},${alpha})`;
    context.fill();
  }
  const url = canvas.toDataURL();
  thumbnails.set(type, url);
  return url;
}
