import { customSpellAnimations } from './custom-spells.mjs';
import { cross, mix, normalize } from './world-mesh.mjs';

const TAU = Math.PI * 2;
const Y = [0, 1, 0];
const clamp = (value) => Math.min(1, Math.max(0, value));
const lerp = (a, b, fraction) => a.map((value, index) => mix(value, b[index], fraction));
const add = (a, b) => a.map((value, index) => value + b[index]);
const sub = (a, b) => a.map((value, index) => value - b[index]);
const scale = (point, amount) => point.map((value) => value * amount);
const rgba = (color, opacity) => [...color, clamp(opacity)];
const up = (point, height) => add(point, [0, height, 0]);
const falloff = (value) => 1 - clamp(value);

const palettes = {
  missiles: { main: [.63, .34, .93], light: [.91, .72, 1], dark: [.31, .16, .61] },
  fire: { main: [1, .40, .14], light: [1, .80, .43], dark: [.68, .13, .08] },
  cold: { main: [.30, .70, .92], light: [.76, .94, 1], dark: [.16, .43, .80] },
  lightning: { main: [.23, .54, 1], light: [.74, .89, 1], dark: [.25, .24, .77] },
  radiant: { main: [1, .74, .26], light: [1, .91, .56], dark: [.79, .42, .15] },
  heal: { main: [.36, .78, .46], light: [.81, 1, .58], dark: [.12, .50, .31] },
  poison: { main: [.57, .72, .23], light: [.82, .91, .41], dark: [.31, .43, .16] },
  acid: { main: [.46, .91, .29], light: [.81, .98, .38], dark: [.25, .51, .11] },
  necrotic: { main: [.53, .30, .63], light: [.86, .57, .89], dark: [.24, .19, .37] },
  psychic: { main: [.83, .36, .64], light: [1, .74, .88], dark: [.49, .23, .54] },
  force: { main: [.40, .47, .94], light: [.73, .84, 1], dark: [.25, .30, .65] },
  thunder: { main: [.50, .69, .83], light: [.87, .94, 1], dark: [.34, .44, .65] },
  ward: { main: [.32, .80, .78], light: [.63, .97, .89], dark: [.23, .51, .58] },
  steel: { main: [.79, .68, .47], light: [1, .87, .63], dark: [.51, .44, .36] },
  miss: { main: [.64, .66, .64], light: [.79, .83, .83], dark: [.46, .48, .47] },
};

const idEffects = {
  'magic-missile': 'missiles',
  'eldritch-blast': 'force',
  'sacred-flame': 'radiant',
  'guiding-bolt': 'radiant',
  'word-of-radiance': 'radiant',
  'moonbeam': 'radiant',
  'flame-strike': 'fire',
  'vicious-mockery': 'psychic',
  'dissonant-whispers': 'psychic',
  sleep: 'psychic',
  'chill-touch': 'necrotic',
  'toll-the-dead': 'necrotic',
  shield: 'ward',
  'shield-of-faith': 'ward',
  'mage-armor': 'ward',
  'false-life': 'ward',
  'armor-of-agathys': 'ward',
  'blade-ward': 'ward',
  'protection-from-energy': 'ward',
  sanctuary: 'ward',
};

const schools = {
  abjuration: 'ward',
  conjuration: 'force',
  divination: 'radiant',
  enchantment: 'psychic',
  evocation: 'force',
  illusion: 'missiles',
  necromancy: 'necrotic',
  transmutation: 'ward',
};

export function combatEffectFamily(event) {
  if (event.kind !== 'spell') return palettes[event.damageType] && event.damageType !== 'missiles' && event.damageType !== 'ward' ? event.damageType : 'steel';
  if (event.customSpell && customSpellAnimations.includes(event.effectFamily) && event.effectFamily !== 'auto') return event.effectFamily;
  if (['heal', 'healing'].includes(event.spellType)) return 'heal';
  if (['temp-hp', 'temphp', 'temporary-hp'].includes(event.spellType)) return 'ward';
  return idEffects[event.spellId] || (palettes[event.damageType] && event.damageType) || schools[String(event.school).toLowerCase()] || 'force';
}

export function customSpellAreaColor(event) {
  return palettes[combatEffectFamily(event)].light;
}

