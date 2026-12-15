import { randomUUID } from 'node:crypto';
const accountFor = (state, actor) => Object.values(state.playerAccounts ?? {}).find(account => !account.removed && account.characterId === actor.id);
const active = (state, id) => state.actors.find(actor => actor.kind === 'player' && actor.id === id && !actor.deathSaves?.dead);

export function inspirationChoices(roll) {
  if (Number.isInteger(roll.inspirationMode)) return roll.rolls.map((face, index) => ({ index, sides: 20, face, group: 0 }));
  return (roll.diceGroups ?? []).flatMap((group, g) => group.faces.map((face, index) => ({ group: g, index, sides: group.sides, face })));
}

export function replaceInspiredDie(roll, choice, face) {
  const next = structuredClone(roll);
  if (Number.isInteger(roll.inspirationMode)) {
    next.rolls[choice.index] = face;
    next.natural = roll.inspirationMode < 0 ? Math.min(...next.rolls) : Math.max(...next.rolls);
    next.total = next.natural + next.modifier;
    next.diceGroups[0].faces = next.rolls.slice();
    next.diceGroups[0].kept = next.rolls.indexOf(next.natural);
  } else {
    next.diceGroups[choice.group].faces[choice.index] = face;
    next.rolls = next.diceGroups.flatMap(group => group.faces.map(value => (group.sign ?? 1) * value));
    next.total = next.rolls.reduce((sum, value) => sum + value, next.modifier);
  }
  return next;
}

export function clearInspirationRoll(state, actorId) {
  if (state.inspirationRolls) delete state.inspirationRolls[actorId];
}
export function rememberInspirationRoll(state, actor, session, roll, details) {
  if (!actor || session.role !== 'player') return;
  clearInspirationRoll(state, actor.id);
  if (actor.heroicInspiration !== true || actor.deathSaves?.dead || !inspirationChoices(roll).length) return;
  (state.inspirationRolls ??= {})[actor.id] = { id: randomUUID(), accountId: session.id, actorId: actor.id, roll: structuredClone(roll), ...details };
}

