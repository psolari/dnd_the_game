export const DRUNK_DURATION = 60_000;

// Briefly pull a walking step off course. The caller still checks the new square for collisions.
export function staggerStep(from, to, until, now = Date.now()) {
  if (!Number.isFinite(until) || now >= until) return to;
  const phase = Math.floor((now - (until - DRUNK_DURATION)) / 330);
  const sway = phase % 8;
  if (sway !== 0 && sway !== 1 && sway !== 4 && sway !== 5) return to;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (!dx && !dy) return to;
  const angle = Math.atan2(dy, dx) + (sway < 4 ? 1 : -1) * Math.PI / 4;
  return { x: from.x + Math.round(Math.cos(angle)), y: from.y + Math.round(Math.sin(angle)) };
}
