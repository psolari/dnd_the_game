import { normalizeWeather } from './weather.mjs';

export const AMBIENT_SOUNDS = [
  { id: 'tavern', name: 'Tavern chatter', volume: 56 },
  { id: 'dungeon', name: 'Dungeon drips and echoes', volume: 55 },
  { id: 'hearth', name: 'Crackling hearth', volume: 54 },
  { id: 'forest', name: 'Woodland birds', volume: 52 },
  { id: 'night', name: 'Night insects', volume: 48 },
  { id: 'river', name: 'Running stream', volume: 48 },
  { id: 'shore', name: 'Coastal surf', volume: 52 },
  { id: 'wind', name: 'Howling wind', volume: 48 },
  { id: 'rain', name: 'Rainfall', volume: 50 },
];

export const AMBIENT_BY_ID = new Map(AMBIENT_SOUNDS.map(sound => [sound.id, sound]));
export const EMITTER_SOUNDS = [
  AMBIENT_BY_ID.get('hearth'),
  AMBIENT_BY_ID.get('river'),
  { id: 'waterfall', name: 'Waterfall', volume: 55 },
  { id: 'portal', name: 'Portal hum', volume: 46 },
  { id: 'bell', name: 'Tolling bell', volume: 62 },
  ...AMBIENT_SOUNDS.filter(sound => !['hearth', 'river'].includes(sound.id)),
];
export const EMITTER_BY_ID = new Map(EMITTER_SOUNDS.map(sound => [sound.id, sound]));
export const THUNDER_CLIPS = ['/audio/thunder-1.mp3', '/audio/thunder-2.mp3'];

const RAIN_VOLUME = { light: 26, moderate: 43, heavy: 63 };
const THUNDER_VOLUME = { light: 46, moderate: 65, heavy: 81 };
const SNOW_WIND_VOLUME = { light: 14, moderate: 22, heavy: 36 };

export function weatherSoundLevels(weather, enabled) {
  if (!enabled) return { rain: 0, thunder: 0, wind: 0 };
  const { type, intensity } = normalizeWeather(weather);
  const thunderstorm = type === 'thunderstorm';
  return {
    rain: type === 'rain' || thunderstorm ? RAIN_VOLUME[intensity] : 0,
    thunder: thunderstorm ? THUNDER_VOLUME[intensity] : 0,
    wind: type === 'snow' ? SNOW_WIND_VOLUME[intensity] : 0,
  };
}
