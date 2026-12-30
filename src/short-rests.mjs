import { randomUUID } from 'node:crypto';
import { recoverClassFeatures } from '../public/class-features.mjs';
import { canReviewRoll, beginRollReview, resolveRollReview, rollReviewView } from './roll-reviews.mjs';

// Derive maximums from class levels. Preserve the aggregate counter used by
// older sheets; legacy spent dice are assigned in class order, never refunded.
export function hitDicePools(actor, classes) {
  const limits = new Map();
  const levels = actor.classLevels?.length ? actor.classLevels : [{ classId: actor.classId, level: actor.level }];
  for (const { classId, level } of levels) {
    const sides = classes.find(entry => entry.id === classId)?.hitDie;
    if ([6, 8, 10, 12].includes(sides) && Number.isInteger(level) && level > 0) {
      limits.set(sides, (limits.get(sides) ?? 0) + level);
    }
  }
  const total = [...limits.values()].reduce((sum, value) => sum + value, 0);
  const count = value => Number.isInteger(value) ? Math.max(0, value) : 0;
  const used = new Map([...limits].map(([sides, max]) => [sides, Math.min(max, count(actor.hitDiceSpentBySize?.[sides]))]));
  const known = [...used.values()].reduce((sum, value) => sum + value, 0);
  const target = Math.min(total, actor.hitDiceUsed == null ? known : count(actor.hitDiceUsed));
  let delta = target - known;
  for (const [sides, max] of limits) {
    if (delta <= 0) break;
    const add = Math.min(delta, max - used.get(sides));
    used.set(sides, used.get(sides) + add);
    delta -= add;
  }
  for (const sides of [...limits.keys()].reverse()) {
    if (delta >= 0) break;
    const remove = Math.min(-delta, used.get(sides));
    used.set(sides, used.get(sides) - remove);
    delta += remove;
  }
  return [...limits].map(([sides, max]) => ({ sides, max, spent: used.get(sides), remaining: max - used.get(sides) }));
}

export function reconcileHitDice(actor, classes) {
  const pools = hitDicePools(actor, classes);
  actor.hitDiceSpentBySize = Object.fromEntries(pools.map(pool => [pool.sides, pool.spent]));
  actor.hitDiceUsed = pools.reduce((sum, pool) => sum + pool.spent, 0);
  return pools;
}

export function interruptShortRest(actor) {
  if (actor.shortRest?.status === 'pending') {
    actor.shortRest.status = 'cancelled';
    delete actor.shortRest.pendingDie;
    return true;
  }
  return false;
}

function accountFor(state, actor) {
  return Object.values(state.playerAccounts ?? {}).find(account => !account.removed && account.characterId === actor.id);
}

function blockedReason(state, actor, encounterAt) {
  if (!actor || actor.kind !== 'player') return 'Choose an active player character.';
  if (actor.hp <= 0 || actor.deathSaves?.dead) return 'At least 1 HP is required to take a short rest.';
  if (encounterAt(state, actor.mapId)) return 'End combat before taking a short rest.';
  if (state.maps.find(map => map.id === actor.mapId)?.travel?.startedAt != null) return 'Pause travel before taking a short rest.';
  return null;
}

export function shortRestView(state, session, full, rules, encounterAt) {
  if (!full && session.role !== 'player') return [];
  return state.actors.filter(actor => actor.kind === 'player' && (full || actor.id === session.characterId))
    .filter(actor => full ? accountFor(state, actor) : accountFor(state, actor)?.id === session.id)
    .map(actor => ({
      actorId: actor.id, name: actor.name, hp: actor.hp, maxHp: actor.maxHp,
      pools: hitDicePools(actor, rules.catalog.classes), blocked: blockedReason(state, actor, encounterAt),
      ...(actor.shortRest ? { rest: { id: actor.shortRest.id, status: actor.shortRest.status, spent: actor.shortRest.spent, healed: actor.shortRest.healed } } : {}),
      canReview: canReviewRoll(state, actor),
      ...(actor.shortRest?.pendingDie ? { review: rollReviewView(actor.shortRest.pendingDie, { canSpend: actor.heroicInspiration === true && !actor.inspirationAwardPending }) } : {}),
      ...(actor.pactMagic ? { pact: { current: actor.pactMagic.current, max: actor.pactMagic.max } } : {}),
      resources: (actor.resources ?? []).filter(resource => ['all', 'one'].includes(resource.shortRestRecovery))
        .map(({ name, current, max, shortRestRecovery }) => ({ name, current, max, shortRestRecovery })),
    }));
}

