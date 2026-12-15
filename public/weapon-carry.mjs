import { isVisualWeapon, resolveCreatureVisual } from './creature-appearance.mjs';

const HAND_HELD_MODELS = new Set([
  'humanoid', 'bandit', 'guard', 'caster', 'pirate', 'goblin', 'kobold', 'giant',
  'undead', 'construct', 'fiend', 'angel',
]);

export function carryWeaponId(actor, creatureVisual) {
  if (!actor) return null;
  if (actor.kind === 'player') return isVisualWeapon(actor.weaponId) ? actor.weaponId : null;
  const { model, weaponId } = creatureVisual ?? resolveCreatureVisual(actor);
  return HAND_HELD_MODELS.has(model) && weaponId ? weaponId : null;
}

export function drawsWeapon(attack) {
  return attack?.clip !== 'spell' && isVisualWeapon(attack?.event.weaponId);
}

export const WEAPON_CARRY_MS = 520;

function ease(progress) {
  const t = Math.min(1, Math.max(0, progress));
  return t * t * (3 - 2 * t);
}

export function weaponCarryBlend(pose, weaponId, sheathed, now, { reducedMotion, attacking } = {}) {
  if (!weaponId) {
    delete pose.weaponCarry;
    return { blend: 0, active: false };
  }
  const goal = Number(sheathed === true && !attacking);
  const motion = pose.weaponCarry;
  if (!motion || motion.weaponId !== weaponId || reducedMotion || attacking) {
    pose.weaponCarry = { weaponId, goal, from: goal, startedAt: now };
    return { blend: goal, active: false };
  }
  const progress = ease((now - motion.startedAt) / WEAPON_CARRY_MS);
  const blend = motion.from + (motion.goal - motion.from) * progress;
  if (goal !== motion.goal) Object.assign(motion, { goal, from: blend, startedAt: now });
  return { blend, active: blend !== goal };
}

// Small blades ride at the hip. Long or bulky equipment uses the back.
export function carriedWeaponMount(id) {
  const sheath = /(?:dagger|sword|rapier|scimitar|sickle|blade)$/.test(id);
  const hip = (sheath && !/greatsword$/.test(id)) || /(?:dart|sling|whip|handaxe|pistol)$/.test(id);
  if (hip) return { grip: [-.285, .60, .035], yaw: -2.78, pitch: -.57, sheath };
  return { grip: [.28, 1.06, .30], yaw: -1.41, pitch: -1.05, sheath };
}

export function weaponCarryPose(id, blend, idleHand, idleYaw, idlePitch) {
  const mount = carriedWeaponMount(id);
  const travel = ease(blend / .78);
  const reach = 1 - ease((blend - .78) / .22);
  const arc = Math.sin(travel * Math.PI);
  const clearance = mount.grip[0] < 0 ? [.036, .15, -.24] : [.22, .26, -.04];
  const weaponGrip = idleHand.map((value, axis) => value + (mount.grip[axis] - value) * travel + arc * clearance[axis]);
  const hand = weaponGrip.map((value, axis) => idleHand[axis] + (value - idleHand[axis]) * reach);
  const turn = mount.yaw - idleYaw;
  return {
    hand, weaponGrip, mount, secured: blend >= .78,
    yaw: idleYaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * travel,
    pitch: idlePitch + (mount.pitch - idlePitch) * travel,
  };
}