// Redirect only a NEW award when the recipient already holds Inspiration.
export function offerInspiration(state, actor) {
  if (actor.heroicInspiration === true) actor.inspirationAwardPending ??= randomUUID();
  else {
    actor.heroicInspiration = true;
    delete actor.inspirationAwardPending;
    clearInspirationRoll(state, actor.id);
  }
}
export function inspirationView(state, session, full) {
  if (!full && session.role !== 'player') return [];
  const actors = state.actors.filter(actor => actor.kind === 'player' && accountFor(state, actor) && !actor.deathSaves?.dead);
  if (full) return actors.map(actor => ({ actorId: actor.id, name: actor.name, available: actor.heroicInspiration === true, extraAward: Boolean(actor.inspirationAwardPending) }));
  const own = actors.find(actor => actor.id === session.characterId && accountFor(state, actor)?.id === session.id);
  if (!own) return [];
  const pending = state.inspirationRolls?.[own.id];
  return [{ actorId: own.id, name: own.name, available: own.heroicInspiration === true, reviewGameplayDice: own.reviewGameplayDice === true,
    ...(own.inspirationAwardPending ? { awardId: own.inspirationAwardPending,
      recipients: actors.filter(actor => actor.id !== own.id && !actor.heroicInspiration).map(actor => ({ actorId: actor.id, name: actor.name })) } : {}),
    ...(own.heroicInspiration === true && pending?.accountId === session.id ? {
      roll: { id: pending.id, label: pending.label, total: pending.roll.total, choices: inspirationChoices(pending.roll) },
    } : {}),
  }];
}
export function createInspirationActions({ rules, requireGame, tell, diceEvent }) {
  function own(state, session, data) {
    requireGame(session.role === 'player' && session.characterId === data.actorId, 'You can only use your own Heroic Inspiration.', 403);
    const actor = active(state, data.actorId);
    requireGame(actor && accountFor(state, actor)?.id === session.id, 'Your character is unavailable.', 409);
    return actor;
  }
  function setHeroicInspiration(state, session, data) {
    const actor = session.role === 'dm' ? active(state, data.actorId) : own(state, session, data);
    requireGame(actor && accountFor(state, actor), 'Choose an active player character.', 409);
    requireGame(typeof data.available === 'boolean', 'Choose whether Inspiration is available.');
    if (data.available && !actor.heroicInspiration) offerInspiration(state, actor);
    else if (!data.available) {
      actor.heroicInspiration = false;
      delete actor.inspirationAwardPending;
      clearInspirationRoll(state, actor.id);
    }
  }
  function awardInspiration(state, session, data) {
    requireGame(session.role === 'dm', 'Only the Dungeon Master can grant Heroic Inspiration.', 403);
    const actor = active(state, data.actorId);
    requireGame(actor && accountFor(state, actor), 'Choose an active player character.', 409);
    requireGame(!actor.inspirationAwardPending, 'That character already has an unclaimed extra award.', 409);
    const extra = actor.heroicInspiration === true;
    offerInspiration(state, actor);
    tell(state, actor.name + (extra ? ' receives another award; choose another character or decline.' : ' gains Heroic Inspiration.'), 'system', accountFor(state, actor).id);
  }
  function redirectInspiration(state, session, data) {
    const actor = own(state, session, data);
    requireGame(actor.inspirationAwardPending && actor.inspirationAwardPending === data.awardId, 'That additional award is no longer available.', 409);
    if (data.targetId != null) {
      const target = active(state, data.targetId);
      requireGame(target && target.id !== actor.id && accountFor(state, target), 'Choose another active player character.', 409);
      requireGame(target.heroicInspiration !== true, 'That character already has Heroic Inspiration.', 409);
      offerInspiration(state, target);
      tell(state, target.name + ' receives Heroic Inspiration from ' + actor.name + '.', 'system', accountFor(state, target).id);
    }
    delete actor.inspirationAwardPending;
  }
  function dismissInspirationRoll(state, session, data) {
    const actor = own(state, session, data);
    requireGame(state.inspirationRolls?.[actor.id]?.id === data.rollId, 'That roll is no longer eligible.', 409);
    clearInspirationRoll(state, actor.id);
  }
  function rerollInspiration(state, session, data) {
    const actor = own(state, session, data);
    const pending = state.inspirationRolls?.[actor.id];
    requireGame(actor.heroicInspiration === true && pending && pending.id === data.rollId && pending.accountId === session.id,
      'That roll or Heroic Inspiration is no longer available.', 409);
    requireGame(!actor.inspirationAwardPending, 'Redirect or decline the additional award first.', 409);
    const choice = inspirationChoices(pending.roll).find(entry => entry.group === data.group && entry.index === data.index);
    requireGame(choice, 'Choose one eligible die.');
    const face = rules.rollDice('1d' + choice.sides).rolls[0];
    const next = replaceInspiredDie(pending.roll, choice, face);
    actor.heroicInspiration = false;
    clearInspirationRoll(state, actor.id);
    const passed = pending.dc != null ? next.total >= pending.dc : null;
    const summary = pending.dc != null ? 'DC ' + pending.dc + ' · ' + (passed ? 'Success' : 'Failure') : undefined;
    const entry = tell(state, actor.name + ' spends Heroic Inspiration: ' + pending.label + ' — d' + choice.sides
      + ' ' + choice.face + ' → ' + face + '; new total ' + next.total + (summary ? ' · ' + summary : '') + '.',
      'dice', pending.privateRoll ? session.id : null,
      diceEvent(actor.name + ' · Heroic Inspiration', { ...next, diceGroups: [{ sides: choice.sides, faces: [face] }] },
        { total: next.total, summary: summary ?? 'Replaces previous total ' + pending.roll.total, outcome: passed == null ? undefined : passed ? 'success' : 'failure' }));
    if (pending.privateRoll) entry.playerPrivateRoll = true;
    if (pending.mapId) entry.mapId = pending.mapId;
  }
  return { dm: { awardInspiration }, player: { setHeroicInspiration, redirectInspiration, dismissInspirationRoll, rerollInspiration } };
}
