import { randomUUID, createHash } from 'node:crypto';
import { withGameplayDice } from './gameplay-dice.mjs';
import { inspirationChoices, replaceInspiredDie, clearInspirationRoll } from './heroic-inspiration.mjs';
import { hasPendingRollReview } from './roll-reviews.mjs';
import { hasBardicInspiration } from '../public/class-features.mjs';

const ACTIONS = new Set(['attack', 'attackObject', 'shiftObject', 'jump', 'cast', 'resolveReaction', 'deathSave', 'startCombat', 'setCharacterPresence',
  'move', 'step', 'fly', 'moveCompanion', 'endTurn', 'standFromSeat', 'approachObject', 'approachPartyMember', 'hide', 'searchObjects', 'interactObject', 'useItem', 'useClassFeature', 'check', 'unarmedControl', 'escapeGrapple', 'escapeWeb', 'applyHazard', 'releaseEnvironmentalAttack', 'traverseRope', 'rotateMechanism', 'advanceTriggers', 'updateObject', 'resolveReady']);
const character = (state, id) => state.actors.find(actor => actor.id === id) ?? (state.outOfPlay ?? []).find(actor => actor.id === id);
const accountFor = (state, actorId) => Object.values(state.playerAccounts ?? {}).find(account => !account.removed && account.characterId === actorId);
const eligible = (state, actor) => actor?.kind === 'player' && actor.reviewGameplayDice === true
  && actor.heroicInspiration === true && !actor.deathSaves?.dead && accountFor(state, actor.id)
  && !hasPendingRollReview(state, actor.id);
class SuspendRoll extends Error {}

// Browser joins, chat, network revisions and extra-award redirection can
// occur during review. Geometry, HP, inventory, turns and light changes
// cannot silently alter the original action's meaning.
function contextDigest(state) {
  const actorData = ({ heroicInspiration, inspirationAwardPending, partyFollow, ...actor }) => actor;
  return createHash('sha256').update(JSON.stringify([state.mapId, state.maps,
    state.actors.map(actorData), (state.outOfPlay ?? []).map(actorData), state.encounters, state.combat, state.spellAreas ?? []])).digest('hex');
}

export function gameplayReviewView(state, session, full) {
  const pending = state.gameplayRollReview;
  if (!pending) return null;
  const row = pending.tape.at(-1);
  const owner = session.role === 'player' && session.id === row.accountId && session.characterId === row.actorId;
  const actor = character(state, row.actorId);
  if (!full && !owner) return { waiting: true };
  if (row.saveChoice) return { waiting:true, id:pending.id, decisionId:row.id, saveChoice:true, label:row.label, ...(full?{director:true,actorName:actor?.name??'Player'}:{}) };
  return { waiting: true, id: pending.id, decisionId: row.id, ...(full ? { actorName: actor?.name ?? 'Player', director: true } : {}),
    label: row.label, total: row.bardic ? row.testTotal : row.roll.total, choices: row.bardic ? [] : inspirationChoices(row.roll),
    ...(row.bardic ? { bardic: row.sides, canBardic: owner && hasBardicInspiration(actor) && actor.bardicInspiration.id === row.grantId } : {}),
    canSpend: owner && actor?.heroicInspiration === true && !actor.inspirationAwardPending && !actor.deathSaves?.dead };
}

function originalSeat(draft, pending, requireGame) {
  if (pending.seat.role === 'dm') return { ...pending.seat };
  const account = draft.playerAccounts?.[pending.seat.id];
  requireGame(account && !account.removed && account.characterId === pending.seat.characterId,
    'The original character is no longer available. Ask the DM to cancel this action.', 409);
  return account;
}

