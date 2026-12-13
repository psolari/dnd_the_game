const nameKey = name => name.normalize('NFKC').trim().toLowerCase();

export function playerAccountNamed(state, name) {
  const key = nameKey(name);
  return Object.values(state.playerAccounts ?? {}).find(account => nameKey(account.name) === key);
}

export function playerAccountForCharacter(state, characterId) {
  return Object.values(state.playerAccounts ?? {}).find(account => account.characterId === characterId);
}

export function browserSession(state, digest) {
  const session = state.sessions[digest];
  return session?.accountId ? state.playerAccounts?.[session.accountId] : session;
}

export function migratePlayerAccounts(state) {
  const accounts = state.playerAccounts ??= {};
  const legacy = Object.entries(state.sessions).filter(([, session]) => session.role === 'player');
  const used = new Set(Object.values(accounts).map(account => nameKey(account.name)));
  const originalNames = new Set(legacy.map(([, session]) => nameKey(session.name)));

  // Give the original name to an established character before an empty seat.
  legacy.sort(([, left], [, right]) => Number(Boolean(right.characterId)) - Number(Boolean(left.characterId)));
  for (const [digest, session] of legacy) {
    let name = session.name;
    if (used.has(nameKey(name))) {
      for (let index = 2; ; index++) {
        const suffix = ` (${index})`;
        name = session.name.slice(0, 40 - suffix.length).trimEnd() + suffix;
        const key = nameKey(name);
        if (!used.has(key) && !originalNames.has(key)) break;
      }
    }
    used.add(nameKey(name));
    accounts[session.id] = { ...session, name, inactiveCharacters: [] };
    state.sessions[digest] = { accountId: session.id };
  }
}
