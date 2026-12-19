import { gridWidth, spaceWidth } from './creature-size.mjs';
import { mix } from './world-mesh.mjs';

export const MANOEUVRE_CONTACT = 260;
const DURATION = 920;
const MIN_RESULT_MS = 430;
const BAD_CONDITIONS = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'];
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const pulse = (time, rise, fall, end) => ease(time / rise) * (1 - ease((time - fall) / (end - fall)));

export function isRecentManoeuvre(event, mapId, serverNow) {
  return event.kind === 'manoeuvre' && event.mapId === mapId && Number.isFinite(event.startedAt)
    && serverNow - event.startedAt >= -250 && serverNow - event.startedAt < 2000;
}

export function createManoeuvreTimeline() {
  let scene, clips = [];
  const seen = new Set();
  return {
    update(events, mapId, now, serverNow) {
      if (scene !== mapId) {
        clips = [];
        scene = mapId;
      }
      for (const event of events ?? []) {
        if (!isRecentManoeuvre(event, mapId, serverNow) || seen.has(event.id)) continue;
        seen.add(event.id);
        if (seen.size > 240) seen.delete(seen.values().next().value);
        const ids = [event.actorId, event.targetId];
        clips = clips.filter(({ event: previous }) => !ids.includes(previous.actorId) && !ids.includes(previous.targetId));
        clips.push({ event, queued: now, start: null, contactAt: null });
      }
    },
    frame(displayed, now, reducedMotion) {
      const poses = new Map(), sparks = [];
      clips = clips.filter(clip => {
        const { event } = clip;
        const source = displayed.get(event.actorId), target = displayed.get(event.targetId);
        if (!usable(source) || !usable(target) || !atTile(source.actor, event.from)
          || !atTile(target.actor, event.destination ?? event.to)) return false;
        if (clip.start === null && event.outcome !== 'pushed' && (source.visual.moving || target.visual.moving)) {
          if (now - clip.queued >= 8000) return false;
          if (event.outcome === 'prone') poses.set(target.actor.id, { postponeProne: true });
          if (event.outcome === 'grappled') poses.set(source.actor.id, { postponeGrip: true });
          return true;
        }
        clip.start ??= now;
        const elapsed = now - clip.start;
        const contact = reducedMotion || elapsed >= MANOEUVRE_CONTACT;
        if (contact) clip.contactAt ??= now;
        if (elapsed >= DURATION && now - clip.contactAt >= MIN_RESULT_MS) return false;
        const age = reducedMotion ? 460 : elapsed;
        const strength = reducedMotion ? .74 : pulse(age, 180, 520, DURATION);
        const recoil = reducedMotion ? 0 : pulse(age - MANOEUVRE_CONTACT, 95, 180, 355);
        const resist = event.outcome === 'resisted' || event.outcome === 'held';
        const sourceCue = leadGesture(event.verb, event.outcome, age, strength);
        const targetCue = responseGesture(event, strength, recoil);
        const forward = yawToward(source.visual, target.visual, strength);
        const back = yawToward(target.visual, source.visual, strength);
        const joinsGrapple = contact && event.outcome === 'grappled';
        poses.set(source.actor.id, { ...sourceCue, yaw: forward, fade: strength, label: sourceLabel(event, contact),
          postponeGrip: !contact && event.outcome === 'grappled', joinsGrapple });
        poses.set(target.actor.id, { ...targetCue, yaw: back, fade: strength, label: targetLabel(event, contact), joinsGrapple,
          postponeProne: !contact && event.outcome === 'prone' });
        if (contact && ['blocked', 'resisted', 'escaped', 'pushed', 'prone', 'grappled'].includes(event.outcome)) {
          sparks.push({ id: target.actor.id, outcome: event.outcome, amount: reducedMotion ? .68 : Math.max(recoil, strength * .24), resist });
        }
        return true;
      });
      return { poses, sparks, active: clips.length > 0 };
    },
    clear() { clips = []; },
  };
}

function atTile(actor, point) {
  return point && actor.x === point.x && actor.y === point.y && (actor.altitude ?? null) === (point.altitude ?? null);
}

