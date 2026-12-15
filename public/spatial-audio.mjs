export const SOUND_RANGE_FT = 60;
export const MIN_EMITTER_RANGE_FT = 10;
export const MAX_EMITTER_RANGE_FT = 240;

export function spatialMix(listener, source) {
  if (!source) return { gain: 1, pan: 0 };
  if (listener?.mapId !== source.mapId) return { gain: 0, pan: 0 };
  const dx = source.x - listener.x;
  const dz = source.z - listener.z;
  const distance = 5 * Math.hypot(dx, dz, source.y - listener.y);
  const t = Math.min(1, Math.max(0, (distance - 5) / ((source.range ?? SOUND_RANGE_FT) - 5)));
  const horizontal = Math.max(1, Math.hypot(dx, dz));
  const pan = (dx * listener.rightX + dz * listener.rightZ) / horizontal;
  return { gain: 1 - t * t * (3 - 2 * t), pan: Math.max(-1, Math.min(1, pan)) };
}
