const TAU = Math.PI * 2;
const MAX_VISIBLE = 5;
const MAX_PENDING_NON_ATTACKS = 3;
const TUMBLE_MS = 960;
const ATTACK_TUMBLE_MS = 720;
const DAMAGE_TUMBLE_MS = 610;
const PAUSE_MS = 5400;
const QUEUED_PAUSE_MS = 620;
const hues = [[135, 79, 49], [69, 93, 136], [109, 72, 133], [53, 110, 91], [142, 61, 70]];
const models = new Map();

const add = (a, b) => a.map((value, index) => value + b[index]);
const sub = (a, b) => a.map((value, index) => value - b[index]);
const scale = (vector, amount) => vector.map((value) => value * amount);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const normalized = (vector) => scale(vector, 1 / (Math.hypot(...vector) || 1));
const average = (vectors) => scale(vectors.reduce(add), 1 / vectors.length);
const allSigns = (x, y, z) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a * x, b * y, c * z])));
const permutations = ([x, y, z]) => [[x, y, z], [y, z, x], [z, x, y]];

function verticesFor(sides) {
  const golden = (1 + Math.sqrt(5)) / 2;
  if (sides === 2) {
    return [-.2, .2].flatMap((z) => Array.from({ length: 10 }, (_, index) => [Math.cos(index * TAU / 10), Math.sin(index * TAU / 10), z]));
  }
  if (sides <= 4) return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  if (sides === 6) return allSigns(1, 1, 1);
  if (sides === 8) return permutations([1, 0, 0]).flatMap((vector) => [vector, scale(vector, -1)]);
  if (sides === 12) return [...allSigns(1, 1, 1), ...allSigns(0, 1 / golden, golden).filter((_, index) => index < 4).flatMap(permutations)];
  if (sides === 20) return allSigns(0, 1, golden).filter((_, index) => index < 4).flatMap(permutations);
  const rise = .125;
  const facet = Math.cos(TAU / 10);
  const point = rise * (1 + facet) / (1 - facet);
  return [[0, point, 0], [0, -point, 0], ...Array.from({ length: 10 }, (_, index) => {
    const angle = index * TAU / 10;
    return [Math.cos(angle), index % 2 ? rise : -rise, Math.sin(angle)];
  })];
}

function hull(vertices) {
  const planes = new Map();
  const tolerance = .00001;
  for (let i = 0; i < vertices.length - 2; i += 1) {
    for (let j = i + 1; j < vertices.length - 1; j += 1) {
      for (let k = j + 1; k < vertices.length; k += 1) {
        const raw = cross(sub(vertices[j], vertices[i]), sub(vertices[k], vertices[i]));
        if (Math.hypot(...raw) < tolerance) continue;
        let normal = normalized(raw);
        const distances = vertices.map((point) => dot(sub(point, vertices[i]), normal));
        const positive = distances.some((distance) => distance > tolerance);
        if (positive && distances.some((distance) => distance < -tolerance)) continue;
        if (positive) normal = scale(normal, -1);
        const indices = distances.flatMap((distance, index) => Math.abs(distance) < tolerance ? [index] : []);
        const key = indices.join(',');
        if (planes.has(key)) continue;
        const center = average(indices.map((index) => vertices[index]));
        const u = normalized(sub(vertices[indices[0]], center));
        const v = cross(normal, u);
        const angle = (index) => {
          const vector = sub(vertices[index], center);
          return Math.atan2(dot(vector, v), dot(vector, u));
        };
        indices.sort((a, b) => angle(a) - angle(b));
        planes.set(key, { indices, normal, center });
      }
    }
  }
  return [...planes.values()];
}

function modelFor(sides) {
  if (!models.has(sides)) {
    const vertices = verticesFor(sides);
    const radius = Math.max(...vertices.map((point) => Math.hypot(...point)));
    const unitVertices = vertices.map((point) => scale(point, 1 / radius));
    let faces = hull(unitVertices);
    if (sides === 2) faces = faces.filter(({ indices }) => indices.length === 10).concat(faces.filter(({ indices }) => indices.length !== 10));
    models.set(sides, { vertices: unitVertices, faces });
  }
  return models.get(sides);
}

