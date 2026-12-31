import { mix } from './world-mesh.mjs';
import { gridWidth } from './creature-size.mjs';
import { EAT_DURATION, eatingPose } from './world-food.mjs';

const HOLD = [0.36, 0.55, -0.06, 0.62, -0.79, 0, 0, 0];
const READY_BOW = [0.36, 0.62, -0.17, 0, 1.48, 0, 0, 0];
const t = (handX, handY, handZ, weaponYaw, weaponPitch, twist, lean, crouch = 0) =>
  [handX, handY, handZ, weaponYaw, weaponPitch, twist, lean, crouch];

const ACTIONS = {
  slash: {
    releaseAt: 235, impactAt: 355, duration: 790,
    wind: t(0.42, 1.11, 0.16, 1.76, 0.97, 0.49, -0.075, 0.035),
    strike: t(0.26, 0.83, -0.42, 0.18, 0.11, -0.09, 0.19),
    follow: t(-0.22, 0.63, -0.34, -1.23, -0.50, -0.45, 0.10, 0.043),
  },
  thrust: {
    releaseAt: 190, impactAt: 287, duration: 675,
    wind: t(0.39, 0.73, 0.13, 0.40, 0.19, 0.21, -0.09, 0.05),
    strike: t(0.28, 0.79, -0.61, 0, 0.06, 0.02, 0.24),
    follow: t(0.35, 0.77, -0.36, 0.03, 0.10, -0.10, 0.12, 0.03),
  },
  bash: {
    releaseAt: 260, impactAt: 380, duration: 810,
    wind: t(0.38, 1.19, 0.15, 1.43, 1.18, 0.30, -0.09),
    strike: t(0.23, 0.90, -0.45, 0.10, 0.08, 0, 0.22, 0.04),
    follow: t(0.21, 0.56, -0.46, 0, -0.62, -0.16, 0.14, 0.09),
  },
  unarmed: {
    releaseAt: 170, impactAt: 263, duration: 640,
    wind: t(0.38, 0.88, 0.12, 0.20, 0.22, 0.49, -0.10, 0.095),
    strike: t(0.16, 0.96, -0.69, 0, 0, -0.35, 0.30, 0.025),
    follow: t(0.29, 0.82, -0.34, 0, 0.11, -0.20, 0.12, 0.06),
  },
  bite: {
    releaseAt: 150, impactAt: 257, duration: 650,
    wind: t(0.36, 0.60, -0.03, 0, 0.05, 0, -0.11, 0.09),
    strike: t(0.34, 0.64, -0.24, 0, 0.05, 0, 0.39),
    follow: t(0.34, 0.56, -0.21, 0, 0.05, 0, 0.14, 0.035),
  },
  projectile: {
    releaseAt: 325,
    wind: t(0.24, 0.96, -0.36, 0, 1.52, 0.17, -0.022),
    strike: t(0.22, 0.99, -0.55, 0, 1.55, 0.01, 0.04),
    follow: t(0.24, 0.88, -0.45, 0, 1.45, 0.01, 0.025),
  },
  thrown: {
    releaseAt: 260,
    wind: t(0.39, 1.13, 0.14, 0.77, 0.84, 0.39, -0.07),
    strike: t(0.26, 0.99, -0.46, 0.05, 0.37, -0.11, 0.16),
    follow: t(-0.08, 0.79, -0.40, -0.39, -0.11, -0.40, 0.13),
  },
  spell: {
    releaseAt: 390,
    wind: t(0.33, 1.21, -0.14, 0.08, 1.28, 0.17, -0.035),
    strike: t(0.23, 1.02, -0.57, 0.01, 0.52, 0.01, 0.11),
    follow: t(0.27, 0.94, -0.42, 0.01, 0.82, -0.10, 0.065),
  },
};

const smooth = value => {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * (3 - 2 * clamped);
};

const DRINK_DURATION = 1620;

function drinkPose(elapsed) {
  const lift = smooth(elapsed / 405) * (1 - smooth((elapsed - 1100) / 495));
  const sip = smooth((elapsed - 380) / 370) * (1 - smooth((elapsed - 975) / 320));
  const gulp = smooth((elapsed - 750) / 120) * (1 - smooth((elapsed - 895) / 130));
  return { lift, tilt: .98 * sip + .17 * gulp, headTilt: .22 * sip + .06 * gulp, filled: elapsed < 910 };
}

export const isTile = tile => Number.isFinite(tile?.x) && Number.isFinite(tile?.y);
export const tileCenter = (tile, height = 0.67) => [tile.x + gridWidth(tile) / 2, height, tile.y + gridWidth(tile) / 2];

