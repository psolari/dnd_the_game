import { swimmingAt } from './swimming.mjs';
import { elevationAt, elevationLinkAt, surfaceAt } from './map-geometry.mjs';
import { isAirborne } from './flight.mjs';
import { gridWidth } from './creature-size.mjs';

const tileCenter = coordinate => coordinate + 0.5;
const horizontalDistance = (first, second) => Math.hypot(second.x - first.x, second.z - first.z);
const samePoint = (first, second) => first.x === second.x && first.z === second.z && first.altitude === second.altitude;
const worldPoint = tile => ({ x: tileCenter(tile.x), z: tileCenter(tile.y), altitude: isAirborne(tile) ? tile.altitude : null });
const isTile = tile => Number.isInteger(tile?.x) && Number.isInteger(tile?.y);
const pointHeight = (map, point) => point.altitude ?? (map ? surfaceAt(map, point.x, point.z) : 0);
const WAYPOINT_EPSILON = 0.00001;
const GAIT_PER_TILE = 2 * Math.PI / 1.9;
export const SLEEP_TRANSITION_MS = 540;

export function sleepingPose(pose, surface, now, reducedMotion) {
  const goal = Number(Boolean(surface));
  const motion = pose.sleepMotion ??= { goal, from: goal, startedAt: now };
  const progress = reducedMotion ? 1 : Math.min(1, (now - motion.startedAt) / SLEEP_TRANSITION_MS);
  const ease = progress * progress * (3 - 2 * progress);
  const blend = motion.from + (motion.goal - motion.from) * ease;
  if (motion.goal !== goal) Object.assign(motion, { goal, from: blend, startedAt: now });
  if (surface) motion.surface = surface;
  const amount = reducedMotion ? goal : blend;
  return {
    active: amount !== goal,
    sleep: amount > 0 ? { ...motion.surface, blend: amount } : null,
  };
}

export function defeatState(actor) {
  if (actor.hp === 0 && (actor.kind !== 'player' || actor.deathSaves?.dead)) return 'dead';
  if (actor.hp === 0 || actor.conditions?.includes('unconscious')) return 'downed';
  return null;
}

export function defeatPose(pose, status, now, reducedMotion, beforeImpact = false) {
  const goal = status && beforeImpact && !reducedMotion ? null : status;
  const ending = goal ? 1 : 0;
  const side = goal === 'dead' ? 1 : 0;
  const motion = pose.defeatMotion ??= { goal, from: ending, side, startedAt: now };
  const progress = reducedMotion ? 1 : Math.min(1, (now - motion.startedAt) / 520);
  const ease = progress * progress * (3 - 2 * progress);
  const amount = motion.from + (Number(Boolean(motion.goal)) - motion.from) * ease;
  const roll = motion.side + (Number(motion.goal === 'dead') - motion.side) * ease;
  if (motion.goal !== goal) Object.assign(motion, { goal, from: amount, side: roll, startedAt: now });
  return {
    amount: reducedMotion ? ending : amount,
    roll: reducedMotion ? side : roll,
    active: !reducedMotion && (amount !== ending || roll !== side),
  };
}

function moveId(actor) {
  return typeof actor.lastMove?.id === 'string' ? actor.lastMove.id : null;
}

export function createPose(actor, yaw) {
  const endpoint = worldPoint(actor);
  return {
    ...endpoint,
    endpoint,
    yaw,
    lastMoveId: moveId(actor),
    path: [],
    time: null,
    phase: 0,
    gait: 0,
    moving: false,
  };
}

function reposition(pose, point) {
  const moved = !samePoint(pose, point);
  pose.x = point.x;
  pose.z = point.z;
  pose.altitude = point.altitude;
  pose.path = [];
  pose.time = null;
  pose.phase = 0;
  pose.gait = 0;
  pose.moving = false;
  return moved;
}

function readPath(movement, endpoint) {
  if (!isTile(movement?.from) || !Array.isArray(movement.path) || !movement.path.length) return null;
  const origin = worldPoint(movement.from);
  const path = [];
  const jump = movement.path.length === 1 && Number.isFinite(movement.jump?.arc)
    && movement.jump.arc > 0 && movement.jump.arc <= 2 ? movement.jump : null;
  const rope = movement.path.length === 1 && ['climb', 'cross'].includes(movement.rope) ? movement.rope : null;
  let previous = origin;
  for (const tile of movement.path) {
    if (!isTile(tile)) return null;
    const point = worldPoint(tile);
    if (samePoint(point, previous) || !jump && !rope && (Math.abs(point.x - previous.x) > 1 || Math.abs(point.z - previous.z) > 1)) return null;
    if (point.altitude !== previous.altitude && (point.x !== previous.x || point.z !== previous.z
      || (point.altitude !== null && previous.altitude !== null && Math.abs(point.altitude - previous.altitude) > 1))) return null;
    path.push(point);
    previous = point;
  }
  return samePoint(previous, endpoint) ? { origin, path, jump, rope } : null;
}

