// Synchronous, scoped dice interception. No callbacks survive a request.
let reviewer = null;
let timestamp = null;
export function gameplayTime() { return timestamp ?? Date.now(); }
export function withGameplayDice(callback, now, execute) {
  if (reviewer) throw new Error('Nested gameplay roll transaction.');
  reviewer = callback;
  timestamp = now;
  try { return execute(); }
  finally { reviewer = null; timestamp = null; }
}
export function gameplayDie(actor, label, signature, generate) {
  return reviewer ? reviewer(actor, label, signature, generate) : generate();
}
