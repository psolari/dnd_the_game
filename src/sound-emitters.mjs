import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { EMITTER_BY_ID } from '../public/soundscape.mjs';
import { MAX_EMITTER_RANGE_FT, MIN_EMITTER_RANGE_FT, SOUND_RANGE_FT } from '../public/spatial-audio.mjs';
import { propSize } from '../public/prop-catalog.mjs';
import { containsTile } from './map-resize.mjs';

function sourceStatus(map, target, object) {
  if (target.objectId && map.travel?.startedAt != null) return 'Journey moving';
  if (target.objectId && !object) return 'Prop unavailable';
  if (!containsTile(map, object ?? target)) return 'Tile unavailable';
  return null;
}

export function projectEmitters(map, { director, positionKnown }) {
  const emitters = map.soundscape?.emitters ?? [];
  if (!emitters.length) return [];
  const objects = new Map((map.objects ?? []).map(object => [object.id, object]));
  return emitters.flatMap(emitter => {
    const { id, soundId, target, hidden, volume, range, startedAt } = emitter;
    const sound = EMITTER_BY_ID.get(soundId);
    if (!sound) return [];
    const object = objects.get(target.objectId);
    const unavailable = sourceStatus(map, target, object);
    const source = object ?? target;
    if (!director && (unavailable || hidden || object?.hidden || startedAt == null || !positionKnown(source))) return [];
    const [width, height] = object ? propSize(object) : [1, 1];
    const position = unavailable ? null : { x: source.x, y: source.y, ...(object ? { width, height } : {}) };
    const playback = { id, soundId, name: sound.name, volume, range, startedAt, position };
    return [director ? { ...playback, target, hidden, unavailable, propHidden: Boolean(object?.hidden), propName: object?.name } : playback];
  });
}

export function soundEmitterActions({ requireGame, findMap, integer }) {
  function findEmitter(map, id) {
    const emitter = map.soundscape?.emitters?.find(entry => entry.id === id);
    requireGame(emitter, 'That sound emitter is unavailable.', 404);
    return emitter;
  }

  return {
    saveSoundEmitter(state, _session, data) {
      const map = findMap(state, data.mapId);
      const current = data.emitterId === undefined ? null : findEmitter(map, data.emitterId);
      requireGame(current || (map.soundscape?.emitters?.length ?? 0) < 24, 'This map already has 24 sound emitters.', 409);
      const soundId = data.soundId === undefined ? current?.soundId : data.soundId;
      const sound = EMITTER_BY_ID.get(soundId);
      requireGame(sound, 'Choose an emitter sound from the library.', 400);
      const volume = integer(data.volume === undefined ? current?.volume ?? sound.volume : data.volume, 0, 100, 'Volume');
      const range = integer(data.range === undefined ? current?.range ?? SOUND_RANGE_FT : data.range,
        MIN_EMITTER_RANGE_FT, MAX_EMITTER_RANGE_FT, 'Range');
      const hidden = data.hidden === undefined ? current?.hidden ?? false : data.hidden;
      requireGame(typeof hidden === 'boolean', 'Choose whether the emitter is DM only.');
      const selection = data.target === undefined ? current?.target : data.target;
      let target;
      if (typeof selection?.objectId === 'string') {
        requireGame(selection.objectId === current?.target.objectId || map.objects?.some(object => object.id === selection.objectId),
          'Choose a prop on this map.', 404);
        target = { objectId: selection.objectId };
      } else {
        requireGame(containsTile(map, selection), 'Choose a sound position inside the map.');
        target = { x: selection.x, y: selection.y };
      }
      const next = { id: current?.id ?? randomUUID(), soundId, target, volume, range, hidden, startedAt: current?.startedAt ?? null };
      if (next.startedAt != null && current.soundId !== soundId) next.startedAt = Date.now();
      if (isDeepStrictEqual(current, next)) return false;
      if (current) Object.assign(current, next);
      else ((map.soundscape ??= {}).emitters ??= []).push(next);
    },

    setSoundEmitterPlaying(state, _session, data) {
      const map = findMap(state, data.mapId);
      const emitter = findEmitter(map, data.emitterId);
      requireGame(typeof data.playing === 'boolean', 'Choose whether the emitter is playing.');
      if (data.playing === (emitter.startedAt != null)) return false;
      if (data.playing) {
        const object = map.objects?.find(entry => entry.id === emitter.target.objectId);
        const unavailable = sourceStatus(map, emitter.target, object);
        requireGame(!unavailable, 'Choose an available tile or prop before starting the emitter.', 409);
      }
      emitter.startedAt = data.playing ? Date.now() : null;
    },

    removeSoundEmitter(state, _session, data) {
      const map = findMap(state, data.mapId);
      const emitter = findEmitter(map, data.emitterId);
      map.soundscape.emitters = map.soundscape.emitters.filter(entry => entry !== emitter);
    },
  };
}