export function createShortRestActions({ rules, requireGame, encounterAt, tell, diceEvent }) {
  function eligible(state, actor) {
    const reason = blockedReason(state, actor, encounterAt);
    requireGame(!reason, reason, 409);
  }

  function grantShortRest(state, session, data) {
    requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master can grant a short rest.', 403);
    requireGame(Array.isArray(data.actorIds) && data.actorIds.length > 0 && data.actorIds.length <= 128, 'Select characters to rest.');
    const ids = [...new Set(data.actorIds)];
    const actors = ids.map(id => {
      const actor = state.actors.find(candidate => candidate.id === id && candidate.kind === 'player');
      requireGame(actor && accountFor(state, actor), 'A selected character is unavailable.', 409);
      eligible(state, actor);
      requireGame(actor.shortRest?.status !== 'pending', 'A selected character already has a pending rest.', 409);
      return actor;
    });
    for (const actor of actors) {
      delete actor.rage;
      delete actor.bardicInspiration;
      actor.shortRest = { id: randomUUID(), status: 'pending', spent: 0, healed: 0 };
      tell(state, actor.name + ' is granted a short rest.', 'system', accountFor(state, actor).id);
    }
  }

  function startShortRest(state, session, data) {
    requireGame(session.role === 'player' && session.characterId === data.actorId, 'You can only rest your own character.', 403);
    const actor = state.actors.find(candidate => candidate.id === session.characterId && candidate.kind === 'player');
    requireGame(actor && accountFor(state, actor)?.id === session.id, 'Your character is unavailable.', 409);
    eligible(state, actor);
    requireGame(actor.shortRest?.status !== 'pending', 'You already have a pending rest.', 409);
    delete actor.rage;
    delete actor.bardicInspiration;
    actor.shortRest = { id: randomUUID(), status: 'pending', spent: 0, healed: 0 };
    tell(state, actor.name + ' begins a short rest.', 'system', session.id);
  }

  function ownRest(state, session, data) {
    requireGame(session.role === 'player' && session.characterId === data.actorId, 'You can only rest your own character.', 403);
    const actor = state.actors.find(candidate => candidate.id === session.characterId && candidate.kind === 'player');
    requireGame(actor && accountFor(state, actor)?.id === session.id, 'Your character is unavailable.', 409);
    requireGame(actor.shortRest && actor.shortRest.id === data.restId && actor.shortRest.status === 'pending', 'That short rest is no longer pending.', 409);
    eligible(state, actor);
    // A retry or two simultaneous clicks must not expend an extra die.
    requireGame(data.expectedSpent === actor.shortRest.spent, 'The rest has changed. Refresh and try again.', 409);
    return actor;
  }

  function spendShortRestDie(state, session, data) {
    const actor = ownRest(state, session, data);
    requireGame(!actor.shortRest.pendingDie, 'Resolve the pending Hit Die first.', 409);
    if (data.reviewInspiration === true) requireGame(canReviewRoll(state, actor), 'Heroic Inspiration is unavailable for review.', 409);
    const pool = hitDicePools(actor, rules.catalog.classes).find(entry => entry.sides === data.sides);
    requireGame(pool && pool.remaining > 0, 'No Hit Dice of that size remain.', 409);
    requireGame(actor.hp < actor.maxHp, 'Your Hit Points are already full.', 409);
    const modifier = rules.abilityModifier(actor.abilities?.con);
    const notation = '1d' + pool.sides + (modifier > 0 ? '+' + modifier : modifier < 0 ? String(modifier) : '');
    const roll = rules.rollDice(notation);
    const review = data.reviewInspiration === true ? beginRollReview(state, actor, roll, requireGame) : null;
    reconcileHitDice(actor, rules.catalog.classes);
    actor.hitDiceSpentBySize[pool.sides]++;
    actor.hitDiceUsed++;
    actor.shortRest.spent++;
    if (review) { actor.shortRest.pendingDie = { ...review, sides: pool.sides }; return; }
    applyHitDie(state, actor, pool.sides, roll);
  }

  function applyHitDie(state, actor, sides, roll, spent = false) {
    const healed = Math.max(0, Math.min(actor.maxHp - actor.hp, Math.max(1, roll.total)));
    actor.hp += healed;
    actor.shortRest.healed += healed;
    tell(state, actor.name + ' spends a d' + sides + ' Hit Die' + (spent ? ' with Heroic Inspiration' : '') + ' and regains ' + healed + ' HP.',
      'dice', accountFor(state, actor)?.id, diceEvent(actor.name + ' · Hit Die', roll, { summary: '+' + healed + ' HP' }));
  }

  function decideShortRestDie(state, session, data) {
    const actor = session.role === 'dm' ? state.actors.find(candidate => candidate.kind === 'player' && candidate.id === data.actorId)
      : ownRest(state, session, data);
    requireGame(actor?.shortRest?.status === 'pending' && actor.shortRest.id === data.restId && actor.shortRest.pendingDie,
      'That Hit Die is no longer awaiting a decision.', 409);
    requireGame(accountFor(state, actor), 'This character is unavailable.', 409);
    eligible(state, actor);
    const review = actor.shortRest.pendingDie;
    const { roll, spent } = resolveRollReview(review, actor, session, data, rules, requireGame);
    delete actor.shortRest.pendingDie;
    applyHitDie(state, actor, review.sides, roll, spent);
  }

  function finishShortRest(state, session, data) {
    const actor = ownRest(state, session, data);
    requireGame(!actor.shortRest.pendingDie, 'Resolve the pending Hit Die first.', 409);
    recoverClassFeatures(actor);
    if (actor.pactMagic) actor.pactMagic.current = actor.pactMagic.max;
    for (const resource of actor.resources ?? []) {
      if (resource.shortRestRecovery === 'all') resource.current = resource.max;
      else if (resource.shortRestRecovery === 'one') resource.current = Math.min(resource.max, resource.current + 1);
    }
    actor.shortRest.status = 'completed';
    tell(state, actor.name + ' completes a short rest · ' + actor.shortRest.healed + ' HP recovered.', 'system', session.id);
  }

  function cancelShortRest(state, session, data) {
    requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master can cancel a short rest.', 403);
    const actor = state.actors.find(candidate => candidate.id === data.actorId && candidate.kind === 'player');
    requireGame(actor?.shortRest && actor.shortRest.id === data.restId && actor.shortRest.status === 'pending', 'That short rest is no longer pending.', 409);
    interruptShortRest(actor);
    tell(state, actor.name + ' ends the short rest without further recovery.', 'system', accountFor(state, actor)?.id ?? session.id);
  }

  function endOwnShortRest(state, session, data) {
    const actor = ownRest(state, session, data);
    interruptShortRest(actor);
    tell(state, actor.name + ' ends the short rest without further recovery.', 'system', session.id);
  }
  return { dm: { grantShortRest, cancelShortRest }, player: { startShortRest, endOwnShortRest, spendShortRestDie, finishShortRest, decideShortRestDie } };
}