function seed(value) {
  let number = 2166136261;
  for (const letter of String(value)) number = Math.imul(number ^ letter.charCodeAt(0), 16777619);
  return (number >>> 0) / 4294967296;
}

function random(index) {
  const value = Math.sin(index * 12.9898 + 9.246) * 43758.5453;
  return value - Math.floor(value);
}

function phase(elapsed, low, high) {
  return clamp((elapsed - low) / Math.max(1, high - low));
}

function sparks(mesh, at, time, palette, { count = 13, radius = .73, lift = .65, seedValue = 11, sharp = false, size = 1 } = {}) {
  if (time <= 0 || time >= 1) return;
  const spread = .09 + Math.pow(time, .56) * radius;
  const opacity = Math.min(1, time * 14) * falloff(time) ** .9;
  for (let index = 0; index < count; index++) {
    const angle = (index / count + .24 * random(index + seedValue)) * TAU;
    const reach = .45 + random(index + seedValue * 2) * .63;
    const height = Math.sin(Math.PI * time) * lift * (.25 + random(index * 7 + seedValue));
    const direction = [Math.cos(angle), .10 + random(index * 3 + seedValue) * .15, Math.sin(angle)];
    const point = add(up(at, height), scale(direction, spread * reach));
    const color = rgba(index % 3 === 0 ? palette.main : palette.light, opacity * (index % 3 === 0 ? .67 : .91));
    if (sharp) mesh.beam(sub(point, scale(direction, size * (.05 + .16 * (1 - time)))), point, size * .018, color, 3);
    else crystal(mesh, point, size * (.038 + .037 * Math.sin(Math.PI * time)), color, angle + time * 3);
  }
}

function crystal(mesh, center, radius, tint, angle = 0, width = .72, height = 1.4) {
  const tip = up(center, radius * height);
  const tail = up(center, -radius * height);
  const rim = Array.from({ length: 4 }, (_, index) => [
    center[0] + Math.cos(angle + index * TAU / 4) * radius * width,
    center[1],
    center[2] + Math.sin(angle + index * TAU / 4) * radius * width,
  ]);
  for (let index = 0; index < rim.length; index++) {
    const next = (index + 1) % rim.length;
    mesh.triangle(tip, rim[next], rim[index], tint);
    mesh.triangle(tail, rim[index], rim[next], tint);
  }
}

function ring(mesh, point, radius, weight, color, normal = Y, ratio = 1, segments = 24, from = 0, extent = TAU) {
  if (weight <= 0 || radius <= weight || color[3] < .018) return;
  const axis = Math.abs(normal[1]) > .93 ? [0, 0, 1] : Y;
  const u = normalize(cross(normal, axis));
  const v = normalize(cross(u, normal));
  const step = extent / segments;
  const vertex = (angle, reach) => add(point, add(scale(u, Math.cos(angle) * reach), scale(v, Math.sin(angle) * reach * ratio)));
  for (let index = 0; index < segments; index++) {
    const start = from + index * step;
    const end = start + step;
    mesh.quad(vertex(start, radius), vertex(end, radius), vertex(end, radius - weight), vertex(start, radius - weight), color);
  }
}

function pulse(mesh, ground, time, palette, range = .88, opacity = .72) {
  if (time <= 0 || time >= 1) return;
  const radius = .19 + range * (1 - (1 - time) ** 2);
  const alpha = falloff(time) * opacity * Math.min(1, time * 12);
  ring(mesh, up(ground, .016), radius, .045 + .025 * falloff(time), rgba(palette.light, alpha), Y, 1, 28);
  ring(mesh, up(ground, .027), radius * .86, .030, rgba(palette.main, alpha * .52), Y, 1, 20);
}

function motes(mesh, center, time, palette, { count = 10, radius = .48, lift = .9, outward = .16, seedValue = 9 } = {}) {
  const opacity = Math.sin(Math.PI * clamp(time)) * .9;
  if (opacity < .02) return;
  for (let index = 0; index < count; index++) {
    const spin = (index / count + time * .46) * TAU + random(index + seedValue) * .28;
    const orbit = radius + outward * time + random(index * 4 + seedValue) * .19;
    const height = (random(index * 8 + seedValue) * .42 + time * lift);
    const point = add(center, [Math.cos(spin) * orbit, height, Math.sin(spin) * orbit]);
    crystal(mesh, point, .045 + .031 * random(index + seedValue), rgba(index % 2 ? palette.light : palette.main, opacity * (index % 2 ? .9 : .59)), spin * 2);
  }
}

