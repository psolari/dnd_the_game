import { AMBIENT_BY_ID } from '../public/soundscape.mjs';
import { containsTile } from './map-resize.mjs';
import { projectEmitters } from './sound-emitters.mjs';

export function musicTrack(state, id) {
  return state.musicLibrary?.find(track => track.id === id);
}

export function musicLibraryView(state) {
  return (state.musicLibrary ?? []).map(({ id, name }) => ({ id, name }));
}

function soundFromLibrary(state, id) {
  const ambience = AMBIENT_BY_ID.get(id);
  if (ambience) return { ...ambience, kind: 'ambience' };
  const music = musicTrack(state, id);
  return music && { id, name: music.name, volume: 57, kind: 'music' };
}

export function sceneSoundscapeView(state, map, { director = false, positionKnown = () => true } = {}) {
  const { weatherEnabled = true, layers = [] } = map.soundscape ?? {};
  return {
    weatherEnabled,
    emitters: projectEmitters(map, { director, positionKnown }),
    layers: layers.flatMap(layer => {
      const sound = soundFromLibrary(state, layer.id);
      return sound && (!layer.position || positionKnown(layer.position)) ? [{ ...sound, ...layer }] : [];
    }),
  };
}

export function soundscapeActions({ requireGame, findMap, integer }) {
  return {
    setSceneSound(state, _session, data) {
      const { trackId, playing } = data;
      const map = findMap(state, data.mapId);
      const sound = soundFromLibrary(state, trackId);
      requireGame(sound, 'That sound is unavailable.', 404);
      requireGame(playing === undefined || typeof playing === 'boolean', 'Choose whether the sound is playing.');
      const soundscape = map.soundscape ??= {};
      const layers = soundscape.layers ??= [];
      const index = layers.findIndex(layer => layer.id === trackId);
      if (playing === false) {
        if (index === -1) return false;
        layers.splice(index, 1);
        return;
      }

      const current = layers[index];
      requireGame(playing || current, 'Start the sound before adjusting the mix.', 409);
      const volume = data.volume === undefined ? current?.volume ?? sound.volume : integer(data.volume, 0, 100, 'Volume');
      let position = current?.position;
      if (data.position === null) position = undefined;
      else if (data.position !== undefined) {
        const { x, y } = data.position;
        requireGame(containsTile(map, { x, y }), 'Choose a sound position inside the map.');
        position = { x, y };
      }
      if (current) {
        if (current.volume === volume && current.position?.x === position?.x && current.position?.y === position?.y) return false;
        current.volume = volume;
        if (position) current.position = position;
        else delete current.position;
        return;
      }
      layers.push({ id: trackId, volume, startedAt: Date.now(), ...(position ? { position } : {}) });
    },

    setWeatherSound(state, _session, data) {
      const map = findMap(state, data.mapId);
      requireGame(typeof data.enabled === 'boolean', 'Choose whether weather sound is on.');
      if ((map.soundscape?.weatherEnabled ?? true) === data.enabled) return false;
      (map.soundscape ??= {}).weatherEnabled = data.enabled;
    },
  };
}