function axisAngle(axis, angle) {
  return [...scale(normalized(axis), Math.sin(angle / 2)), Math.cos(angle / 2)];
}

function product(a, b) {
  const av = a.slice(0, 3);
  const bv = b.slice(0, 3);
  return [...add(add(scale(av, b[3]), scale(bv, a[3])), cross(av, bv)), a[3] * b[3] - dot(av, bv)];
}

function rotate(q, vector) {
  const axis = q.slice(0, 3);
  const tangent = scale(cross(axis, vector), 2);
  return add(add(vector, scale(tangent, q[3])), cross(axis, tangent));
}

function align(a, b) {
  const cosine = dot(a, b);
  if (cosine < -.9999) {
    const other = Math.abs(a[0]) < .9 ? [1, 0, 0] : [0, 1, 0];
    return axisAngle(cross(a, other), Math.PI);
  }
  return normalized([...cross(a, b), 1 + cosine]);
}

function makeDie({ sides, value, index, group, groupIndex }) {
  const model = modelFor(sides);
  const target = (value - 1) % model.faces.length;
  const slightlyUp = normalized([.19, -.25, 1]);
  const pose = product(axisAngle(slightlyUp, (value % 6 - 2.5) / 6), align(model.faces[target].normal, slightlyUp));
  const kept = Number.isInteger(group.kept) ? group.kept === index : null;
  return { sides, value, group, groupIndex, model, target, pose, kept };
}

function normalize(payload, maximum = MAX_VISIBLE) {
  if (!payload || !Array.isArray(payload.groups)) return null;
  const groups = payload.groups.flatMap((group) => {
    if (!group || !Number.isInteger(group.sides) || group.sides < 2 || !Array.isArray(group.faces)) return [];
    const faces = group.faces.filter((face) => Number.isInteger(face) && face > 0 && face <= group.sides);
    return faces.length ? [{ ...group, faces }] : [];
  });
  if (!groups.length && !payload.fixed) return null;
  const entries = groups.map((group, groupIndex) => group.faces.map((value, index) => ({
    sides: group.sides, value, index, group, groupIndex,
  })));
  const visible = [];
  // Show a representative from each pool first, prioritizing the kept d20.
  for (let index = 0; index < entries.length && visible.length < maximum; index += 1) {
    const dice = entries[index];
    const keep = Math.min(dice.length - 1, Math.max(0, groups[index].kept ?? 0));
    if (dice[keep]) visible.push(dice[keep]);
  }
  for (const group of entries) {
    for (const die of group) {
      if (visible.length >= maximum) break;
      if (!visible.includes(die)) visible.push(die);
    }
  }
  visible.sort((a, b) => a.groupIndex - b.groupIndex || a.index - b.index);
  const count = groups.reduce((sum, group) => sum + group.faces.length, 0);
  return {
    label: String(payload.label || 'Dice roll'),
    total: Number.isFinite(payload.total) ? payload.total : null,
    summary: String(payload.summary || ''),
    outcome: payload.outcome,
    groups,
    dice: visible.map(makeDie),
    overflow: count - visible.length,
  };
}

const light = normalized([-.45, -.62, 1]);

function rgba(color, brightness, alpha = 1) {
  const channels = color.map((value) => Math.max(0, Math.min(255, Math.round(value * brightness))));
  return `rgba(${channels.join(', ')}, ${alpha})`;
}

function polygon(context, points) {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) context.lineTo(x, y);
  context.closePath();
}

function faceValue(die, faceIndex) {
  if (faceIndex === die.target) return String(die.value);
  if (die.sides === 2 && faceIndex >= 2) return '';
  if (faceIndex >= die.sides) return '';
  return String(faceIndex + 1);
}

