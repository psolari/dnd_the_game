import { randomUUID } from 'node:crypto';
import { hasBardicInspiration, addBardicDie } from '../public/class-features.mjs';
const bardicEligible = (request, actor) => request.kind !== 'dice' && request.dc != null && !request.privateDc && !request.secretResult && hasBardicInspiration(actor);
const bardicPending = (request, actor, roll) => bardicEligible(request, actor) && roll.total < request.dc;
import { parseDice } from '../public/dice-notation.mjs';
import { requestGroupIndex, pruneRollRequests } from './group-checks.mjs';
import { canReviewRoll, beginRollReview, rollReviewView, resolveRollReview } from './roll-reviews.mjs';

const MAX_PENDING = 100;
const MAX_HISTORY = 100;
const modes = ['normal', 'advantage', 'disadvantage'];

function activeCharacter(state, request) {
  const account = state.playerAccounts?.[request.accountId];
  if (!account || account.removed || account.characterId !== request.actorId) return undefined;
  return state.actors.find(actor => actor.id === request.actorId && actor.kind === 'player');
}

// Project only the intended recipient's requests, never the private DC or outcome.
// The DM's player preview deliberately has no request controls.
export function rollRequestView(state, session, full) {
  const all = state.rollRequests ?? [];
  const groups = requestGroupIndex(state);
  if (full) return all.map(request => ({ ...request, available: Boolean(activeCharacter(state, request)),
    ...(groups.has(request.groupId) ? { group: groups.get(request.groupId).summary } : {}) }));
  if (session.role !== 'player') return [];
  return all.filter(request => request.accountId === session.id && request.actorId === session.characterId)
    .map(request => {
      const { id, actorId, actorName, kind, label, advantage, status, createdAt, completedAt, dc, privateDc, result, secretResult, resultRevealed } = request;
      const group = groups.get(request.groupId)?.summary;
      const actor = activeCharacter(state, request);
      return { id, actorId, actorName, kind, label, advantage, status, createdAt, completedAt,
        ...(group ? { groupRequest: true, ...(group.sharedOutcome ? { groupOutcome: group.sharedOutcome } : {}) } : {}),
        ...(dc != null && !privateDc ? { dc } : {}),
        available: Boolean(actor),
        ...(status === 'pending' && !request.review && (canReviewRoll(state, actor) || bardicEligible(request, actor)) ? { canReview: true } : {}),
        ...(request.review?.bardic ? { review: { id: request.review.id, total: request.review.roll.total, bardic: request.review.sides, canBardic: hasBardicInspiration(actor) && actor.bardicInspiration.id === request.review.grantId, choices: [] } } : request.review ? { review: rollReviewView(request.review, { blind: secretResult === true,
          canSpend: actor?.heroicInspiration === true && !actor.inspirationAwardPending && !actor.deathSaves?.dead }) } : {}),
        ...(secretResult === true ? { secretResult: true, resultRevealed: resultRevealed === true } : {}),
        ...(result && (secretResult !== true || resultRevealed === true) ? { result: { total: result.total, rolls: result.rolls, modifier: result.modifier,
          ...(result.bardicBonus ? { bardicBonus: result.bardicBonus } : {}),
          ...(dc != null && !privateDc ? { passed: result.passed } : {}) } } : {}),
      };
    });
}

function prune(state) {
  pruneRollRequests(state, MAX_HISTORY);
}