// Execute against a disposable draft, never the live state. The tape stores
// every generated roll (including NPC rolls) until the next decision. A
// subsequent pass consumes recorded results instead of drawing random dice
// again. Only the final uninterrupted draft is committed, exactly once.
function attempt(state, pending, { execute, requireGame, tell, bardicSpendVisual }) {
  const draft = structuredClone(state);
  delete draft.gameplayRollReview;
  for (const { actorId, follow } of pending.cancelledFollows ?? []) {
    const actor = character(draft, actorId);
    if (actor) actor.partyFollow = structuredClone(follow);
  }
  // Publishing a pending decision increments the network revision, not the
  // geometry the original area-spell confirmation referred to.
  const currentRevision = state.revision;
  draft.revision = pending.revision;
  const seat = originalSeat(draft, pending, requireGame);
  let cursor = 0;
  const tape = pending.tape;
  const replayLength = tape.length;
  try {
    const changed = withGameplayDice((roller, label, signature, generate) => {
      const actorId = roller?.id ?? null;
      const key = JSON.stringify([actorId, signature]);
      const row = tape[cursor++];
      const actor = draft.actors.find(candidate => candidate.id === actorId);
      if (row) {
        requireGame(row.key === key && row.decision !== 'pending', 'The pending action no longer matches its recorded dice. Ask the DM to cancel it.', 409);
        if (row.decision === 'bardic') {
          requireGame(hasBardicInspiration(actor) && actor.bardicInspiration.id === row.grantId, 'Bardic Inspiration is no longer available. Ask the DM to cancel.', 409);
          // Consume the canonical actor, even if the rule engine was passed a defense-adjusted copy.
          delete actor.bardicInspiration;
        }
        if (row.decision === 'reroll') {
          requireGame(actor?.heroicInspiration === true && !actor.inspirationAwardPending, 'Inspiration is no longer available. Ask the DM to cancel.', 409);
          actor.heroicInspiration = false;
          clearInspirationRoll(draft, actor.id);
        }
        return structuredClone(row.roll);
      }
      requireGame(tape.length < 2048, 'Too many rolls in this action.', 409);
      const roll = generate();
      const record = { key, actorId, roll: structuredClone(roll), decision: 'keep' };
      tape.push(record);
      const saveChoice = signature[0] === 'grapple-save-choice' && accountFor(draft,actorId);
      const bardic = signature[0] === 'bardic' && hasBardicInspiration(actor) && accountFor(draft, actorId) && !hasPendingRollReview(draft, actorId);
      // Sheet checks retain the existing voluntary Heroic review rather than opening a second prompt.
      if (saveChoice || bardic || (pending.data.type !== 'check' && eligible(draft, actor) && inspirationChoices(roll).length)) {
        if (saveChoice) record.saveChoice = true;
        if (bardic) Object.assign(record, { bardic: true, grantId: signature[1], sides: signature[2], testTotal: signature[3] });
        record.id = randomUUID();
        record.accountId = accountFor(draft, actorId).id;
        record.label = label;
        record.decision = 'pending';
        throw new SuspendRoll();
      }
      return roll;
    }, pending.startedAt, () => execute(draft, seat, pending.data));
    requireGame(cursor >= replayLength, 'The pending action changed before resolution. Ask the DM to cancel.', 409);
    if (changed === false) {
      requireGame(!replayLength, 'The pending action is no longer valid. Ask the DM to cancel it.', 409);
      return false;
    }
    for (const { actorId } of pending.cancelledFollows ?? []) {
      const actor = character(draft, actorId);
      if (actor) delete actor.partyFollow;
    }
    draft.revision = currentRevision;
    for (const row of tape.filter(entry => entry.decision === 'reroll')) {
      if (row.replacement && tell) {
        const { sides, before, after } = row.replacement;
        tell(draft, 'Heroic Inspiration spent: d' + sides + ' ' + before + ' → ' + after + '.', 'system', row.accountId).playerPrivateRoll = true;
      }
    }
    for (const row of tape.filter(entry => entry.decision === 'bardic')) {
      bardicSpendVisual?.(draft, character(draft, row.actorId), row.accountId);
    }
    // Never commit a partial action. Preserve object identity of the campaign
    // root so the existing HTTP save/publish transaction continues to work.
    for (const key of Object.keys(state)) if (!Object.hasOwn(draft, key)) delete state[key];
    Object.assign(state, draft);
    return changed;
  } catch (error) {
    if (!(error instanceof SuspendRoll)) throw error;
    state.gameplayRollReview = pending;
    return true;
  }
}