function drawDie(context, die, x, ground, size, progress, index, reduced) {
  const settled = progress >= 1;
  const eased = progress * (2 - progress);
  const rotation = (1 - eased) * TAU * (2.15 + index * .11);
  const spin = axisAngle([index % 2 ? -.48 : .61, .72, .43 - index * .19], rotation);
  const orientation = product(spin, die.pose);
  const slide = reduced ? 0 : (1 - eased) * (index % 2 ? -30 : 33);
  const bounce = reduced ? 0 : Math.abs(Math.sin(progress * 3 * Math.PI)) * (1 - progress) * 24;
  const center = [x + slide, ground - bounce];
  const project = ([a, b, z]) => {
    const perspective = size * 5 / (5 - z);
    return [center[0] + a * perspective, center[1] + b * perspective, z];
  };
  const softShadow = context.createRadialGradient(center[0], ground + size * .63, size * .12, center[0], ground + size * .63, size * .9);
  softShadow.addColorStop(0, 'rgba(0, 0, 0, .42)');
  softShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.save();
  context.translate(0, (ground + size * .63) * .56);
  context.scale(1, .44);
  context.fillStyle = softShadow;
  context.fillRect(center[0] - size, ground - size, size * 2, size * 3);
  context.restore();
  const { model } = die;
  const projected = model.vertices.map((point) => project(rotate(orientation, point)));
  const color = hues[die.groupIndex % hues.length];
  const faces = model.faces.map((face, faceIndex) => ({
    face, faceIndex, normal: rotate(orientation, face.normal), center: rotate(orientation, face.center),
  })).filter(({ normal, center }) => dot(normal, sub([0, 0, 5], center)) > .02)
    .sort((first, second) => first.center[2] - second.center[2]);
  context.globalAlpha = settled && die.kept === false ? .62 : 1;
  for (const { face, faceIndex, normal, center: faceCenter } of faces) {
    const points = face.indices.map((vertex) => projected[vertex]);
    const centerPoint = project(faceCenter);
    const top = Math.min(...points.map(([, y]) => y));
    const bottom = Math.max(top + 1, ...points.map(([, y]) => y));
    const lum = .79 + .5 * Math.max(-.7, dot(normal, light));
    const gradient = context.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, rgba(color, lum * 1.4));
    gradient.addColorStop(.43, rgba(color, lum * 1.04));
    gradient.addColorStop(1, rgba(color, lum * .68));
    polygon(context, points);
    context.fillStyle = gradient;
    context.fill();
    context.lineJoin = 'round';
    context.strokeStyle = rgba(add(color, [75, 57, 48]), lum, .77);
    context.lineWidth = 1.1;
    context.stroke();
    const digit = faceValue(die, faceIndex);
    if (!digit || normal[2] < .22) continue;
    const featured = settled && faceIndex === die.target;
    const numeralSize = Math.max(7, size * (featured ? .59 : .41) * Math.min(1, .6 + .4 * normal[2]) / (digit.length > 2 ? 1.2 : 1));
    context.font = `800 ${numeralSize}px Georgia, serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = featured ? 2.8 : 1.55;
    context.strokeStyle = 'rgba(26, 20, 17, .78)';
    context.strokeText(digit, centerPoint[0], centerPoint[1]);
    context.fillStyle = featured ? '#fff1d3' : 'rgba(255, 239, 211, .83)';
    context.fillText(digit, centerPoint[0], centerPoint[1]);
  }
  context.globalAlpha = 1;
}

function groupText(group) {
  const sign = group.sign === -1 ? '−' : '';
  const term = `${sign}${group.faces.length}d${group.sides}`;
  const faceList = group.faces.map((face, index) => Number.isInteger(group.kept) && group.kept === index ? `${face} kept` : String(face)).join(', ');
  const modifier = Number(group.modifier) || 0;
  return `${group.label ? `${group.label} ` : ''}${term}: ${faceList}${modifier ? ` ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)}` : ''}`;
}

function rollForEntry(entry) {
  const roll = entry.dice;
  if (!roll.attack) return normalize(roll);
  const checks = roll.groups.filter(group => group.label === 'Attack');
  if (!checks.length) {
    const result = normalize(roll);
    if (result) result.attackReveal = entry.id;
    return result;
  }
  const { verdict, checkTotal, hit, damage } = roll.attack;
  const attackMiss = hit === false;
  const checkStage = normalize({
    ...roll, label: `${roll.label} · To hit`, groups: checks, total: checkTotal, summary: verdict, outcome: hit ? 'success' : 'failure',
  }, 1);
  if (!checkStage) return null;
  checkStage.attackReveal = entry.id;
  checkStage.stage = 'attack';
  checkStage.overflow = 0;
  const extraChecks = checks.slice(1).map(group => group.faces[group.kept ?? 0] + (group.modifier ?? 0));
  if (extraChecks.length) {
    checkStage.summary = [verdict, `Other attack rolls ${extraChecks.join(', ')}`].filter(Boolean).join(' · ');
  } else if (checks[0].faces.length > 1) {
    checkStage.summary = [verdict, `Rolled ${checks[0].faces.join(' and ')}`].filter(Boolean).join(' · ');
  }
  if (!attackMiss) {
    const damageGroups = roll.groups.filter(group => group.label !== 'Attack');
    checkStage.follow = normalize({
      label: `${roll.label} · Damage`, total: damage, groups: damageGroups,
      fixed: damageGroups.length === 0, summary: damageGroups.length ? '' : 'Fixed damage',
    });
    if (checkStage.follow) {
      checkStage.follow.stage = 'damage';
      checkStage.follow.prior = { dice: checkStage.dice, total: checkStage.total, summary: checkStage.summary };
    }
  }
  return checkStage;
}

export function createDiceTray(element, { readout, onAttackReveal, onRollReveal } = {}) {
  const canvas = element.querySelector('canvas');
  const context = canvas.getContext('2d');
  const label = readout.querySelector('[data-dice-label]');
  const total = readout.querySelector('[data-dice-total]');
  const results = element.querySelector('[data-dice-faces]');
  const summary = readout.querySelector('[data-dice-summary]');
  const prior = readout.querySelector('[data-dice-prior]');
  const narration = element.querySelector('[data-dice-narration]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new Set();
  const pending = new Set();
  let queue = [];
  let primed = false;
  let active = null;
  let animation = 0;
  let timer = 0;
  let settledAt = null;
  let progress = 1;

  function paint() {
    if (!active || !context || element.hidden) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const density = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(bounds.width * density);
    const pixelHeight = Math.round(bounds.height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, bounds.width, bounds.height);
    const check = active.stage === 'attack' ? active.dice[0] : active.prior?.dice[0];
    if (check) drawDie(context, check, bounds.width * .19, bounds.height * .53,
      Math.min(34, bounds.height * .36, bounds.width * .125), active.prior ? 1 : progress, 0, motion.matches);
    if (active.stage === 'attack' || !active.dice.length) return;
    const start = active.prior ? bounds.width * .34 : 6;
    const step = (bounds.width - start - 6) / active.dice.length;
    const size = Math.min(bounds.height * .36, step * .38, active.dice.length === 1 ? 34 : 29);
    active.dice.forEach((die, index) => drawDie(context, die, start + step * (index + .5), bounds.height * .53, size, progress, index, motion.matches));
  }

  function settle() {
    progress = 1;
    settledAt = performance.now();
    paint();
    element.dataset.state = 'settled';
    readout.dataset.outcome = active.outcome ?? '';
    total.textContent = active.total === null ? '' : String(active.total);
    results.replaceChildren(...[...(active.prior?.dice ?? []), ...active.dice].map((die) => {
      const node = document.createElement('span');
      node.className = 'dice-face-caption';
      node.dataset.face = die.value;
      node.dataset.sides = die.sides;
      if (die.kept !== null) node.dataset.kept = String(die.kept);
      const modifier = Number(die.group.modifier) || 0;
      const firstInGroup = active.dice.find((candidate) => candidate.groupIndex === die.groupIndex && candidate.kept !== false);
      const suffix = modifier && firstInGroup === die ? ` ${modifier > 0 ? '+' : '−'}${Math.abs(modifier)}` : '';
      const notation = `${die.group.sign === -1 ? '−' : ''}d${die.sides}${suffix}`;
      const name = [context ? '' : die.value, notation, die.kept === true ? 'kept' : die.kept === false ? 'unused' : ''].filter(Boolean).join(' · ');
      node.textContent = name;
      if (die.group.label && die.group.label !== active.label) {
        const groupLabel = document.createElement('small');
        groupLabel.textContent = die.group.label;
        node.prepend(groupLabel);
      }
      return node;
    }));
    summary.textContent = [active.summary, active.overflow ? `+${active.overflow} more ${active.overflow === 1 ? 'die' : 'dice'}` : ''].filter(Boolean).join(' · ');
    narration.textContent = [active.label, ...active.groups.map(groupText), active.total === null ? '' : `Total ${active.total}`, active.summary].filter(Boolean).join('. ');
    if (active.follow) {
      const follow = active.follow;
      timer = setTimeout(() => show(follow), motion.matches ? 850 : 1100);
    } else {
      scheduleNext();
    }
    revealCheck(active);
    if (!active.follow) revealResult(active);
  }

  // An attack check can reveal combat motion before its damage dice settle.
  // Chronicle results are released only after the final stage.
  function revealResult(roll) {
    const id = roll?.entryId;
    if (id && pending.delete(id)) onRollReveal?.(id);
  }

  function revealCheck(roll) {
    const id = roll?.attackReveal;
    if (!id) return;
    roll.attackReveal = null;
    onAttackReveal?.(id);
  }

  function scheduleNext() {
    clearTimeout(timer);
    const hold = queue.length ? QUEUED_PAUSE_MS : PAUSE_MS;
    timer = setTimeout(next, Math.max(0, settledAt + hold - performance.now()));
  }

  function show(roll) {
    cancelAnimationFrame(animation);
    clearTimeout(timer);
    active = roll;
    settledAt = null;
    if (!active) {
      element.hidden = true;
      readout.hidden = true;
      element.dataset.state = 'idle';
      delete element.dataset.stage;
      return;
    }
    element.hidden = false;
    readout.hidden = false;
    element.dataset.state = 'rolling';
    element.dataset.stage = active.stage ?? 'roll';
    readout.dataset.outcome = '';
    label.textContent = active.label;
    total.textContent = '';
    summary.textContent = 'Rolling…';
    prior.textContent = active.prior ? `To hit ${active.prior.total ?? active.prior.dice[0]?.value} · ${active.prior.summary}` : '';
    if (!active.prior) results.replaceChildren();
    narration.textContent = '';
    if (motion.matches || !context || active.dice.length === 0) {
      settle();
      return;
    }
    let start = null;
    progress = 0;
    const duration = active.stage === 'attack' ? ATTACK_TUMBLE_MS : active.stage === 'damage' ? DAMAGE_TUMBLE_MS : TUMBLE_MS;
    paint();
    const frame = (now) => {
      start ??= now;
      progress = Math.min(1, (now - start) / duration);
      if (progress === 1 || motion.matches) settle();
      else {
        paint();
        animation = requestAnimationFrame(frame);
      }
    };
    animation = requestAnimationFrame(frame);
  }

  function next() {
    show(queue.shift() || null);
  }

  readout.querySelector('[data-dice-dismiss]').addEventListener('click', () => {
    revealCheck(active);
    revealResult(active);
    next();
  });
  new ResizeObserver(paint).observe(canvas);

  return {
    observe(entries) {
      for (const entry of entries) {
        if (!entry.id || seen.has(entry.id) || !entry.dice) continue;
        seen.add(entry.id);
        if (primed) {
          const roll = rollForEntry(entry);
          if (roll) {
            roll.entryId = entry.id;
            if (roll.follow) roll.follow.entryId = entry.id;
            pending.add(entry.id);
            queue.push(roll);
          }
          else if (entry.dice.attack) queueMicrotask(() => onAttackReveal?.(entry.id));
        }
      }
      // Keep seen roll IDs for the entire bounded server chronicle plus a buffer.
      while (seen.size > 512) seen.delete(seen.values().next().value);
      primed = true;
      let excess = queue.filter(roll => !roll.attackReveal).length - MAX_PENDING_NON_ATTACKS;
      if (excess > 0) queue = queue.filter(roll => {
        if (roll.attackReveal || excess-- <= 0) return true;
        // Overload protection skips these animations; never strand their log results.
        revealResult(roll);
        return false;
      });
      if (!queue.length) return;
      if (!active) next();
      else if (settledAt !== null && !active.follow) scheduleNext();
    },
    isPending(id) { return pending.has(id); },
    reset() {
      primed = false;
      seen.clear();
      pending.clear();
      queue.length = 0;
      narration.replaceChildren();
      next();
    },
  };
}
