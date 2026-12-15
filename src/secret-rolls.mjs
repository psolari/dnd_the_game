// Only explicitly secret DM rolls are revealable, never arbitrary private events.
export function markSecretRoll(entry, session, requested) {
  if (session.role === 'dm' && requested === true) {
    entry.dmOnly = true;
    entry.secretRoll = { revealed: false };
  }
  return entry;
}

export function createSecretRollActions({ requireGame, tell }) {
  return {
    revealSecretRoll(state, session, data) {
      requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master can reveal secret rolls.', 403);
      const entry = state.log.find(candidate => candidate.id === data.entryId && candidate.dmOnly === true && candidate.secretRoll);
      requireGame(entry, 'That secret roll is unavailable.', 404);
      requireGame(!entry.secretRoll.revealed, 'That secret roll has already been revealed.', 409);
      entry.secretRoll.revealed = true;
      // Publish a new event with the recorded result, not a new random roll.
      tell(state, 'DM reveals: ' + entry.text, 'dice', null, entry.dice);
    },
  };
}