function pathTrail(mesh, path, progress, palette, { reach = .28, width = .10, segments = 7, opacity = .56 } = {}) {
  for (let segment = 1; segment <= segments; segment++) {
    const portion = segment / segments;
    const next = Math.max(0, progress - reach * portion);
    const prev = Math.max(0, progress - reach * (segment - 1) / segments);
    if (next === prev) break;
    const alpha = opacity * (1 - portion * .82);
    mesh.beam(path(next), path(prev), width * (1 - portion * .76), rgba(segment < 3 ? palette.main : palette.dark, alpha), 5);
  }
}

function launchPoint(source) {
  return source.tip || source.hand || source.center;
}

function destination(target, right, miss) {
  return miss ? add(target.center, add(scale(right, .69), [0, -.35, 0])) : up(target.center, .20);
}

function projectile(mesh, form, from, to, time, palette, seedValue = 1, event = {}, target) {
  const delta = sub(to, from);
  const horizontal = normalize([delta[0], 0, delta[2]]);
  const right = cross(horizontal, Y);
  const length = Math.hypot(...delta);
  const stream = (offset = 0, height = .25) => (travel) => {
    const wave = Math.sin(Math.PI * travel);
    return add(lerp(from, to, travel), add(scale(right, offset * wave), [0, height * wave, 0]));
  };
  if (form === 'missiles' || event.spellId === 'eldritch-blast') {
    const count = Math.min(7, Math.max(1, event.projectiles ?? 3));
    const delay = count > 1 ? .25 / (count - 1) : 0;
    for (let index = 0; index < count; index++) {
      const travel = clamp((time - index * delay) / (count > 1 ? .75 : 1));
      if (travel <= 0 || travel >= 1) continue;
      const lateral = (index - (count - 1) * .5) * (.37 + Math.min(.5, length / 8));
      const landing = target && event.strikes?.length ? destination(target, right, event.strikes[index] === false) : to;
      const path = progress => {
        const arch = Math.sin(Math.PI * progress);
        return add(lerp(from, landing, progress), add(scale(right, lateral * arch), [0, (.29 + index * .09) * arch, 0]));
      };
      const head = path(travel);
      pathTrail(mesh, path, travel, palette, { reach: .26, width: .092, opacity: .72, segments: 7 });
      crystal(mesh, head, .117, rgba(palette.main, .84), seedValue + travel * 8);
      crystal(mesh, head, .068, rgba(palette.light, .95), -travel * 5);
    }
    return;
  }
  const offset = form === 'acid' ? -.26 : form === 'necrotic' ? .18 : 0;
  const bend = form === 'fire' ? Math.min(.72, length * .06) : form === 'acid' ? .50 : .24;
  const path = stream(offset, bend);
  const head = path(time);
  if (form === 'cold') {
    pathTrail(mesh, path, time, palette, { reach: .30, width: .070, opacity: .60 });
    const tip = add(head, scale(horizontal, .16));
    mesh.beam(add(head, scale(horizontal, -.17)), tip, .065, rgba(palette.main, .91), 3);
    crystal(mesh, tip, .071, rgba(palette.light, .89), time * 5);
  } else if (form === 'fire') {
    pathTrail(mesh, path, time, palette, { reach: .31, width: .109, opacity: .72 });
    crystal(mesh, head, .168, rgba(palette.main, .86), time * 8, 1, .81);
    crystal(mesh, head, .090, rgba(palette.light, .98), -time * 6, .90, 1);
    for (let index = 1; index <= 4; index++) {
      const previous = path(Math.max(0, time - index * .035));
      const fleck = add(previous, [Math.cos(index * 4) * .09, .04 + index * .038, Math.sin(index * 4) * .12]);
      crystal(mesh, fleck, .040, rgba(palette.light, .70 - index * .12), index);
    }
  } else {
    pathTrail(mesh, path, time, palette, { reach: .28, width: form === 'force' ? .108 : .083, opacity: .66 });
    crystal(mesh, head, form === 'force' ? .137 : .123, rgba(palette.main, .88), time * 7);
    crystal(mesh, head, .074, rgba(palette.light, .93), -time * 7);
  }
}

