export function encounterAt(state, mapId = state.mapId) {
  return state.encounters?.[mapId] ?? (mapId === state.mapId ? state.combat : null) ?? null;
}

export function setEncounter(state, mapId, encounter) {
  // Version 1 saves kept a single encounter on the party's default map.
  if (mapId === state.mapId) delete state.combat;
  const encounters = state.encounters ??= {};
  if (encounter) encounters[mapId] = encounter;
  else delete encounters[mapId];
}
