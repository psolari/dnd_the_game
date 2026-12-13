export const DRUNK_DURATION = 60_000;
export const DRUNK_TEXT_DURATION = 30_000;

export function drunkCameraSway(until, now) {
  const remaining = until - now;
  if (!(remaining > 0)) return null;

  const elapsed = Math.max(0, DRUNK_DURATION - remaining);
  const fade = Math.min(1, elapsed / 450, remaining / 1100);
  const strength = fade * fade * (3 - 2 * fade);
  const time = elapsed / 1000;
  return {
    yaw: strength * (.19 * Math.sin(time * 2.3) + .063 * Math.sin(time * 5.1)),
    pitch: strength * (.086 * Math.sin(time * 3.0) + .027 * Math.sin(time * 5.8)),
    roll: strength * (.165 * Math.sin(time * 2.8) + .055 * Math.cos(time * 4.5)),
    zoom: 1 + strength * (.072 * Math.sin(time * 1.9) + .031 * Math.sin(time * 4.2)),
  };
}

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