function electricArc(mesh, from, to, age, palette, seedValue) {
  const wave = Math.sin(clamp(age) * Math.PI);
  if (wave < .02) return;
  const difference = sub(to, from);
  const distance = Math.hypot(...difference);
  const horizontal = Math.hypot(difference[0], difference[2]);
  const direction = normalize(difference);
  const side = normalize(cross(direction, horizontal > .08 ? Y : [1, 0, 0]));
  const perpendicular = normalize(cross(direction, side));
  const segments = Math.max(5, Math.min(13, Math.ceil(distance * 2.7)));
  const points = [from];
  for (let index = 1; index < segments; index++) {
    const progress = index / segments;
    const favor = Math.sin(progress * Math.PI);
    const jitter = (random(seedValue + index * 17) - .5) * .48 * favor;
    const height = (random(seedValue + index * 19) - .5) * .44 * favor;
    const flow = Math.sin(age * 4 + index * 2) * .064;
    points.push(add(lerp(from, to, progress), add(scale(side, jitter + flow), scale(perpendicular, height))));
  }
  points.push(to);
  for (let index = 1; index < points.length; index++) {
    const end = points[index];
    const start = points[index - 1];
    mesh.beam(start, end, .057, rgba(palette.main, wave * .60), 4);
    mesh.beam(start, end, .019, rgba(palette.light, wave * .94), 3);
    if (index % 3 === 0 && index < points.length - 1) {
      const branch = add(end, add(scale(side, (index % 2 ? -1 : 1) * .27), scale(direction, .16)));
      mesh.beam(end, branch, .016, rgba(palette.main, wave * .61), 3);
    }
  }
}

function cloud(mesh, point, age, palette, seedValue, radius) {
  if (age <= 0 || age >= 1) return;
  const opacity = Math.sin(Math.PI * age) * .44;
  for (let index = 0; index < 9; index++) {
    const angle = index * TAU / 9 + random(index + seedValue) * .2;
    const travel = .10 + age * radius * (.49 + random(index + seedValue * 7) * .62);
    const position = add(point, [Math.cos(angle) * travel, .02 + age * (.26 + (index % 3) * .11), Math.sin(angle) * travel]);
    const size = .08 + age * .37 * (.4 + random(index + seedValue) * .7);
    crystal(mesh, position, size, rgba(index % 2 ? palette.main : palette.dark, opacity * (index % 2 ? .75 : .47)), angle + age, 1.4, .73);
  }
}

function ward(mesh, ground, time, palette) {
  const opacity = Math.sin(Math.PI * clamp(time));
  if (opacity < .015) return;
  const radius = .42 + .13 * Math.sin(Math.PI * time * .74);
  const spine = up(ground, .54 + time * .14);
  const offset = time * .34;
  const vertex = (index, reach, height) => {
    const angle = index * TAU / 6 + offset;
    return add(spine, [Math.cos(angle) * reach, height, Math.sin(angle) * reach]);
  };
  const top = up(spine, .62);
  const bottom = up(spine, -.50);
  for (let index = 0; index < 6; index++) {
    const a = vertex(index, radius, 0);
    const b = vertex(index + 1, radius, 0);
    mesh.triangle(top, b, a, rgba(palette.main, opacity * .16));
    mesh.triangle(bottom, a, b, rgba(palette.dark, opacity * .075));
    mesh.beam(a, b, .011, rgba(palette.light, opacity * .66), 3);
    mesh.beam(a, top, .013, rgba(palette.main, opacity * .62), 3);
    mesh.beam(a, bottom, .010, rgba(palette.main, opacity * .38), 3);
  }
  ring(mesh, up(ground, .02), radius * 1.13, .044, rgba(palette.light, opacity * .75), Y, 1, 18);
}

