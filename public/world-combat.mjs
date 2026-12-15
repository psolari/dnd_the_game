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
    releaseAt: 135, impactAt: 242, duration: 570,
    wind: t(0.37, 0.84, 0.16, 0.20, 0.22, 0.44, -0.05, 0.058),
    strike: t(0.22, 0.91, -0.61, 0, 0, -0.18, 0.23, 0.02),
    follow: t(0.33, 0.80, -0.27, 0, 0.11, -0.11, 0.11, 0.04),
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
    showStanding: Boolean((hit || event.grazed) && (target.defeated || event.defeated) && age < 420),
    fall: hit && (target.defeated || event.defeated) ? smooth((age - 75) / 320) : 0,
  };
}

function walkingToOrigin(item, visual, now) {
  if (!visual?.moving || !isTile(item.event.from) || now - item.queued > 2350) return false;
  const x = item.event.from.x + .5, z = item.event.from.y + .5;
  if (Math.hypot(visual.x - x, visual.z - z) < 0.22) return false;
  return visual.path.some(point => point.x === x && point.z === z);
}

// Lightweight, procedural paired animations using the existing humanoid gesture rig.
// The same event is delivered to all authorized scene viewers; no client rolls or timing decisions.
export const INTERACTION_DURATION = 2100;
export function interactionPose(activity, elapsed, target, outcome, reducedMotion=false) {
  const t = reducedMotion ? .48 : Math.min(1,Math.max(0,elapsed/INTERACTION_DURATION));
  const pulse = Math.sin(t * Math.PI);
  const approach = smooth(t/.20) * (1-smooth((t-.70)/.30));
  const effort = Math.sin(t * Math.PI*7)*.08*approach;
  const result = smooth((t-.65)/.12)*(1-smooth((t-.92)/.08));
  let pose;
  switch(activity){
    case 'dice': pose={right:[.19,.83,-.42-Math.max(0,effort)*2],left:[-.22,.66,-.22],bend:.19,twist:effort,prop:'dice'}; break;
    case 'cards': pose={right:[.20,.80,-.34],left:[-.16,.78,-.36],bend:.14,headTilt:-.15,prop:'cards'}; break;
    case 'arm-wrestling': pose={right:[.06+effort,.91,-.57],left:[-.25,.63,-.33],bend:.38,twist:effort*3}; break;
    case 'grapple': pose=target?{right:[.23,.89,-.40],left:[-.23,.89,-.40],bend:-.12,twist:effort*2}:{right:[.20,.91,-.57],left:[-.20,.91,-.57],bend:.22,twist:effort}; break;
    case 'push': case 'prone': pose=target?{right:[.38,1.09,-.20],left:[-.38,1.09,-.20],bend:-.27}:{right:[.17,.96,-.66],left:[-.17,.96,-.66],bend:.27}; break;
    case 'escape': pose=target?{right:[.24,.83,-.39],left:[-.24,.83,-.39],twist:effort*2}:{right:[.39,1.04,-.20],left:[-.39,1.04,-.20],twist:effort*5,bend:.15}; break;
    case 'release': pose={right:[.44,.80,.04],left:[-.44,.80,.04],bend:-.09}; break;
    default: pose={right:[.30,.83,-.30],left:[-.30,.83,-.30],bend:.10};
  }
  if(outcome==='win' && result>.1) {pose.right=[.36,1.27+result*.13,-.16];pose.left=[-.36,1.15,-.16];pose.prop=null;pose.headTilt=.13;}
  if(outcome==='loss' && result>.1) {pose.bend=.28;pose.headTilt=-.25;}
  return {...pose,strength:reducedMotion?1:Math.max(pulse,approach)*.95};
}
export function createCombatTimeline() {
  const pending = [];
  const seen = new Set();
  return {
    update(events, mapId, now, reset, serverNow) {
      if (reset) pending.length = 0;
      for (const event of events ?? []) {
        if (!event?.id || seen.has(event.id) || event.mapId !== mapId) continue;
        if (!['attack', 'spell', 'drink', 'eat','contest','manoeuvre'].includes(event.kind)) continue;
        if (['contest','manoeuvre'].includes(event.kind) && Number.isFinite(event.startedAt) && serverNow-event.startedAt>=INTERACTION_DURATION+1500) continue;
        if (event.kind === 'eat' && serverNow - event.startedAt >= EAT_DURATION) continue;
        seen.add(event.id);
        if (seen.size > 240) seen.delete(seen.values().next().value);
        const clip = event.kind === 'drink' ? { duration: DRINK_DURATION }
          : event.kind === 'eat' ? { duration: EAT_DURATION } : ['contest','manoeuvre'].includes(event.kind)?{duration:INTERACTION_DURATION}:clipFor(event);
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
      const gestures = new Map();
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
        if (elapsed >= item.duration) {
          pending.splice(index, 1);
          continue;
        }
        index++;
        occupied.add(item.event.actorId);
        if (item.event.kind === 'drink') {
          drinks.set(item.event.actorId, drinkPose(reducedMotion ? 870 : elapsed));
          continue;
        }
        if (kind === 'eat') {
          meals.set(actorId, eatingPose(item.event.food, elapsed, reducedMotion));
          continue;
        }
        if (['contest','manoeuvre'].includes(kind)) {
          const {event}=item;
          for(const [id,other,isTarget] of [[event.actorId,event.targetId,false],[event.targetId,event.actorId,true]]){
            if(!poses.has(id))continue;
            const mine=visualCenter(poses.get(id),isTarget?event.to:event.from),theirs=visualCenter(poses.get(other),isTarget?event.from:event.to);
            const yaw=mine&&theirs?Math.atan2(theirs.x-mine.x,mine.z-theirs.z):undefined;
            const outcome=kind==='contest'&&event.winner?(event.winner===id?'win':'loss'):null;
            if(event.activity==='drinking'&&elapsed<DRINK_DURATION)drinks.set(id,{...drinkPose(reducedMotion?870:elapsed),yaw});
            else {
              const activity=event.activity==='drinking'?'drinking':event.activity;
              gestures.set(id,{...interactionPose(activity,elapsed,isTarget,outcome,reducedMotion),yaw,label:kind==='contest'?event.activity.replaceAll('-',' '):event.activity});
            }
          }
          if(kind==='manoeuvre'&&item.event.success&&['push','prone'].includes(item.event.activity)){
            const phase=smooth((elapsed-300)/140)*(1-smooth((elapsed-620)/400));
            const dx=item.event.to.x-item.event.from.x,dz=item.event.to.y-item.event.from.y,span=Math.hypot(dx,dz)||1;
            reactions.set(item.event.targetId,{shock:phase,hit:true,offsetX:dx/span*phase*.20,offsetZ:dz/span*phase*.20});
          }
          continue;
        }
        const frame = {
          ...item, elapsed, targetTiles: targetsFor(item.event),
          rememberLaunch(point) { item.launch ??= point; },
        };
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
        for (const target of frame.targetTiles) {
          const next = targetReaction(frame, target, poses.get(target.id), visual);
          const current = reactions.get(target.id);
          if (next && (!current || next.shock >= current.shock)) {
            next.showStanding ||= current?.showStanding ?? false;
            reactions.set(target.id, next);
          }
        }
        frames.push(frame);
      }
      return { frames, attacks, drinks, meals, reactions, gestures, active: pending.some(item => item.ready) };
    },
  };
}