function visualCenter(pose, tile) {
  if (pose) {
    const offset = (gridWidth(tile) - 1) / 2;
    return { x: pose.x + offset, z: pose.z + offset };
  }
  if (!isTile(tile)) return null;
  const [x, , z] = tileCenter(tile);
  return { x, z };
}

function distance(event) {
  return isTile(event.from) && isTile(event.to)
    ? Math.hypot(event.from.x - event.to.x, event.from.y - event.to.y)
    : 1;
}

function clipFor(event) {
  const weapon = String(event.weaponId ?? '');
  const clip = event.kind === 'spell' || event.style === 'ray' ? 'spell'
    : event.mode === 'ranged' || event.style === 'projectile'
      ? /bow|sling|blowgun/.test(weapon) ? 'projectile' : 'thrown'
      : Object.hasOwn(ACTIONS, event.style) ? event.style : 'slash';
  const keys = ACTIONS[clip];
  let impactAt = keys.impactAt;
  if (impactAt === undefined) {
    const instant = event.kind === 'spell' && (event.from?.x === event.to?.x && event.from?.y === event.to?.y);
    impactAt = keys.releaseAt + (instant ? 75 : Math.max(115, Math.min(465, distance(event) * 36)));
  }
  const duration = keys.duration ?? impactAt + (event.kind === 'spell' ? 590 : 390);
  return { clip, keys, releaseAt: keys.releaseAt, impactAt, duration };
}

function interpolate(first, second, progress) {
  const eased = smooth(progress);
  return first.map((value, index) => mix(value, second[index], eased));
}

function attackPose(frame) {
  const { clip, keys, event, elapsed, releaseAt, impactAt, duration } = frame;
  const idle = clip === 'projectile' || /bow/.test(event.weaponId ?? '') ? READY_BOW : HOLD;
  // Ranged and magical hands release at launch. Melee swings cross their target at impact.
  const extension = impactAt === keys.impactAt ? impactAt : releaseAt + 48;
  const followAt = extension + 95;
  let stance;
  if (elapsed < releaseAt - 25) stance = interpolate(idle, keys.wind, elapsed / (releaseAt - 25));
  else if (elapsed < extension) stance = interpolate(keys.wind, keys.strike, (elapsed - releaseAt + 25) / (extension - releaseAt + 25));
  else if (elapsed < followAt) stance = interpolate(keys.strike, keys.follow, (elapsed - extension) / 95);
  else stance = interpolate(keys.follow, idle, (elapsed - followAt) / Math.min(265, duration - followAt));
  const strength = smooth(elapsed / 105) * (1 - smooth((elapsed - followAt) / 215));
  return { stance, strength, clip, event, elapsed, releaseAt, impactAt };
}

function targetsFor(event) {
  if (event.targets?.length) return event.targets;
  return isTile(event.to) ? [{ ...event.to, id: event.targetId, hit: event.hit, defeated: event.defeated }] : [];
}

function targetReaction(frame, target, nowPose, attackerPose) {
  if (!target.id || target.id === frame.event.actorId) return null;
  const { event, elapsed, impactAt, releaseAt } = frame;
  if (event.kind !== 'attack' && !event.damageType && !/attack|damage/.test(event.spellType ?? '')) return null;
  const hit = target.hit ?? event.hit;
  const age = elapsed - impactAt;
  if (age > (target.defeated || event.defeated ? 460 : 325)) return null;
  const source = visualCenter(attackerPose, event.from);
  const destination = visualCenter(nowPose, target);
  const dx = source && destination ? destination.x - source.x : 0;
  const dz = source && destination ? destination.z - source.z : 0;
  const span = Math.hypot(dx, dz) || 1;
  const shock = hit
    ? smooth(age / 65) * (1 - smooth((age - 66) / 200))
    : smooth((elapsed - Math.max(releaseAt, impactAt - 72)) / 80) * (1 - smooth((age - 22) / 172)) * 0.62;
  return {
    shock, hit,
    offsetX: (hit ? dx : -dz) / span * shock * (hit ? 0.21 : 0.16),
    offsetZ: (hit ? dz : dx) / span * shock * (hit ? 0.21 : 0.16),
    beforeDefeat: Boolean((target.defeated || event.defeated) && age < 0),
  };
}

function walkingToOrigin(item, visual, now) {
  if (!visual?.moving || !isTile(item.event.from) || now - item.queued > 2350) return false;
  const x = item.event.from.x + .5, z = item.event.from.y + .5;
  if (Math.hypot(visual.x - x, visual.z - z) < 0.22) return false;
  return visual.path.some(point => point.x === x && point.z === z);
}