function healing(mesh, ground, age, palette) {
  const opacity = Math.sin(Math.PI * clamp(age));
  if (opacity < .02) return;
  const orbit = .44;
  for (let spiral = 0; spiral < 2; spiral++) {
    for (let index = 0; index < 15; index++) {
      const progress = index / 15;
      const next = (index + 1) / 15;
      const curl = (fraction) => {
        const angle = fraction * TAU + spiral * Math.PI + age * 2;
        const radius = orbit * (1 - .42 * fraction);
        return add(ground, [Math.cos(angle) * radius, .12 + fraction * (.91 + .58 * age), Math.sin(angle) * radius]);
      };
      mesh.beam(curl(progress), curl(next), .018, rgba(spiral ? palette.light : palette.main, opacity * (.77 - .36 * progress)), 3);
    }
  }
  motes(mesh, up(ground, .16), age, palette, { count: 8, radius: .25, lift: 1.12 });
  pulse(mesh, ground, age, palette, .62, .48);
}

function targetGround(target) {
  return target.ground || [target.center[0], .07, target.center[2]];
}

function staticEffect(mesh, target, time, palette, miss, scaleFactor) {
  const ground = targetGround(target);
  const opacity = Math.min(.65, time * 5, (1 - time) * 4);
  const radius = (.60 + (scaleFactor - 1) * .15) * (miss ? .88 : 1);
  const tint = rgba(palette.light, opacity);
  const base = up(ground, .021);
  if (!miss) {
    ring(mesh, base, radius, .053, tint, Y, 1, 22);
    ring(mesh, up(base, .009), radius * .79, .025, rgba(palette.main, opacity * .65), Y, 1, 16);
  }
  for (let index = 0; index < (miss ? 2 : 4); index++) {
    const angle = index * TAU / 4 + Math.PI / 4;
    const point = add(miss ? up(target.center, .26) : up(base, .18), [Math.cos(angle) * radius, 0, Math.sin(angle) * radius]);
    crystal(mesh, point, .078, tint, angle);
  }
}

const rainSpells = new Set(['sacred-flame', 'moonbeam', 'call-lightning', 'flame-strike', 'sunbeam']);
const cloudSpells = new Set(['fog-cloud', 'cloudkill', 'stinking-cloud', 'darkness', 'hunger-of-hadar', 'incendiary-cloud', 'sleet-storm']);
const travelSpells = new Set(['misty-step', 'dimension-door', 'teleport', 'arcane-gate', 'blink', 'plane-shift', 'etherealness']);
const bindingSpells = new Set(['web', 'entangle', 'grasping-vine', 'evards-black-tentacles', 'hold-person', 'hold-monster']);

function ray(mesh, start, end, age, palette, girth = .13) {
  if (age <= 0 || age >= 1) return;
  const wave = Math.sin(Math.PI * age);
  mesh.beam(start, end, girth * wave, rgba(palette.main, .41 * wave), 6);
  mesh.beam(start, end, girth * .38 * wave, rgba(palette.light, .89 * wave), 5);
}

function sigil(mesh, ground, age, palette, radius) {
  if (age <= 0 || age >= 1) return;
  const steady = Math.sin(Math.PI * age);
  const center = up(ground, .04);
  ring(mesh, center, radius, .032, rgba(palette.main, steady * .68), Y, 1, 36);
  ring(mesh, up(center, .011), radius * .77, .018, rgba(palette.light, steady * .57), Y, 1, 30);
  for (let index = 0; index < 8; index++) {
    const angle = index * TAU / 8 + age * .21;
    const radial = [Math.cos(angle), 0, Math.sin(angle)];
    const mark = add(center, scale(radial, radius * .89));
    mesh.beam(add(mark, scale(radial, -.075)), add(mark, scale(radial, .075)), .012, rgba(palette.light, steady * .72), 3);
    if (index % 2 === 0) crystal(mesh, up(mark, .13), .057, rgba(palette.light, steady * .85), angle);
  }
}