// Returns true when a relocation changed the rendered position immediately.
export function updatePose(pose, actor, now, map, reducedMotion = false) {
  const endpoint = worldPoint(actor);
  const previousEndpoint = pose.endpoint;
  pose.endpoint = endpoint;
  const id = moveId(actor);
  const previousId = pose.lastMoveId;
  pose.lastMoveId = id;

  if (id === previousId) {
    return samePoint(endpoint, previousEndpoint) ? false : reposition(pose, endpoint);
  }
  const movement = id && readPath(actor.lastMove, endpoint);
  if (!movement || reducedMotion && (movement.jump || movement.rope)) return reposition(pose, endpoint);

  let snapped = false;
  if (!samePoint(movement.origin, previousEndpoint)) {
    // A recovered snapshot can start on a waypoint already waiting in the queue.
    const waypoint = pose.path.findIndex(point => samePoint(point, movement.origin));
    if (samePoint(pose, movement.origin)) pose.path = [];
    else if (waypoint !== -1) pose.path.length = waypoint + 1;
    else snapped = reposition(pose, movement.origin);
  }

  if (pose.time === null) pose.time = now;
  const singleStep = movement.path.length === 1;
  const first = movement.path[0];
  const firstRise = first.altitude !== null || movement.origin.altitude !== null
    ? pointHeight(map, first) - pointHeight(map, movement.origin) : 0;
  const catchUpPace = actor.lastMove?.catchUpPace;
  const cadence = Number.isFinite(catchUpPace) ? Math.max(1, Math.min(1.3, catchUpPace)) : 1;
  const speed = cadence * (singleStep
    ? Math.hypot(horizontalDistance(movement.origin, first), firstRise) * (actor.lastMove?.draggedBody ? 3.7 : 6.25)
    : 4.7 + Math.min(1.2, Math.max(0, movement.path.length - 8) * 0.06));
  let from = movement.origin;
  for (const point of movement.path) {
    if (movement.rope === 'cross') {
      const span = horizontalDistance(from, point);
      pose.path.push({ ...point, speed: 2.25, ropeCrossing: { span, from, floor: pointHeight(map, from) } });
      continue;
    }
    if (movement.jump) {
      const span = horizontalDistance(from, point);
      pose.path.push({ ...point, speed: span / (.40 + Math.min(.5, span * .05)),
        jump: { ...movement.jump, from, span, base: pointHeight(map, from), landing: pointHeight(map, point) } });
      continue;
    }
    if (point.altitude !== null || from.altitude !== null) {
      pose.path.push({ ...point, speed, flight: { from: pointHeight(map, from), to: pointHeight(map, point) } });
      from = point;
      continue;
    }
    const a = { x: Math.floor(from.x), y: Math.floor(from.z) };
    const b = { x: Math.floor(point.x), y: Math.floor(point.z) };
    const lower = elevationAt(map, a.x, a.y), upper = elevationAt(map, b.x, b.y);
    const rise = Math.abs(upper - lower);
    const swim = swimmingAt(map, { ...b, size: actor.size });
    const ladder = map && rise && (movement.rope === 'climb' || elevationLinkAt(map, a, b) === 'ladder');
    pose.path.push({ ...point, speed: ladder ? 1 / (.35 + rise * .42) : swim ? speed * (actor.swimSpeed ? .85 : .58) : speed,
      ...(ladder ? { ladder: { from, lower, upper } } : {}) });
    from = point;
  }
  pose.moving = true;
  return snapped;
}