function usable(entry) {
  return Boolean(entry?.visible && entry.actor.hp !== 0 && !entry.visual.airborne && !entry.visual.climb && !entry.actor.lyingDown);
}

function yawToward(from, to, blend = 1) {
  const bearing = Math.atan2(to.x - from.x, from.z - to.z);
  const turn = bearing - from.yaw;
  return from.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
}

function leadGesture(verb, outcome, age, strength) {
  const pull = pulse(age, 140, 180, 360);
  const extend = pulse(age - 115, 150, 475, 810);
  if (verb === 'grapple') {
    return { gesture: { strength, right: [.25, .88, -.53 - .16 * extend], left: [-.25, .77, -.38], bend: .24, twist: -.13 }, effort: extend };
  }
  if (verb === 'push' || verb === 'prone') {
    const low = verb === 'prone' ? .14 : 0;
    const reach = -.18 + .26 * pull - .48 * extend;
    return { gesture: { strength, right: [.27, .87 - low, reach], left: [-.27, .89 - low, reach],
      bend: .28 * extend, crouch: (.07 + low * .45) * extend, twist: .13 * pull }, effort: extend };
  }
  if (verb === 'escape') {
    return { gesture: { strength, right: [.41, .79, -.22], left: [-.43, .75, -.12],
      bend: .20 * pull, twist: (outcome === 'escaped' ? -.42 : .29) * extend, headTilt: -.12 }, effort: extend };
  }
  return { gesture: { strength, right: [.43, .72, -.22], left: [-.36, .63, -.11], bend: .10 * pull }, effort: .35 * pull };
}

function responseGesture(event, strength, recoil) {
  const { outcome, verb } = event;
  const braced = outcome === 'resisted' || outcome === 'blocked' || outcome === 'held';
  if (verb === 'release' || outcome === 'escaped') {
    return { gesture: { strength, right: [.38, .71, -.04], left: [-.37, .71, -.04], bend: -.11 * recoil } };
  }
  const pushed = outcome === 'pushed' || outcome === 'prone';
  return { gesture: { strength, right: [.36, .85 + .20 * recoil, -.22], left: [-.34, .86 + .17 * recoil, -.20],
    crouch: braced ? .12 : .035, bend: (braced ? .18 : -.29) * recoil, headTilt: pushed ? .23 * recoil : 0 }, effort: .16 + .28 * recoil };
}

function sourceLabel({ verb, outcome }, contact) {
  if (verb === 'grapple') return contact ? (outcome === 'grappled' ? 'Grapple secured' : 'Grapple resisted') : 'Grappling';
  if (verb === 'push' || verb === 'prone') return 'Shove';
  if (verb === 'escape') return contact ? (outcome === 'escaped' ? 'Escaped' : 'Still grappled') : 'Breaking free';
  if (verb === 'drag') return 'Drag blocked';
  return 'Releasing';
}

function targetLabel({ verb, outcome }, contact) {
  if (verb === 'escape') return contact && outcome === 'escaped' ? 'Hold broken' : '';
  if (verb === 'release' || verb === 'drag') return '';
  if (!contact) return 'Bracing';
  return { resisted: 'Resisted', blocked: 'Push blocked', pushed: 'Pushed', prone: 'Knocked prone', grappled: 'Grappled' }[outcome];
}

function blendState(position, key, goal, now, reducedMotion) {
  const state = position[key] ??= { goal, from: goal, start: now };
  if (reducedMotion) {
    Object.assign(state, { goal, from: goal, start: now });
    return goal;
  }
  const amount = mix(state.from, state.goal, ease((now - state.start) / 330));
  if (state.goal !== goal) Object.assign(state, { goal, from: amount, start: now });
  return amount;
}

function availableHand(actor) {
  const weapon = actor.weaponId ?? actor.creatureVisual?.weaponId;
  return !actor.shieldId && weapon && weapon !== 'unarmed-strike' && !actor.weaponSheathed ? -1 : 1;
}