// Inject the existing rules and game error/log helpers to avoid a circular game import.
export function createRollRequestActions({ rules, requireGame, tell, diceEvent, bardicSpendVisual }) {
  function requestSpec(data) {
    requireGame(['ability', 'skill', 'save', 'dice'].includes(data.kind), 'Choose a roll type.');
    const advantage = data.advantage ?? 'normal';
    requireGame(modes.includes(advantage), 'Choose a valid roll mode.');
    const dc = data.dc == null ? null : data.dc;
    requireGame(dc === null || (Number.isInteger(dc) && dc >= 1 && dc <= 40), 'Difficulty Class must be a whole number from 1 to 40.');
    requireGame(data.privateDc === undefined || typeof data.privateDc === 'boolean', 'Choose whether the Difficulty Class is private.');
    requireGame(data.secretResult === undefined || typeof data.secretResult === 'boolean', 'Choose who can see the result.');
    const shared = { kind: data.kind, advantage, dc, privateDc: data.privateDc !== false,
      ...(data.secretResult === true ? { secretResult: true } : {}) };
    if (data.kind === 'dice') {
      requireGame(advantage === 'normal', 'Custom dice use normal rolls; use an ability, skill or save for advantage.');
      const parsed = parseDice(data.notation);
      requireGame(parsed.dice.length > 0, 'Enter a dice expression with at least one die.');
      return { ...shared, notation: parsed.expression, label: parsed.expression };
    }
    const skill = data.kind === 'skill';
    const entries = skill ? rules.catalog.skills : rules.catalog.abilities;
    const entry = entries.find(candidate => candidate.id === (skill ? data.skill : data.ability));
    requireGame(entry, 'Choose a valid ability or skill.');
    return { ...shared, ...(skill ? { skill: entry.id } : { ability: entry.id }),
      label: entry.name + (data.kind === 'save' ? ' saving throw' : ' check') };
  }

  function lookup(state, id) {
    return (state.rollRequests ?? []).find(request => request.id === id);
  }

  function requestRoll(state, session, data) {
    requireGame(session.role === 'dm', 'Only the Dungeon Master can request rolls.', 403);
    const spec = requestSpec(data);
    requireGame(Array.isArray(data.actorIds) && data.actorIds.length > 0 && data.actorIds.length <= 128,
      'Select at least one player character.');
    const ids = [...new Set(data.actorIds)];
    requireGame(ids.every(id => typeof id === 'string'), 'Choose valid player characters.');
    requireGame(data.groupCheck === undefined || typeof data.groupCheck === 'boolean', 'Choose whether to calculate a group outcome.');
    if (data.groupCheck === true) {
      requireGame(ids.length > 1, 'A group ability check needs at least two characters.');
      requireGame(['ability', 'skill'].includes(spec.kind) && spec.dc != null, 'A group ability check needs an ability or skill check and a DC.');
    }
    const targets = ids.map(actorId => {
      const actor = state.actors.find(candidate => candidate.id === actorId && candidate.kind === 'player');
      const account = Object.values(state.playerAccounts ?? {}).find(candidate => !candidate.removed && candidate.characterId === actorId);
      requireGame(actor && account, 'A selected player character is unavailable.', 409);
      return { actorId, actorName: actor.name, accountId: account.id };
    });
    const existing = state.rollRequests ?? [];
    requireGame(existing.filter(request => request.status === 'pending').length + targets.length <= MAX_PENDING,
      'Too many pending rolls. Resolve or cancel some first.', 409);
    const groups = requestGroupIndex(state);
    const activeCount = existing.filter(request => request.status === 'pending' || groups.get(request.groupId)?.summary.pending).length;
    requireGame(activeCount + targets.length <= 200, 'Too many active roll requests. Finish or cancel outstanding groups first.', 409);
    const createdAt = Date.now();
    const group = targets.length > 1 ? { id: randomUUID(), groupCheck: data.groupCheck === true } : null;
    if (group) (state.rollGroups ??= []).push(group);
    const requests = targets.map(target => ({ ...spec, ...target, id: randomUUID(), status: 'pending', createdAt,
      ...(group ? { groupId: group.id } : {}) }));
    state.rollRequests = [...existing, ...requests];
    prune(state);
  }

  function cancelRollRequest(state, session, data) {
    requireGame(session.role === 'dm', 'Only the Dungeon Master can cancel a requested roll.', 403);
    const request = lookup(state, data.requestId);
    requireGame(request, 'That roll request is unavailable.', 404);
    requireGame(request.status === 'pending', 'That roll request is no longer pending.', 409);
    request.status = 'cancelled';
    delete request.review;
    request.completedAt = Date.now();
    prune(state);
  }

  function answerRollRequest(state, session, data) {
    const request = lookup(state, data.requestId);
    requireGame(session.role === 'player' && request && request.accountId === session.id && request.actorId === session.characterId,
      'That roll request is unavailable to you.', 403);
    requireGame(request.status === 'pending', 'That roll request is no longer pending.', 409);
    const actor = activeCharacter(state, request);
    requireGame(actor, 'This character is not currently in play.', 409);
    requireGame(!request.review, 'That roll is awaiting an Inspiration decision.', 409);
    if (data.reviewInspiration === true) requireGame(canReviewRoll(state, actor) || bardicEligible(request, actor), 'Heroic Inspiration is not available for review.', 409);
    // All roll parameters come from the persisted DM request, not the player's submission.
    const roll = request.kind === 'dice' ? rules.rollDice(request.notation)
      : rules.abilityCheck(actor, { ability: request.ability, skill: request.skill,
        save: request.kind === 'save', advantage: request.advantage });
    if (data.reviewInspiration === true && canReviewRoll(state, actor)) {
      request.review = beginRollReview(state, actor, roll, requireGame);
      return;
    }
    if (bardicPending(request, actor, roll)) {
      request.review = { id: randomUUID(), roll, bardic: true, sides: actor.bardicInspiration.sides, grantId: actor.bardicInspiration.id };
      return;
    }
    completeRequest(state, request, roll, actor.name);
  }

  function decideRequestedRoll(state, session, data) {
    const request = lookup(state, data.requestId);
    requireGame(request && (session.role === 'dm' || (session.role === 'player'
      && request.accountId === session.id && request.actorId === session.characterId)), 'That roll request is unavailable to you.', 403);
    requireGame(request.status === 'pending' && request.review, 'That roll is no longer awaiting a decision.', 409);
    const actor = activeCharacter(state, request);
    requireGame(session.role === 'dm' || actor, 'This character is not currently in play.', 409);
    if (request.review.bardic) {
      const review = request.review;
      requireGame(review.id === data.reviewId && ['keep','bardic'].includes(data.decision), 'That roll decision is unavailable.', 409);
      let roll = review.roll;
      if (data.decision === 'bardic') {
        requireGame(session.role === 'player' && bardicEligible(request, actor) && actor.bardicInspiration.id === review.grantId, 'Bardic Inspiration is unavailable.', 409);
        roll = addBardicDie(roll, rules.rollDice('1d' + review.sides).total, review.sides);
        delete actor.bardicInspiration;
        bardicSpendVisual?.(state, actor, session.id);
      }
      delete request.review;
      completeRequest(state, request, roll, actor?.name ?? request.actorName, Boolean(review.spent));
      return;
    }
    const { roll, spent } = resolveRollReview(request.review, actor, session, data, rules, requireGame);
    if (bardicPending(request, actor, roll)) {
      request.review = { id: randomUUID(), roll, bardic: true, sides: actor.bardicInspiration.sides, grantId: actor.bardicInspiration.id, spent };
      return;
    }
    delete request.review;
    completeRequest(state, request, roll, actor?.name ?? request.actorName, spent);
  }

  function completeRequest(state, request, roll, actorName, spent = false) {
    const passed = request.dc == null ? undefined : roll.total >= request.dc;
    request.result = { total: roll.total, rolls: roll.rolls, modifier: roll.modifier,
      ...(roll.bardicBonus ? { bardicBonus: roll.bardicBonus } : {}),
      ...(passed === undefined ? {} : { passed }) };
    request.status = 'resolved';
    request.completedAt = Date.now();
    // Keep original dice for an optional reveal. The player projection excludes these.
    if (request.secretResult === true) {
      request.resultDice = roll.diceGroups;
      request.resultActorName = actorName;
    }
    if (spent) request.inspirationSpent = true;
    publishResult(state, request, roll, actorName, { dmOnly: request.secretResult === true });
    prune(state);
  }

  function publishResult(state, request, roll, actorName, { dmOnly = false, revealed = false } = {}) {
    const disclose = request.dc != null && (dmOnly || !request.privateDc);
    const passed = request.result.passed;
    const summary = disclose ? 'DC ' + request.dc + ' · ' + (passed ? 'Success' : 'Failure') : undefined;
    const message = (revealed ? 'DM reveals: ' : '') + actorName + ' rolls ' + request.label + ': ' + roll.total
      + (summary ? ' · ' + summary : '') + ' [' + roll.rolls.join(', ') + ']';
    const entry = tell(state, message, 'dice', dmOnly ? null : request.accountId,
      diceEvent(actorName + ' · ' + request.label, roll, {
        summary, outcome: disclose ? (passed ? 'success' : 'failure') : undefined,
      }));
    if (dmOnly) entry.dmOnly = true;
  }

  function revealRequestedRoll(state, session, data) {
    requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master can reveal a requested roll.', 403);
    const request = lookup(state, data.requestId);
    requireGame(request && request.secretResult === true && request.status === 'resolved'
      && request.result && request.resultDice, 'That blind roll is unavailable.', 404);
    requireGame(request.resultRevealed !== true, 'That roll has already been revealed.', 409);
    request.resultRevealed = true;
    // Reveal to the original account only, still respecting privateDc.
    publishResult(state, request, { ...request.result, diceGroups: request.resultDice },
      request.resultActorName ?? request.actorName, { revealed: true });
  }

  function finishedGroup(state, session, data) {
    requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master can decide group outcomes.', 403);
    const entry = requestGroupIndex(state).get(data.groupId);
    requireGame(entry, 'That group request is unavailable.', 404);
    requireGame(entry.summary.pending === 0, 'Finish or cancel all outstanding rolls first.', 409);
    return entry;
  }

  function adjudicateGroupRoll(state, session, data) {
    const entry = finishedGroup(state, session, data);
    requireGame(['success', 'failure', 'automatic'].includes(data.outcome), 'Choose a valid group outcome.');
    entry.group.override = data.outcome === 'automatic' ? null : data.outcome;
  }

  function shareGroupRoll(state, session, data) {
    const entry = finishedGroup(state, session, data);
    requireGame(entry.summary.outcome, 'Decide the group outcome first.', 409);
    requireGame(entry.group.sharedOutcome !== entry.summary.outcome, 'This outcome has already been shared.', 409);
    // Explicitly share only the collective result with the original recipients.
    // Never reveal DCs, faces, individual outcomes, counts or other players' requests.
    entry.group.sharedOutcome = entry.summary.outcome;
  }

  return { dm: { requestRoll, cancelRollRequest, revealRequestedRoll, adjudicateGroupRoll, shareGroupRoll }, player: { answerRollRequest, decideRequestedRoll } };
}