export function performWithGameplayReview(state, session, data, { execute, requireGame, rollDice, tell, bardicSpendVisual }) {
  const pending = state.gameplayRollReview;
  if (data?.type === 'setGameplayReviewPreference') {
    requireGame(!pending, 'Finish or cancel the pending gameplay roll first.', 409);
    requireGame(session.role === 'player', 'Only players can set their own roll review preference.', 403);
    requireGame(typeof data.enabled === 'boolean', 'Choose whether to review gameplay rolls.');
    const actor = state.actors.find(candidate => candidate.id === session.characterId && candidate.kind === 'player');
    requireGame(actor && accountFor(state, actor.id)?.id === session.id, 'Your character is unavailable.', 409);
    actor.reviewGameplayDice = data.enabled;
    return true;
  }
  if (data?.type === 'decideGameplayRoll' || data?.type === 'cancelGameplayRoll') {
    requireGame(!session.previewActorId, 'Exit player preview before making changes.', 409);
    requireGame(pending && pending.id === data.transactionId, 'That gameplay roll is no longer pending.', 409);
    const row = pending.tape.at(-1);
    requireGame(row?.decision === 'pending' && row.id === data.decisionId, 'That die decision is no longer pending.', 409);
    if (data.type === 'cancelGameplayRoll') {
      requireGame(session.role === 'dm', 'Only the DM can cancel the pending action.', 403);
      delete state.gameplayRollReview;
      return true;
    }
    const owner = session.role === 'player' && session.id === row.accountId && session.characterId === row.actorId;
    requireGame(owner || session.role === 'dm', 'That roll is unavailable to you.', 403);
    requireGame(contextDigest(state) === pending.context, 'The gameplay context changed. The DM must cancel the pending action.', 409);
    requireGame(row.saveChoice ? ['str','dex'].includes(data.decision) : row.bardic ? ['keep','bardic'].includes(data.decision) : ['keep','reroll'].includes(data.decision), 'Choose a valid roll decision.');
    const next = structuredClone(pending);
    const chosen = next.tape.at(-1);
    chosen.decision = data.decision;
    if (row.saveChoice) chosen.roll = {ability:data.decision};
    if (data.decision === 'bardic') {
      const actor = character(state, row.actorId);
      requireGame(owner && hasBardicInspiration(actor) && actor.bardicInspiration.id === row.grantId, 'Bardic Inspiration is unavailable.', 409);
      chosen.roll = rollDice('1d' + row.sides);
    }
    if (data.decision === 'reroll') {
      const actor = character(state, row.actorId);
      requireGame(owner && actor?.heroicInspiration === true && !actor.deathSaves?.dead && !actor.inspirationAwardPending,
        'Heroic Inspiration is unavailable. Resolve any extra award first.', 409);
      const die = inspirationChoices(row.roll).find(choice => choice.group === data.group && choice.index === data.index);
      requireGame(die, 'Choose one eligible die.');
      const face = rollDice('1d' + die.sides).rolls[0];
      chosen.roll = replaceInspiredDie(row.roll, die, face);
      chosen.replacement = { sides: die.sides, before: die.face, after: face };
    }
    return attempt(state, next, { execute, requireGame, tell, bardicSpendVisual });
  }
  if (pending) {
    requireGame(['chat', 'redirectInspiration', 'setVisionPreview'].includes(data?.type),
      'A gameplay roll awaits a decision. The DM can resolve or cancel the action.', 409);
    return execute(state, session, data);
  }
  const candidates = data?.type === 'setCharacterPresence' ? [...state.actors, ...(state.outOfPlay ?? [])] : state.actors;
  if (!ACTIONS.has(data?.type) || (data.type === 'updateObject' && data.durability?.hp !== 0) || (data.type !== 'unarmedControl' && !candidates.some(actor => eligible(state, actor) || (hasBardicInspiration(actor) && accountFor(state, actor.id))))) return execute(state, session, data);
  requireGame(!session.previewActorId, 'Exit player preview before making changes.', 409);
  const seat = { role: session.role, id: session.id, name: session.name, characterId: session.characterId };
  return attempt(state, { id: randomUUID(), startedAt: Date.now(), revision: state.revision, context: contextDigest(state), seat, data: structuredClone(data), tape: [] }, { execute, requireGame, tell, bardicSpendVisual });
}
