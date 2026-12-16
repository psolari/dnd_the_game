const nameKey = name => name.normalize('NFKC').trim().toLowerCase();

export function playerAccountNamed(state, name) {
  const key = nameKey(name);
  return Object.values(state.playerAccounts ?? {}).find(account => nameKey(account.name) === key);
}

export function pendingPlayerRequestNamed(state, name) {
  const key = nameKey(name);
  return (state.playerAccountRequests ?? []).find(request => nameKey(request.name) === key);
}

export function playerAccountForCharacter(state, characterId) {
  return Object.values(state.playerAccounts ?? {}).find(account => account.characterId === characterId);
}

export function browserSession(state, digest) {
  const session = state.sessions[digest];
  if (!session?.accountId) return session;
  const account = state.playerAccounts?.[session.accountId];
  return account?.removed ? undefined : account;
}

export function revokePlayerBrowsers(state, accountId) {
  for (const [digest, session] of Object.entries(state.sessions)) {
    if (session.accountId === accountId) delete state.sessions[digest];
  }
}

export function playerAccountAdminView(state) {
  const activeCharacters = new Map(state.actors.filter(actor => actor.kind === 'player').map(actor => [actor.id, actor]));
  const awayCharacters = new Map((state.outOfPlay ?? []).map(actor => [actor.id, actor]));
  const accounts = Object.values(state.playerAccounts ?? {}).map(account => {
    const active = activeCharacters.get(account.characterId);
    const away = awayCharacters.get(account.characterId);
    return {
      id: account.id, name: account.name, removed: Boolean(account.removed),
      characters: [
        ...(active ? [{ name: active.name, active: true }] : []),
        ...(away ? [{ name: away.name, active: false, outOfPlay: true }] : []),
        ...account.inactiveCharacters.map(({ name }) => ({ name, active: false })),
      ],
    };
  });
  accounts.sort((left, right) => Number(left.removed) - Number(right.removed) || left.name.localeCompare(right.name));
  return { campaignName: state.name, accounts, pendingRequests: (state.playerAccountRequests ?? []).map(({ id, name, requestedAt }) => ({ id, name, requestedAt })) };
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
