import { randomUUID } from 'node:crypto';
import { parseDice } from '../public/dice-notation.mjs';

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
  if (full) return all.map(request => ({ ...request, available: Boolean(activeCharacter(state, request)) }));
  if (session.role !== 'player') return [];
  return all.filter(request => request.accountId === session.id && request.actorId === session.characterId)
    .map(request => {
      const { id, actorId, actorName, kind, label, advantage, status, createdAt, completedAt, dc, privateDc, result } = request;
      return { id, actorId, actorName, kind, label, advantage, status, createdAt, completedAt,
        ...(dc != null && !privateDc ? { dc } : {}),
        available: Boolean(activeCharacter(state, request)),
        ...(result ? { result: { total: result.total, rolls: result.rolls, modifier: result.modifier,
          ...(dc != null && !privateDc ? { passed: result.passed } : {}) } } : {}),
      };
    });
}

function prune(state) {
  const completed = state.rollRequests.filter(request => request.status !== 'pending');
  const discard = new Set(completed.slice(0, Math.max(0, completed.length - MAX_HISTORY)).map(request => request.id));
  state.rollRequests = state.rollRequests.filter(request => !discard.has(request.id));
}

// Inject the existing rules and game error/log helpers to avoid a circular game import.
export function createRollRequestActions({ rules, requireGame, tell, diceEvent }) {
  function requestSpec(data) {
    requireGame(['ability', 'skill', 'save', 'dice'].includes(data.kind), 'Choose a roll type.');
    const advantage = data.advantage ?? 'normal';
    requireGame(modes.includes(advantage), 'Choose a valid roll mode.');
    const dc = data.dc == null ? null : data.dc;
    requireGame(dc === null || (Number.isInteger(dc) && dc >= 1 && dc <= 40), 'Difficulty Class must be a whole number from 1 to 40.');
    requireGame(data.privateDc === undefined || typeof data.privateDc === 'boolean', 'Choose whether the Difficulty Class is private.');
    const shared = { kind: data.kind, advantage, dc, privateDc: data.privateDc !== false };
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
    const targets = ids.map(actorId => {
      const actor = state.actors.find(candidate => candidate.id === actorId && candidate.kind === 'player');
      const account = Object.values(state.playerAccounts ?? {}).find(candidate => !candidate.removed && candidate.characterId === actorId);
      requireGame(actor && account, 'A selected player character is unavailable.', 409);
      return { actorId, actorName: actor.name, accountId: account.id };
    });
    const existing = state.rollRequests ?? [];
    requireGame(existing.filter(request => request.status === 'pending').length + targets.length <= MAX_PENDING,
      'Too many pending rolls. Resolve or cancel some first.', 409);
    const createdAt = Date.now();
    const requests = targets.map(target => ({ ...spec, ...target, id: randomUUID(), status: 'pending', createdAt }));
    state.rollRequests = [...existing, ...requests];
    prune(state);
  }

  function cancelRollRequest(state, session, data) {
    requireGame(session.role === 'dm', 'Only the Dungeon Master can cancel a requested roll.', 403);
    const request = lookup(state, data.requestId);
    requireGame(request, 'That roll request is unavailable.', 404);
    requireGame(request.status === 'pending', 'That roll request is no longer pending.', 409);
    request.status = 'cancelled';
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
    // All roll parameters come from the persisted DM request, not the player's submission.
    const roll = request.kind === 'dice' ? rules.rollDice(request.notation)
      : rules.abilityCheck(actor, { ability: request.ability, skill: request.skill,
        save: request.kind === 'save', advantage: request.advantage });
    const passed = request.dc == null ? undefined : roll.total >= request.dc;
    request.result = { total: roll.total, rolls: roll.rolls, modifier: roll.modifier,
      ...(passed === undefined ? {} : { passed }) };
    request.status = 'resolved';
    request.completedAt = Date.now();
    // Private-to-account logs are visible to the recipient and full DM view only.
    // A private DC must not leak via the dice animation, summary, log or success flag.
    const disclose = request.dc != null && !request.privateDc;
    const summary = disclose ? 'DC ' + request.dc + ' · ' + (passed ? 'Success' : 'Failure') : undefined;
    const message = actor.name + ' rolls ' + request.label + ': ' + roll.total
      + (summary ? ' · ' + summary : '') + ' [' + roll.rolls.join(', ') + ']';
    tell(state, message, 'dice', request.accountId,
      diceEvent(actor.name + ' · ' + request.label, roll, {
        summary, outcome: disclose ? (passed ? 'success' : 'failure') : undefined,
      }));
    prune(state);
  }

  return { dm: { requestRoll, cancelRollRequest }, player: { answerRollRequest } };
}
