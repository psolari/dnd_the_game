import { randomUUID } from 'node:crypto';
import { inspirationChoices, replaceInspiredDie, clearInspirationRoll } from './heroic-inspiration.mjs';

// Only one unfinished consequential review per actor. Existing voluntary
// opportunities expire when a new review begins; no effects are replayed.
export function hasPendingRollReview(state, actorId) {
  if (!actorId) return false;
  return (state.rollRequests ?? []).some(request => request.actorId === actorId && request.status === 'pending' && request.review)
    || state.actors.some(actor => actor.id === actorId && actor.shortRest?.status === 'pending' && actor.shortRest.pendingDie);
}
export function canReviewRoll(state, actor) {
  return Boolean(actor?.heroicInspiration === true && !actor.deathSaves?.dead && !hasPendingRollReview(state, actor.id));
}
export function beginRollReview(state, actor, roll, requireGame) {
  requireGame(canReviewRoll(state, actor), 'Heroic Inspiration is unavailable or another roll is awaiting a decision.', 409);
  requireGame(inspirationChoices(roll).length, 'This roll has no eligible dice.', 409);
  clearInspirationRoll(state, actor.id);
  return { id: randomUUID(), roll };
}
export function rollReviewView(review, { blind = false, canSpend = false } = {}) {
  if (!review) return undefined;
  return { id: review.id, blind, canSpend,
    ...(blind ? {} : { total: review.roll.total }),
    choices: inspirationChoices(review.roll).map(({ group, index, sides, face }) => ({
      group, index, sides, ...(blind ? {} : { face }),
    })),
  };
}
// The caller validates its context before this function and commits its
// result exactly once. Only the owning player can spend; the DM can keep.
export function resolveRollReview(review, actor, session, data, rules, requireGame) {
  requireGame(review && review.id === data.reviewId, 'That roll decision is no longer available.', 409);
  requireGame(['keep', 'reroll'].includes(data.decision), 'Choose keep or reroll.');
  if (data.decision === 'keep') return { roll: review.roll, spent: false };
  requireGame(session.role === 'player' && actor?.heroicInspiration === true && !actor.deathSaves?.dead,
    'Heroic Inspiration is unavailable.', 409);
  requireGame(!actor.inspirationAwardPending, 'Redirect or decline the additional award first.', 409);
  const choice = inspirationChoices(review.roll).find(die => die.group === data.group && die.index === data.index);
  requireGame(choice, 'Choose one eligible die.');
  const face = rules.rollDice('1d' + choice.sides).rolls[0];
  const roll = replaceInspiredDie(review.roll, choice, face);
  actor.heroicInspiration = false;
  return { roll, spent: true };
}
