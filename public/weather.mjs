export const WEATHER_OPTIONS = [
  ['clear', 'Clear'],
  ['rain', 'Rain'],
  ['thunderstorm', 'Thunderstorm'],
  ['snow', 'Snow'],
  ['fog', 'Fog'],
];

export const WEATHER_INTENSITIES = [
  ['light', 'Light'],
  ['moderate', 'Moderate'],
  ['heavy', 'Heavy'],
];

export const DEFAULT_WEATHER = Object.freeze({ type: 'clear', intensity: 'moderate' });

export function isWeatherType(type) {
  return WEATHER_OPTIONS.some(([id]) => id === type);
}

export function isWeatherIntensity(intensity) {
  return WEATHER_INTENSITIES.some(([id]) => id === intensity);
}

export function normalizeWeather(weather) {
  if (!isWeatherType(weather?.type)) return DEFAULT_WEATHER;
  return {
    type: weather.type,
    intensity: isWeatherIntensity(weather.intensity) ? weather.intensity : DEFAULT_WEATHER.intensity,
  };
}