export function advancePose(pose, now) {
  if (pose.time === null) return false;
  if (now < pose.time) return true;
  const elapsed = Math.max(0, (now - pose.time) / 1000);
  // Animation frames pause in background tabs. Catch up to current state on return.
  if (elapsed > 1.2) {
    reposition(pose, pose.endpoint);
    return false;
  }
  pose.time = now;
  let remaining = elapsed;
  let heading;
  let walked = 0;

  while (pose.path.length && remaining > 0) {
    const point = pose.path[0];
    const dx = point.x - pose.x;
    const dz = point.z - pose.z;
    const height = pose.altitude ?? point.flight?.from;
    const rise = point.flight ? point.flight.to - height : 0;
    const span = Math.hypot(dx, dz, rise);
    if (span < WAYPOINT_EPSILON) {
      pose.x = point.x;
      pose.z = point.z;
      pose.altitude = point.altitude;
      pose.path.shift();
      continue;
    }
    if (dx || dz) heading = Math.atan2(dx, -dz);
    const leg = Math.min(span, remaining * point.speed);
    const progress = leg / span;
    pose.x += dx * progress;
    pose.z += dz * progress;
    if (point.flight) pose.altitude = height + rise * progress;
    else walked += leg;
    remaining -= leg / point.speed;
    if (span - leg < WAYPOINT_EPSILON) {
      pose.x = point.x;
      pose.z = point.z;
      pose.altitude = point.altitude;
      pose.path.shift();
    }
  }

  if (heading !== undefined) {
    const turn = heading - pose.yaw;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    pose.yaw += shortest * (1 - Math.exp(-elapsed * 24));
  }
  pose.phase = (pose.phase + walked * GAIT_PER_TILE) % (2 * Math.PI);
  pose.moving = pose.path.length > 0;
  const targetGait = pose.moving ? 1 : 0;
  const damping = pose.moving ? 31 : 19;
  pose.gait += (targetGait - pose.gait) * (1 - Math.exp(-elapsed * damping));
  if (!pose.moving && pose.gait < 0.012) {
    pose.gait = 0;
    pose.time = null;
  }
  return pose.time !== null;
}
export function displayedPose(map, pose, { actor, now = 0, reducedMotion = false } = {}) {
  const step = pose.path[0];
  const offset = (gridWidth(actor) - 1) / 2;
  const groundFloor = surfaceAt(map, pose.x, pose.z);
  const airborne = Number.isFinite(pose.altitude);
  if (!step?.ladder) {
    const swim = !airborne && swimmingAt(map, { x: Math.floor(pose.x), y: Math.floor(pose.z), size: actor?.size });
    const visual = { ...pose, x: pose.x + offset, z: pose.z + offset, groundFloor, airborne, swimming: swim,
      floor: pose.altitude ?? groundFloor - (swim ? .32 : 0), now: reducedMotion ? 0 : now };
    if (step?.ropeCrossing && !reducedMotion) {
      const { span, from, floor } = step.ropeCrossing;
      const progress = Math.min(1, horizontalDistance(pose, from) / span);
      return { ...visual, floor: floor + Math.sin(progress * Math.PI) * .11, swimming: false, gait: 0,
        climb: true, phase: progress * span * Math.PI * 2.8 };
    }
    if (step?.jump && !reducedMotion) {
      const { from, span, base, landing, arc, high } = step.jump;
      const t = Math.min(1, horizontalDistance(pose, from) / span);
      return { ...visual, jumping: Math.sin(Math.PI * t), swimming: false, gait: 0,
        floor: base + (landing - base) * (high ? 1 - (1 - t) ** 3 : t) + 4 * arc * t * (1 - t) };
    }
    if (airborne) return { ...visual, gait: 0 };
    if (map.travel?.startedAt == null || (actor?.kind !== 'player' && !actor?.travellingCompanion)) return visual;

    // The road scrolls south. Animate the limbs while keeping the world position fixed.
    const walking = actor.hp > 0 && actor.travelWalking !== false && !reducedMotion;
    const pace = Math.max(1.1, Math.min(2.55, map.travel.pace));
    const phase = (now / 1000 * pace * GAIT_PER_TILE + pose.x * .79 + pose.z * .63) % (2 * Math.PI);
    return { ...visual, yaw: 0, moving: walking, gait: Number(walking), phase: walking ? phase : 0 };
  }
  const { from, lower, upper } = step.ladder;
  const progress = Math.min(1, horizontalDistance(pose, from));
  const ascend = upper > lower;
  const slide = ascend ? progress : 1 - progress;
  // Approach the ladder, stay on the rungs during the climb, and step onto the landing.
  const height = Math.min(1, Math.max(0, (slide - .17) / .67));
  const at = slide < .17 ? slide / .17 * .25 : slide < .84 ? .25 : .25 + (slide - .84) / .16 * .75;
  const fraction = ascend ? at : 1 - at;
  const dx = step.x - from.x, dz = step.z - from.z;
  return { ...pose, groundFloor, airborne, now: reducedMotion ? 0 : now, x: from.x + dx * fraction + offset, z: from.z + dz * fraction + offset,
    floor: Math.min(lower, upper) + height * Math.abs(upper - lower),
    climb: height > 0 && height < 1, yaw: Math.atan2(ascend ? dx : -dx, ascend ? -dz : dz),
    phase: height * Math.abs(upper - lower) * Math.PI * 2.8 };
}
