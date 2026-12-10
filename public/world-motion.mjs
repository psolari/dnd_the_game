const tileCenter = coordinate => coordinate + 0.5;
const distance = (first, second) => Math.hypot(second.x - first.x, second.z - first.z);
const samePoint = (first, second) => first.x === second.x && first.z === second.z;
const worldPoint = tile => ({ x: tileCenter(tile.x), z: tileCenter(tile.y) });
const isTile = tile => Number.isInteger(tile?.x) && Number.isInteger(tile?.y);
const WAYPOINT_EPSILON = 0.00001;
const GAIT_PER_TILE = 2 * Math.PI / 1.9;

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
  let previous = origin;
  for (const tile of movement.path) {
    if (!isTile(tile)) return null;
    const point = worldPoint(tile);
    if (samePoint(point, previous) || Math.abs(point.x - previous.x) > 1 || Math.abs(point.z - previous.z) > 1) return null;
    path.push(point);
    previous = point;
  }
  return samePoint(previous, endpoint) ? { origin, path } : null;
}

// Returns true when a relocation changed the rendered position immediately.
export function updatePose(pose, actor, now) {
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
  if (!movement) return reposition(pose, endpoint);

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
  const speed = singleStep
    ? distance(movement.origin, movement.path[0]) * 6.25
    : 4.7 + Math.min(1.2, Math.max(0, movement.path.length - 8) * 0.06);
  for (const point of movement.path) pose.path.push({ ...point, speed });
  pose.moving = true;
  return snapped;
}

export function advancePose(pose, now) {
  if (pose.time === null) return false;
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
    const span = Math.hypot(dx, dz);
    if (span < WAYPOINT_EPSILON) {
      pose.path.shift();
      continue;
    }
    heading = Math.atan2(dx, -dz);
    const leg = Math.min(span, remaining * point.speed);
    const progress = leg / span;
    pose.x += dx * progress;
    pose.z += dz * progress;
    walked += leg;
    remaining -= leg / point.speed;
    if (span - leg < WAYPOINT_EPSILON) {
      pose.x = point.x;
      pose.z = point.z;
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