export function createCombatTimeline() {
  const pending = [];
  const seen = new Set();
  return {
    update(events, mapId, now, reset, serverNow) {
      if (reset) pending.length = 0;
      for (const event of events ?? []) {
        if (!event?.id || seen.has(event.id) || event.mapId !== mapId) continue;
        if (!['attack', 'spell', 'drink', 'eat', 'environment'].includes(event.kind)) continue;
        if (event.kind === 'drink' && serverNow - event.startedAt >= DRINK_DURATION) continue;
        if (event.kind === 'eat' && serverNow - event.startedAt >= EAT_DURATION) continue;
        seen.add(event.id);
        if (seen.size > 240) seen.delete(seen.values().next().value);
        const clip = event.kind === 'drink' ? { duration: DRINK_DURATION }
          : event.kind === 'eat' ? { duration: EAT_DURATION }
          : event.kind === 'environment' ? { duration: 1000, releaseAt: 0, impactAt: 385 } : clipFor(event);
        pending.push({ ...clip, event, queued: now, start: null, launch: null, ready: !event.waitForRoll, blade: [] });
      }
    },

    reveal(id) {
      const item = pending.find(entry => entry.event.id === id);
      if (item) item.ready = true;
    },

    clear() {
      pending.length = 0;
    },

    frame(now, poses, reducedMotion = false) {
      const frames = [];
      const attacks = new Map();
      const drinks = new Map();
      const meals = new Map();
      const reactions = new Map();
      const occupied = new Set();
      for (let index = 0; index < pending.length;) {
        const item = pending[index];
        const { actorId, kind, from } = item.event;
        const visual = poses.get(actorId);
        if (kind === 'eat' && (!visual || visual.endpoint.x !== from.x + .5 || visual.endpoint.z !== from.y + .5
          || visual.endpoint.altitude !== (from.altitude ?? null))) {
          pending.splice(index, 1);
          continue;
        }
        if (!item.ready || (item.start === null && (occupied.has(item.event.actorId) || walkingToOrigin(item, visual, now)))) {
          index++;
          continue;
        }
        item.start ??= now;
        const elapsed = now - item.start;
        const ended = elapsed >= item.duration;
        const criticalDue = !item.criticalShown && item.event.critical === true
          && item.event.hit === true && elapsed >= item.impactAt;
        const sneakDue = !item.sneakShown && item.event.sneak === true && item.event.hit === true && elapsed >= item.impactAt;
        if (ended) {
          pending.splice(index, 1);
          // Busy renderers can skip over the whole impact window in one frame.
          if ((!criticalDue && !sneakDue) || elapsed > item.duration + 1600) continue;
        } else {
          index++;
          if (kind !== 'environment') occupied.add(item.event.actorId);
        }
        if (item.event.kind === 'drink') {
          drinks.set(item.event.actorId, { ...drinkPose(reducedMotion ? 870 : elapsed), vessel: item.event.vessel });
          continue;
        }
        if (kind === 'eat') {
          meals.set(actorId, eatingPose(item.event.food, elapsed, reducedMotion));
          continue;
        }
        const frame = {
          ...item, elapsed, criticalOnly: ended, targetTiles: targetsFor(item.event),
          rememberLaunch(point) { item.launch ??= point; },
          takeSneak() {
            if (!sneakDue || item.sneakShown) return false;
            item.sneakShown = true;
            return true;
          },
          takeCritical() {
            if (!criticalDue || item.criticalShown) return false;
            item.criticalShown = true;
            return true;
          },
        };
        frames.push(frame);
        if (ended) continue;
        if (kind !== 'environment') {
          const action = attackPose(frame);
          const target = frame.targetTiles[0];
          const source = visualCenter(visual, item.event.from);
          const bearing = item.event.bearing;
          const destination = bearing && source ? { x: source.x + bearing.x, z: source.z + bearing.y }
            : visualCenter(poses.get(target?.id), target ?? item.event.to);
          if (visual && destination && Math.hypot(source.x - destination.x, source.z - destination.z) > .13) {
            const bearing = Math.atan2(destination.x - source.x, source.z - destination.z);
            const turn = bearing - visual.yaw;
            action.yaw = visual.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * smooth(elapsed / 125);
          }
          attacks.set(item.event.actorId, action);
        }
        for (const target of frame.targetTiles) {
          const next = targetReaction(frame, target, poses.get(target.id), visual);
          const current = reactions.get(target.id);
          if (next && (!current || next.shock >= current.shock)) {
            reactions.set(target.id, next);
          }
        }
      }
      return { frames, attacks, drinks, meals, reactions, active: pending.some(item => item.ready) };
    },
  };
}
