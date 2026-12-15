// Group checks reuse the original individual roll requests. Only the DM sees
// membership, progress, individual results and the unshared collective outcome.
export function groupSummary(group, members) {
  const total = members.length;
  const pending = members.filter(request => request.status === 'pending').length;
  const cancelled = members.filter(request => request.status === 'cancelled').length;
  const resolved = members.filter(request => request.status === 'resolved').length;
  const passed = members.filter(request => request.status === 'resolved' && request.result?.passed === true).length;
  const required = Math.ceil(total / 2);
  const automatic = group.groupCheck && total > 1 && resolved === total && !cancelled
    ? (passed >= required ? 'success' : 'failure') : null;
  return { id: group.id, groupCheck: group.groupCheck, total, pending, cancelled, resolved, passed, required,
    automatic, override: group.override ?? null, outcome: pending ? null : group.override ?? automatic,
    sharedOutcome: group.sharedOutcome ?? null };
}

export function requestGroupIndex(state) {
  const members = new Map();
  for (const request of state.rollRequests ?? []) {
    if (!request.groupId) continue;
    if (!members.has(request.groupId)) members.set(request.groupId, []);
    members.get(request.groupId).push(request);
  }
  return new Map((state.rollGroups ?? []).filter(group => members.has(group.id)).map(group => [
    group.id, { group, members: members.get(group.id), summary: groupSummary(group, members.get(group.id)) },
  ]));
}

// Keep active batches intact, and prune completed batches as whole units.
// A group can never acquire a false majority due to older member results expiring.
export function pruneRollRequests(state, maxHistory) {
  const index = requestGroupIndex(state);
  const units = new Map();
  for (const request of state.rollRequests ?? []) {
    const entry = index.get(request.groupId);
    if (request.status === 'pending' || entry?.summary.pending) continue;
    const key = entry ? 'group:' + request.groupId : 'roll:' + request.id;
    if (!units.has(key)) units.set(key, []);
    units.get(key).push(request);
  }
  let count = [...units.values()].reduce((sum, members) => sum + members.length, 0);
  const discard = new Set();
  for (const members of units.values()) {
    if (count <= maxHistory) break;
    for (const member of members) discard.add(member.id);
    count -= members.length;
  }
  state.rollRequests = (state.rollRequests ?? []).filter(request => !discard.has(request.id));
  if (state.rollGroups) {
    const retained = new Set(state.rollRequests.map(request => request.groupId));
    state.rollGroups = state.rollGroups.filter(group => retained.has(group.id));
  }
}