export function poseGrapples(displayed, moment, now, reducedMotion) {
  const pairs = new Map();
  for (const held of displayed.values()) {
    const holder = displayed.get(held.actor.grapple?.sourceId);
    if (!usable(holder) || !usable(held) || !held.actor.conditions?.includes('grappled')
      || holder.actor.conditions?.some(condition => BAD_CONDITIONS.includes(condition))
      || moment.poses.get(holder.actor.id)?.postponeGrip
      || Math.abs(holder.visual.floor - held.visual.floor) > 1) continue;
    pairs.set(holder.actor.id, { other: held, holding: true });
    pairs.set(held.actor.id, { other: holder, holding: false });
  }
  let active = false;
  const poses = new Map();
  for (const [id, entry] of displayed) {
    const { actor, visual, position } = entry;
    const transient = moment.poses.get(id);
    const pair = pairs.get(id);
    const proneGoal = Number(usable(entry) && actor.conditions?.includes('prone') === true
      && (!transient?.postponeProne || position.proneMotion?.goal === 1));
    const prone = blendState(position, 'proneMotion', proneGoal, now, reducedMotion);
    const hold = blendState(position, 'grappleMotion', Number(Boolean(pair)), now, reducedMotion);
    active ||= prone !== proneGoal || hold !== Number(Boolean(pair));
    let cue;
    if (pair && hold > 0) {
      const other = pair.other.visual;
      const face = !visual.moving || !pair.holding ? yawToward(visual, other, .78 * hold) : visual.yaw;
      const distance = Math.hypot(visual.x - other.x, visual.z - other.z);
      const side = availableHand(actor);
      const dragging = visual.moving || other.moving;
      const hand = [side * .20, .79, -.41];
      const reachHeight = pair.other.actor.conditions?.includes('prone') ? .32 : .67;
      const grasp = pair.holding && distance <= 1.20 + (gridWidth(actor) - 1) * .33 ? {
        side, blend: hold * .82,
        point: [mix(visual.x, other.x, .65), mix(visual.floor, other.floor, .65) + reachHeight * Math.sqrt(spaceWidth(pair.other.actor)),
          mix(visual.z, other.z, .65)],
      } : undefined;
      cue = {
        yaw: face, clasp: grasp, displaysWeapon: pair.holding && side === -1, effort: pair.holding ? .25 : .12,
        gesture: pair.holding ? { strength: hold, [side === 1 ? 'right' : 'left']: hand, bend: .22, crouch: dragging ? .075 : .055 }
          : { strength: hold, right: [.33, .75, -.26], left: [-.33, .74, -.24], crouch: .14, bend: dragging ? -.19 : .13 },
        label: pair.holding ? (dragging ? 'Dragging' : 'Holding') : (dragging ? 'Being dragged' : 'Grappled'),
      };
      position.lastGrappleGesture = cue.gesture;
    } else if (usable(entry) && !pair && hold > 0 && position.lastGrappleGesture) {
      // A disappearing partner leaves no anchor, name or facing to retain.
      cue = { gesture: { ...position.lastGrappleGesture, strength: hold } };
    } else if (!pair) delete position.lastGrappleGesture;
    if (transient?.gesture && usable(entry)) {
      if (cue && transient.fade < .33) cue = { ...transient, ...cue, label: transient.label || cue.label };
      else if (cue && transient.joinsGrapple) cue = { ...transient, clasp: cue.clasp, displaysWeapon: cue.displaysWeapon };
      else cue = transient;
    }
    if (cue || prone > 0) poses.set(id, { ...cue, prone, label: cue?.label || (proneGoal ? 'Prone' : '') });
  }
  return { poses, active };
}

export function drawManoeuvreCues(mesh, sparks, anchors) {
  for (const { id, outcome, amount, resist } of sparks) {
    const ground = anchors.get(id)?.ground;
    if (!ground || amount <= 0) continue;
    const [x, y, z] = ground;
    const tint = outcome === 'blocked' ? [.86, .45, .32] : resist ? [.52, .72, .76] : [.96, .78, .49];
    const radius = .37 + (1 - amount) * .20;
    mesh.ring(x, y + .03, z, radius, .027, [...tint, .72 * amount], 20);
  }
}