function blast(mesh, ground, age, palette, family, radius, seedValue, reduced) {
  if (age <= 0 || age >= 1) return;
  pulse(mesh, ground, age, palette, radius, .81);
  if (reduced) return;
  if (family === 'fire') {
    const rise = Math.sin(Math.PI * age) ** .72;
    cloud(mesh, up(ground, .11), age, palette, seedValue, radius * .88);
    for (let index = 0; index < 15; index++) {
      const angle = (index / 15 + random(seedValue * 19 + index) * .21) * TAU;
      const spread = Math.min(radius, .1 + radius * age * (random(seedValue + index * 3) * .65 + .44));
      const height = rise * (.18 + .85 * random(seedValue * 13 + index));
      const at = add(ground, [Math.cos(angle) * spread, height, Math.sin(angle) * spread]);
      const ember = (1 - age) * .89 * Math.min(1, age * 11);
      crystal(mesh, at, (.12 + .15 * random(index)) * (.8 + rise), rgba(index % 3 === 0 ? palette.light : palette.main, ember), angle + age * 4, .9, 1.36);
    }
  } else if (family === 'cold') {
    const height = Math.sin(age * Math.PI) * .9;
    for (let index = 0; index < 10; index++) {
      const angle = index * TAU / 10 + seedValue;
      const spread = .16 + age * radius * (.45 + index % 3 * .25);
      crystal(mesh, add(ground, [Math.cos(angle) * spread, height, Math.sin(angle) * spread]),
        .13 + height * .13, rgba(index % 2 ? palette.light : palette.main, (1 - age) * .82), angle, .52, 2.5);
    }
  } else if (family === 'thunder') {
    pulse(mesh, up(ground, .16 + age * .14), age, palette, radius * .78, .72);
    pulse(mesh, up(ground, .32 + age * .15), phase(age, .07, .91), palette, radius * .65, .52);
  } else if (['acid', 'poison', 'necrotic'].includes(family)) {
    cloud(mesh, up(ground, .09), age, palette, seedValue, radius);
  } else {
    motes(mesh, up(ground, .10), age, palette, { count: 11, radius: radius * .48, lift: .85, seedValue });
  }
  sparks(mesh, up(ground, .2), age, palette, { count: 13, radius, lift: family === 'cold' ? .7 : .93, seedValue, sharp: family === 'thunder' });
}

function trailRibbon(mesh, blade, elapsed, palette) {
  for (let index = 1; index < blade.length; index++) {
    const first = blade[index - 1];
    const second = blade[index];
    const opacity = (1 - clamp((elapsed - second.elapsed) / 205)) * .68;
    const inner = (start, end) => lerp(start, end, .23);
    mesh.quad(first.tip, second.tip, inner(second.grip, second.tip), inner(first.grip, first.tip), rgba(palette.light, opacity * .64));
    mesh.beam(first.tip, second.tip, .016, rgba(palette.light, opacity), 3);
  }
}

function arrow(mesh, start, end, travel, weaponId) {
  const fly = amount => up(lerp(start, end, amount), Math.sin(amount * Math.PI) * Math.min(.95, Math.hypot(...sub(end, start)) * .09));
  const head = fly(travel);
  const moving = normalize(sub(fly(Math.min(1, travel + .05)), fly(Math.max(0, travel - .05))));
  const tail = add(head, scale(moving, -.40));
  if (/bow|blowgun/.test(weaponId)) {
    mesh.beam(tail, head, .024, [.66, .45, .26, 1], 4);
    mesh.beam(add(head, scale(moving, -.10)), add(head, scale(moving, .035)), .036, [.84, .85, .78, 1], 4);
    const right = scale(normalize(cross(moving, Y)), .08);
    mesh.triangle(tail, add(add(tail, scale(moving, .135)), right), add(tail, scale(moving, .09)), [.86, .79, .60, 1]);
  } else if (/sling/.test(weaponId)) {
    crystal(mesh, head, .071, [.65, .61, .53, 1], travel * 15);
  } else {
    mesh.beam(tail, head, .032, [.58, .40, .26, 1], 4);
    mesh.beam(add(head, scale(moving, -.12)), add(head, scale(moving, .07)), .044, [.86, .88, .82, 1], 4);
  }
  mesh.beam(fly(Math.max(0, travel - .17)), head, .017, [.95, .91, .74, .36], 3);
}

function attackEffect(mesh, frame, source, target, reduced) {
  const { event, elapsed, releaseAt, impactAt, blade } = frame;
  const family = combatEffectFamily(event);
  const palette = palettes[family];
  const connects = event.hit || event.grazed;
  const impact = phase(elapsed, impactAt, impactAt + 370);
  if (reduced) {
    staticEffect(mesh, target, impact, connects ? palette : palettes.miss, !connects, 1);
    return;
  }
  if (event.style === 'ray') {
    const start = frame.launch ?? source.head ?? launchPoint(source);
    const right = normalize(cross(sub(target.center, start), Y));
    const end = destination(target, right, !connects);
    const charge = phase(elapsed, releaseAt - 180, releaseAt + 95);
    if (charge > 0 && charge < 1) crystal(mesh, start, .12 * Math.sin(Math.PI * charge), rgba(palette.light, .9), charge * TAU);
    const travel = phase(elapsed, releaseAt, impactAt);
    const flare = falloff((elapsed - impactAt) / 155);
    if (travel > 0 && flare > 0) {
      const tip = lerp(start, end, travel);
      mesh.beam(start, tip, .054 * flare, rgba(palette.main, .63 * flare), 6);
      mesh.beam(start, tip, .021 * flare, rgba(palette.light, flare), 6);
      crystal(mesh, tip, .10 * flare, rgba(palette.light, .83 * flare), travel * 10);
    }
  } else if (event.mode === 'ranged' || event.style === 'projectile') {
    const travel = phase(elapsed, releaseAt, impactAt);
    if (travel > 0 && travel < 1) {
      const start = frame.launch || launchPoint(source);
      const right = normalize(cross(sub(target.center, start), Y));
      arrow(mesh, start, destination(target, right, !connects), travel, event.weaponId || '');
    }
  } else if (['slash', 'thrust', 'bash'].includes(event.style)) {
    trailRibbon(mesh, blade, elapsed, palette);
    const trailAge = phase(elapsed, releaseAt + 32, impactAt + 157);
    if (event.style === 'slash' && trailAge > 0 && trailAge < 1) {
      const flat = normalize(sub(targetGround(target), targetGround(source)));
      const angle = Math.atan2(flat[2], flat[0]) - .84 + trailAge * 1.68;
      const extent = .90 * Math.sin(Math.PI * trailAge);
      const alpha = Math.sin(Math.PI * trailAge) * .48;
      const center = up(targetGround(source), .76 - trailAge * .17);
      ring(mesh, center, 1.04, .070, rgba(palette.light, alpha), [.10, .989, .09], .86, 16, angle, extent);
    }
  }
  if (connects) {
    const at = up(target.center, event.style === 'bite' ? -.11 : .13);
    sparks(mesh, at, impact, palette, { count: event.critical ? 22 : 13, radius: event.critical ? 1.22 : .67, sharp: true, seedValue: seed(event.id) * 20, size: event.grazed ? .62 : 1 });
    pulse(mesh, targetGround(target), impact, palette, event.critical ? 1.11 : .37, event.critical ? .88 : .45);
  } else if (event.mode === 'ranged') {
    const right = normalize(cross(sub(target.center, source.center), Y));
    sparks(mesh, destination(target, right, true), impact, palettes.miss, { count: 4, radius: .29, lift: .15, sharp: true, size: .67 });
  }
}

function teleportVeil(mesh, ground, age, palette) {
  sigil(mesh, ground, age, palette, .69);
  const opacity = Math.sin(Math.PI * age);
  for (let index = 0; index < 9; index++) {
    const angle = index * TAU / 9 + age * 2.1;
    const outer = [Math.cos(angle) * .48, 0, Math.sin(angle) * .48];
    const bottom = add(up(ground, .08 + age * .40), outer);
    const top = add(up(ground, .35 + age * .92), scale(outer, .78));
    mesh.beam(bottom, top, .019, rgba(index % 2 ? palette.light : palette.main, opacity * .7), 3);
  }
}

function spellEffect(mesh, frame, source, target, reduced) {
  const { event, elapsed, releaseAt, impactAt } = frame;
  const family = combatEffectFamily(event);
  const palette = palettes[family];
  const sourceGround = targetGround(source);
  const targetFloor = targetGround(target);
  const launch = frame.launch || launchPoint(source);
  const right = normalize(cross(sub(target.center, launch), Y));
  const projectileEnd = destination(target, right, event.hit === false && event.spellType === 'attack');
  const travel = phase(elapsed, releaseAt, impactAt);
  const age = phase(elapsed, impactAt, impactAt + 535);
  const seedValue = seed(event.id) * 41;
  // Custom areas use the projected footprint for their outline. Keep the
  // impact at the origin or end of the cast within that tile.
  const area = event.area?.size && !event.customSpell ? Math.min(6, event.area.size / 5) : 0;
  if (reduced) {
    staticEffect(mesh, target, age, palette, event.hit === false && event.spellType === 'attack', area || 1);
    return;
  }

  if (elapsed < releaseAt && elapsed > 45) {
    const charge = phase(elapsed, 45, releaseAt);
    const point = launchPoint(source);
    crystal(mesh, point, .065 + Math.sin(charge * Math.PI) * .069, rgba(palette.light, .73 * charge), charge * 4, .85, .95);
    sigil(mesh, sourceGround, charge, palette, .58);
  }

  if (travelSpells.has(event.spellId)) {
    teleportVeil(mesh, sourceGround, phase(elapsed, releaseAt - 75, impactAt + 350), palette);
    if (Math.hypot(...sub(targetFloor, sourceGround)) > .35) teleportVeil(mesh, targetFloor, age, palette);
  } else if (cloudSpells.has(event.spellId)) {
    const cloudPalette = event.spellId === 'darkness' || event.spellId === 'hunger-of-hadar' ? palettes.necrotic : palette;
    cloud(mesh, targetFloor, age, cloudPalette, seedValue, area || 2.2);
    sigil(mesh, targetFloor, age, cloudPalette, area || 1.8);
  } else if (bindingSpells.has(event.spellId)) {
    sigil(mesh, targetFloor, age, palette, .78);
    const opacity = Math.sin(Math.PI * age);
    for (let index = 0; index < 11; index++) {
      const angle = index * TAU / 11 + age;
      const from = add(targetFloor, [Math.cos(angle) * .82, .06, Math.sin(angle) * .82]);
      const end = add(targetFloor, [Math.cos(angle + 1) * .14, .26 + opacity * .75, Math.sin(angle + 1) * .14]);
      mesh.beam(from, end, .025, rgba(palette.light, opacity * .73), 4);
    }
  } else if (family === 'heal') {
    if (travel > 0 && travel < 1 && Math.hypot(...sub(target.center, source.center)) > 1) projectile(mesh, 'heal', launch, projectileEnd, travel, palette, seedValue);
    healing(mesh, targetFloor, age, palette);
  } else if (family === 'ward') {
    ward(mesh, targetFloor, phase(elapsed, releaseAt, impactAt + 535), palette);
  } else if (rainSpells.has(event.spellId) || (family === 'radiant' && event.mode !== 'ranged')) {
    const beamAge = phase(elapsed, impactAt - 80, impactAt + 290);
    const start = up(target.center, event.spellId === 'sacred-flame' ? 2.35 : 3.2);
    if (family === 'lightning') electricArc(mesh, start, target.center, beamAge, palette, seedValue);
    else ray(mesh, start, target.center, beamAge, palette, event.spellId === 'sacred-flame' ? .24 : .39);
    blast(mesh, targetFloor, age, palette, family, area || .83, seedValue, false);
  } else if (family === 'lightning') {
    electricArc(mesh, launch, projectileEnd, phase(elapsed, releaseAt, impactAt + 230), palette, seedValue);
    blast(mesh, targetFloor, age, palette, family, area || .78, seedValue, false);
  } else {
    const flying = event.mode === 'ranged' || ['missiles', 'fire', 'cold', 'force', 'acid'].includes(family)
      && (event.spellType !== 'save' || event.spellId === 'acid-splash');
    if (flying && travel > 0 && travel < 1) {
      projectile(mesh, family, launch, projectileEnd, travel, palette, seedValue, event, target);
    }
    if (event.hit !== false || event.spellType !== 'attack' || event.area) {
      blast(mesh, targetFloor, age, palette, family, area || .73, seedValue, false);
    } else if (event.spellType === 'attack') {
      sparks(mesh, projectileEnd, age, palette, { count: 6, radius: .36, lift: .32, seedValue });
    }
    if (!flying && ['psychic', 'necrotic'].includes(family)) {
      sigil(mesh, targetFloor, age, palette, .56);
      motes(mesh, targetFloor, age, palette, { count: 9, radius: .31, lift: .94, seedValue });
    }
  }
}

export function drawCombatEffect(mesh, frame, source, target, reduced) {
  if (!source || !target) return;
  if (frame.event.kind === 'attack') attackEffect(mesh, frame, source, target, reduced);
  else spellEffect(mesh, frame, source, target, reduced);
}
